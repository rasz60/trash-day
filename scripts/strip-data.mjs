/** 미니앱 번들에서는 데이터 파일을 빼요. 앱은 GitHub Pages의 최신 데이터를 읽어요. */
import { rmSync } from 'node:fs';
rmSync(new URL('../dist/data', import.meta.url), { recursive: true, force: true });
