export const HOSPITAL_TIME_ZONE = "Africa/Addis_Ababa";

export function localDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: HOSPITAL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function localDateParts(dateKey: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const parts = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  const roundTrip = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  if (roundTrip.getUTCFullYear() !== parts.year || roundTrip.getUTCMonth() !== parts.month - 1 || roundTrip.getUTCDate() !== parts.day) return null;
  return parts;
}

export function weekdayForLocalDate(dateKey: string) {
  const parts = localDateParts(dateKey);
  if (!parts) return null;
  // Addis Ababa has no daylight saving time and uses UTC+03:00.
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

export function localTimeToUtc(dateKey: string, time: string) {
  const parts = localDateParts(dateKey);
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!parts || !match) throw new Error("Invalid local date or time");
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, Number(match[1]) - 3, Number(match[2])));
}

export function formatAddisDateTime(date: Date, options?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-ET", {
    timeZone: HOSPITAL_TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short",
    ...options,
  }).format(date);
}

export function formatAddisTime(date: Date) {
  return new Intl.DateTimeFormat("en-ET", { timeZone: HOSPITAL_TIME_ZONE, hour: "numeric", minute: "2-digit" }).format(date);
}

export function formatEthiopianDate(date: Date) {
  return new Intl.DateTimeFormat("en-ET-u-ca-ethiopic", { timeZone: HOSPITAL_TIME_ZONE, year: "numeric", month: "long", day: "numeric" }).format(date);
}
