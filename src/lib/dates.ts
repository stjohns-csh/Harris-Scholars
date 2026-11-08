/** A date as people read it in New York, for example "Friday, April 23, 2027". */
export function formatDay(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

/** A date and time in New York, for example "November 8, 2026 at 6:38 p.m.". */
export function formatMoment(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" });
  const time = d
    .toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" })
    .replace("AM", "a.m.")
    .replace("PM", "p.m.");
  return `${day} at ${time}`;
}
