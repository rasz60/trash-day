#!/usr/bin/env node
/**
 * 배출일 토스 알림 발송 (.github/workflows/notify.yml에서 매일 오후 실행)
 *   node scripts/notify.mjs https://<계정>.github.io/<저장소>/data
 *
 * 오늘 17시부터 내일 17시 전까지 배출을 시작하는 종류가 있는 구독자에게 하루 한 번만 보내요.
 * 공휴일이라 미수거일일 수 있는 날은 보내지 않아요.
 *
 * GitHub 시크릿
 *   SUPABASE_SERVICE_ROLE_KEY       없으면 아무것도 하지 않아요
 *   TOSS_MTLS_CERT, TOSS_MTLS_KEY   앱인토스 콘솔 mTLS 인증서/키 (PEM). 없으면 대상 수만 로그로 보여줘요
 * 콘솔 템플릿 변수: when(오늘/내일), items(예: 음식물·재활용). 아래 context와 이름이 같아야 해요.
 */
import fs from 'node:fs';
import https from 'node:https';
import { kstNow, KINDS, resolveSelection, upcomingKinds } from '../src/lib/schedule.ts';

const config = JSON.parse(fs.readFileSync(new URL('../src/config/push.json', import.meta.url), 'utf8'));
const DATA = process.argv[2];
const SUPABASE_URL = process.env.SUPABASE_URL || config.supabaseUrl;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const CERT = process.env.TOSS_MTLS_CERT;
const KEY = process.env.TOSS_MTLS_KEY;
const TEMPLATE = config.templateCode;
const SEND_URL = process.env.TOSS_SEND_URL || 'https://apps-in-toss-api.toss.im/api-partner/v1/apps-in-toss/messenger/send-message';

if (!SERVICE_KEY || !SUPABASE_URL) {
  console.log('Supabase 설정이 없어서 알림을 건너뛰어요.');
  process.exit(0);
}
const getData = async (path) => {
  const res = await fetch(`${DATA}/${path}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}`);
  return res.json();
};

async function supabase(pathAndQuery, init = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathAndQuery}`, {
    ...init,
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json', ...init.headers },
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.status === 204 ? null : res.json();
}

function sendMessage(anonKey, context) {
  const body = JSON.stringify({ templateSetCode: TEMPLATE, context });
  return new Promise((resolve) => {
    const req = https.request(
      SEND_URL,
      { method: 'POST', cert: CERT, key: KEY, headers: { 'Content-Type': 'application/json', 'x-anon-key': anonKey, 'Content-Length': Buffer.byteLength(body) } },
      (res) => {
        let text = '';
        res.on('data', (c) => (text += c));
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(text); } catch { /* 본문이 JSON이 아닐 수 있어요 */ }
          // HTTP 200이어도 실제로는 못 보낸 경우가 있어요(예: 알림 미동의 TERMS_DISAGREED_MEMBER → msgCount 0).
          const result = json?.success ?? json ?? {};
          const msgCount = typeof result.msgCount === 'number' ? result.msgCount : null;
          const ok = res.statusCode >= 200 && res.statusCode < 300 && json?.resultType !== 'FAIL' && msgCount !== 0;
          resolve({ ok, status: res.statusCode, detail: ok ? '' : text.slice(0, 300) });
        });
      },
    );
    req.on('error', (e) => resolve({ ok: false, status: 0, detail: e.message }));
    req.setTimeout(15000, () => req.destroy(new Error('timeout')));
    req.end(body);
  });
}

const index = await getData('index.json');
if (index.isMock || index.unavailable) {
  console.log('실제 데이터가 아니라서 알림을 보내지 않아요.');
  process.exit(0);
}

const now = kstNow();
const rows = [];
for (let offset = 0; ; offset += 1000) {
  const page = await supabase(`subscriptions?select=anon_key,region,spot,schedule,kinds,last_sent&order=anon_key&limit=1000&offset=${offset}`);
  rows.push(...page);
  if (page.length < 1000) break;
}

const regions = new Map();
const region = (code) => {
  if (!regions.has(code)) regions.set(code, getData(`r/${code}.json`).catch(() => null));
  return regions.get(code);
};
const targets = [];
let lost = 0;
for (const s of rows) {
  if (s.last_sent === now.date) continue;
  const data = await region(s.region);
  const found = data && resolveSelection(data, s);
  if (!found) { lost++; continue; }
  const up = upcomingKinds(found.schedule, s.kinds, now);
  if (up) targets.push({ key: s.anon_key, context: { when: up.when, items: KINDS.filter((k) => up.kinds.includes(k.id)).map((k) => k.short).join('·') } });
}
console.log(`구독 ${rows.length}명 · 오늘 보낼 사람 ${targets.length}명 · 동네를 찾지 못한 사람 ${lost}명`);
if (!CERT || !KEY || !TEMPLATE) {
  console.log('mTLS 인증서나 발송 코드가 없어서 대상만 확인했어요.');
  process.exit(0);
}

let sent = 0;
let failed = 0;
for (const t of targets) {
  const res = await sendMessage(t.key, t.context);
  if (!res.ok) {
    failed++;
    if (failed <= 20) console.log(`발송 실패: HTTP ${res.status} ${res.detail}`);
    continue;
  }
  sent++;
  await supabase(`subscriptions?anon_key=eq.${encodeURIComponent(t.key)}`, {
    method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ last_sent: now.date }),
  });
}
console.log(`발송 완료 ${sent}명 · 실패 ${failed}명`);
if (failed && !sent) process.exit(1);
