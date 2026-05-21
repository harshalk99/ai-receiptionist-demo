const CAL_API_BASE = "https://api.cal.com/v2";

export const CAL_API_KEY = process.env.CAL_API_KEY!;
export const CAL_EVENT_TYPE_ID = process.env.CAL_EVENT_TYPE_ID!;
export const CAL_USERNAME = process.env.CAL_USERNAME || "";
export const TIMEZONE = process.env.CLINIC_TIMEZONE || "America/New_York";
export const OPEN_HOUR = parseInt(process.env.CLINIC_OPEN_HOUR || "9");
export const CLOSE_HOUR = parseInt(process.env.CLINIC_CLOSE_HOUR || "17");
export const DEFAULT_DURATION = parseInt(process.env.DEFAULT_DURATION_MINUTES || "30");

export function calHeaders(apiVersion: string = "2024-08-13") {
  return {
    Authorization: `Bearer ${CAL_API_KEY}`,
    "Content-Type": "application/json",
    "cal-api-version": apiVersion,
  };
}

export function calUrl(path: string) {
  return `${CAL_API_BASE}${path}`;
}
