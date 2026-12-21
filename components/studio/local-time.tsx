"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * A time in the reader's own time zone: "10:24" today, "Oct 26" before that.
 * The server can't know the zone, so it renders an empty slot of the same height
 * and the browser fills it in after hydration.
 */
export function LocalTime({ date, className }: { date: Date; className?: string }) {
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false);
  const iso = date.toISOString();
  if (!inBrowser) return <time dateTime={iso} className={className} aria-hidden>&nbsp;</time>;

  const sameDay = new Date().toDateString() === date.toDateString();
  const text = sameDay
    ? new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date)
    : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
  return (
    <time dateTime={iso} className={className}>
      {text}
    </time>
  );
}
