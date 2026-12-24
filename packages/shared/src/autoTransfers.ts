import { formatInTimeZone } from "date-fns-tz";

/** Rules for the days of automatic transfers, used by the API and by the web app. Days are written YYYY-MM-DD. */

/** The day it is in Korea, wherever the server or the browser runs. */
export const todayInKorea = (now: Date = new Date()) =>
  formatInTimeZone(now, "Asia/Seoul", "yyyy-MM-dd");

/**
 * The first run day AFTER the given day (never the day itself).
 * A month without that day uses its last day: 31 -> April 30, February 28 or 29.
 */
export const nextRunOn = (dayOfMonth: number, after: string): string => {
  const [year, month] = after.split("-").map(Number);
  const runDayOf = (monthsLater: number) => {
    const lastDay = new Date(Date.UTC(year, month + monthsLater, 0)).getUTCDate();
    const day = Math.min(dayOfMonth, lastDay);
    return new Date(Date.UTC(year, month - 1 + monthsLater, day)).toISOString().slice(0, 10);
  };
  return runDayOf(0) > after ? runDayOf(0) : runDayOf(1);
};
