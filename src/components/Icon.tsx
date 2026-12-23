const PATHS = {
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5',
  right: 'M9 5l7 7-7 7',
  down: 'M6 9l6 6 6-6',
  pin: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zM12 12.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  share: 'M12 15V4M8 7.5 12 4l4 3.5M5 13v6h14v-6',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  general: 'M8 8h8l2 11a1.5 1.5 0 0 1-1.5 1.7h-9A1.5 1.5 0 0 1 6 19zM8 8 6.5 4.5 12 6l5.5-1.5L16 8',
  food: 'M12 8c-2-2-7-1.5-7 4 0 4.5 3 8.5 5 8.5.9 0 1.2-.5 2-.5s1.1.5 2 .5c2 0 5-4 5-8.5 0-5.5-5-6-7-4zM12 8c0-2.5 1-4 3-4.5',
  recycle: 'M9 3h6M10 3v4l-2.5 3V19.5A1.5 1.5 0 0 0 9 21h6a1.5 1.5 0 0 0 1.5-1.5V10L14 7V3M7.5 12.5h9M7.5 17h9',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
