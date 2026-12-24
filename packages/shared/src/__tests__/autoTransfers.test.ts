import { describe, expect, it } from "vitest";
import { nextRunOn, todayInKorea } from "../autoTransfers";

describe("days of automatic transfers", () => {
  it.each([
    [25, "2026-12-24", "2026-12-25"],
    [24, "2026-12-24", "2027-01-24"], // never the day itself
    [1, "2026-12-31", "2027-01-01"],
    [31, "2027-01-31", "2027-02-28"], // a month without that day: its last day
    [31, "2027-02-28", "2027-03-31"], // and back to the 31st
    [31, "2027-04-29", "2027-04-30"],
    [30, "2028-01-30", "2028-02-29"], // leap year
    [29, "2027-02-27", "2027-02-28"],
  ])("day %i after %s is %s", (day, after, expected) => {
    expect(nextRunOn(day, after)).toBe(expected);
  });

  it("today is the day in Korea, not in UTC", () => {
    expect(todayInKorea(new Date("2026-12-24T14:59:59Z"))).toBe("2026-12-24");
    expect(todayInKorea(new Date("2026-12-24T15:00:00Z"))).toBe("2026-12-25");
  });
});
