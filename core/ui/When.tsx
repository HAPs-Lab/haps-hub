import { timeAgo } from '../data/time';

/** "3 days ago"; the exact date and time show on hover. */
export function When({ date }: { date: string }) {
  return (
    <time dateTime={date} title={new Date(date).toLocaleString()}>
      {timeAgo(date)}
    </time>
  );
}
