const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['minute', 60],
  ['hour', 3600],
  ['day', 86400],
];

/** "just now", "3 hours ago", "yesterday"; a plain date once it is over a week old. */
export function timeAgo(iso: string, now = Date.now()): string {
  const then = new Date(iso);
  const seconds = (now - then.getTime()) / 1000;
  if (seconds < 60) return 'just now';
  if (seconds >= 7 * 86400) {
    const sameYear = then.getFullYear() === new Date(now).getFullYear();
    return then.toLocaleDateString('en', { day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric' });
  }
  const [unit, size] = STEPS.findLast(([, s]) => seconds >= s)!;
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(-Math.floor(seconds / size), unit);
}
