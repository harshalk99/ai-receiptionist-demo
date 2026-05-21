import { calHeaders, calUrl, CAL_EVENT_TYPE_ID, TIMEZONE, OPEN_HOUR, CLOSE_HOUR } from "@/lib/cal-com";
import { formatTime } from "@/lib/time-utils";
import type { NextRequest } from "next/server";

/** Convert an ISO datetime string to h:m key in a given IANA timezone */
function toTZKey(isoTime: string, tz: string): string {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).format(new Date(isoTime));
  // formatted is like "09:00" or "14:30"
  const [h, m] = formatted.split(":").map(Number);
  return `${h}:${m}`;
}

export async function GET(request: NextRequest) {
  try {
    const date = request.nextUrl.searchParams.get("date");
    if (!date) {
      return Response.json(
        { success: false, error_code: "INVALID_INPUT", message: "Missing date parameter" },
        { status: 400 }
      );
    }

    // Get available slots from Cal.com for this date
    const startTime = `${date}T00:00:00.000Z`;
    const endTime = `${date}T23:59:59.000Z`;

    const slotsRes = await fetch(
      calUrl(`/slots?eventTypeId=${CAL_EVENT_TYPE_ID}&start=${startTime}&end=${endTime}&timeZone=${TIMEZONE}`),
      { headers: calHeaders("2024-09-04") }
    );
    const slotsData = await slotsRes.json();


    // Collect available slot times as a set for fast lookup, converted to clinic timezone
    const availableSet = new Set<string>();
    const calSlots = slotsData?.data?.slots || slotsData?.data || {};

    for (const [, times] of Object.entries(calSlots)) {
      if (Array.isArray(times)) {
        for (const slot of times) {
          const time = typeof slot === "string" ? slot : (slot as { time?: string })?.time;
          if (time) {
            availableSet.add(toTZKey(time, TIMEZONE));
          }
        }
      }
    }

    // Fetch booked events to show patient names
    const bookedMap = new Map<string, string>();
    try {
      const bookingsRes = await fetch(calUrl("/bookings?status=upcoming"), {
        headers: calHeaders("2024-08-13"),
      });
      const bookingsData = await bookingsRes.json();
      const bookings = bookingsData?.data?.bookings || bookingsData?.data || [];

      for (const b of bookings) {
        const bStart = b.startTime || b.start;
        if (typeof bStart !== "string") continue;
        // Check if this booking falls on the requested date in clinic timezone
        const tzDate = new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(new Date(bStart));
        if (tzDate !== date) continue;

        const key = toTZKey(bStart, TIMEZONE);
        const attendees = (b.attendees as Array<{ name: string }>) || [];
        const name = attendees[0]?.name || "";
        const parts = name.split(" ");
        const label = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : name;
        bookedMap.set(key, label);
      }
    } catch {
      // Bookings fetch failed — skip labels
    }

    // Generate 15-min slot entries
    const slots: { time: string; status: string; label?: string }[] = [];
    for (let h = OPEN_HOUR; h < CLOSE_HOUR; h++) {
      for (const m of [0, 15, 30, 45]) {
        const time = formatTime(h, m);
        const key = `${h}:${m}`;

        // Lunch break (12:00 and 12:15)
        if (h === 12 && m < 30) {
          slots.push({ time, status: "lunch" });
          continue;
        }

        if (bookedMap.has(key)) {
          slots.push({ time, status: "booked", label: bookedMap.get(key) });
        } else if (availableSet.size > 0 && !availableSet.has(key)) {
          // Cal.com returned slot data but this one wasn't available
          slots.push({ time, status: "booked" });
        } else {
          // Available (or Cal.com returned no data — default to available)
          slots.push({ time, status: "available" });
        }
      }
    }

    return Response.json({ date, slots });
  } catch (error) {
    console.error("day-slots error:", error);
    return Response.json(
      { success: false, error_code: "CALENDAR_UNAVAILABLE", message: "Failed to load day slots" },
      { status: 500 }
    );
  }
}
