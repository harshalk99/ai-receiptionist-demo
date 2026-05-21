import { OPEN_HOUR, CLOSE_HOUR } from "./cal-com";

/**
 * Parse a time string like "3:00 PM" into { hours, minutes } in 24h format.
 */
export function parseTime(timeStr: string): { hours: number; minutes: number } | null {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let hours = parseInt(match[1]);
  const minutes = parseInt(match[2]);
  const period = match[3].toUpperCase();
  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return { hours, minutes };
}

/**
 * Create an ISO datetime string for a given date and time in the clinic timezone.
 */
export function toClinicISO(dateStr: string, hours: number, minutes: number): string {
  const dt = new Date(`${dateStr}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00`);
  // Build an ISO string with timezone offset info for the clinic
  // We use a simple approach: build the local datetime string and append timezone
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dateStr}T${pad(hours)}:${pad(minutes)}:00`;
}

/**
 * Add minutes to a date/time and return new hours/minutes.
 */
export function addMinutes(hours: number, minutes: number, add: number): { hours: number; minutes: number } {
  const total = hours * 60 + minutes + add;
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/**
 * Check if a date is a weekday (Mon-Fri).
 */
export function isWeekday(dateStr: string): boolean {
  const day = new Date(dateStr + "T12:00:00").getDay();
  return day >= 1 && day <= 5;
}

/**
 * Check if a time falls within business hours.
 */
export function isBusinessHours(hours: number, minutes: number, durationMinutes: number): boolean {
  const startMinutes = hours * 60 + minutes;
  const endMinutes = startMinutes + durationMinutes;
  return startMinutes >= OPEN_HOUR * 60 && endMinutes <= CLOSE_HOUR * 60;
}

/**
 * Format hours/minutes to "h:mm AM/PM".
 */
export function formatTime(hours: number, minutes: number): string {
  const period = hours >= 12 ? "PM" : "AM";
  const h = hours % 12 || 12;
  return `${h}:${String(minutes).padStart(2, "0")} ${period}`;
}

/**
 * Get the next business day from a given date string.
 */
export function nextBusinessDay(dateStr: string): string {
  const date = new Date(dateStr + "T12:00:00");
  do {
    date.setDate(date.getDate() + 1);
  } while (date.getDay() === 0 || date.getDay() === 6);
  return date.toISOString().split("T")[0];
}

/**
 * Generate all 30-min slot start times for business hours.
 */
export function generateSlotTimes(): { hours: number; minutes: number }[] {
  const slots: { hours: number; minutes: number }[] = [];
  for (let h = OPEN_HOUR; h < CLOSE_HOUR; h++) {
    slots.push({ hours: h, minutes: 0 });
    slots.push({ hours: h, minutes: 30 });
  }
  return slots;
}
