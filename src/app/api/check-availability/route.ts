import { calHeaders, calUrl, CAL_EVENT_TYPE_ID, TIMEZONE, DEFAULT_DURATION } from "@/lib/cal-com";
import { parseTime, toClinicISO, isWeekday, isBusinessHours, formatTime, nextBusinessDay } from "@/lib/time-utils";
import { emit } from "@/lib/event-bus";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Notify browser: tool started
    emit({ type: "tool_start", tool: "check_calendar_availability", request: body, date: body.appointment_date });
    const { appointment_date, preferred_time, reason_for_visit, duration_minutes } = body;

    if (!appointment_date || !preferred_time || !reason_for_visit) {
      return Response.json(
        { success: false, error_code: "INVALID_INPUT", message: "Missing required fields" },
        { status: 400 }
      );
    }

    const duration = duration_minutes || DEFAULT_DURATION;
    const parsed = parseTime(preferred_time);
    if (!parsed) {
      return Response.json(
        { success: false, error_code: "INVALID_INPUT", message: "Invalid time format. Use h:mm AM/PM" },
        { status: 400 }
      );
    }

    if (!isWeekday(appointment_date)) {
      return Response.json(
        { success: false, error_code: "OUTSIDE_BUSINESS_HOURS", message: "Appointments are only available Monday through Friday" },
        { status: 400 }
      );
    }

    if (!isBusinessHours(parsed.hours, parsed.minutes, duration)) {
      return Response.json(
        { success: false, error_code: "OUTSIDE_BUSINESS_HOURS", message: "Requested time is outside business hours (9 AM - 5 PM)" },
        { status: 400 }
      );
    }

    // Query Cal.com for available slots on the requested date
    const startTime = `${appointment_date}T00:00:00.000Z`;
    const endTime = `${appointment_date}T23:59:59.000Z`;

    const slotsRes = await fetch(
      calUrl(`/slots?eventTypeId=${CAL_EVENT_TYPE_ID}&start=${startTime}&end=${endTime}&timeZone=${TIMEZONE}`),
      { headers: calHeaders("2024-09-04") }
    );
    const slotsData = await slotsRes.json();

    // Cal.com returns slots grouped by date
    const availableSlots: string[] = [];
    const slots = slotsData?.data?.slots || slotsData?.data || {};

    // Flatten all available slot times for the date
    const daySlots: string[] = [];
    for (const [, times] of Object.entries(slots)) {
      if (Array.isArray(times)) {
        for (const slot of times) {
          const time = typeof slot === "string" ? slot : slot?.time;
          if (time) daySlots.push(time);
        }
      }
    }

    // Check if the requested time matches an available slot
    const requestedISO = toClinicISO(appointment_date, parsed.hours, parsed.minutes);
    const isAvailable = daySlots.some((s) => s.startsWith(requestedISO));

    if (isAvailable) {
      const result = { success: true, available: true, requested_slot: `${appointment_date} ${preferred_time}`, suggested_slots: [] };
      emit({ type: "tool_done", tool: "check_calendar_availability", response: result, date: appointment_date });
      return Response.json(result);
    }

    // Not available — find up to 3 alternatives from the available slots
    for (const slotTime of daySlots) {
      if (availableSlots.length >= 3) break;
      const dt = new Date(slotTime);
      const h = dt.getHours();
      const m = dt.getMinutes();
      if (isBusinessHours(h, m, duration)) {
        const dateStr = slotTime.split("T")[0];
        availableSlots.push(`${dateStr} ${formatTime(h, m)}`);
      }
    }

    // If fewer than 3, check next business days
    if (availableSlots.length < 3) {
      let nextDate = nextBusinessDay(appointment_date);
      for (let attempt = 0; attempt < 2 && availableSlots.length < 3; attempt++) {
        const nStart = `${nextDate}T00:00:00.000Z`;
        const nEnd = `${nextDate}T23:59:59.000Z`;
        try {
          const nRes = await fetch(
            calUrl(`/slots?eventTypeId=${CAL_EVENT_TYPE_ID}&start=${nStart}&end=${nEnd}&timeZone=${TIMEZONE}`),
            { headers: calHeaders("2024-09-04") }
          );
          const nData = await nRes.json();
          const nSlots = nData?.data?.slots || nData?.data || {};
          for (const [, times] of Object.entries(nSlots)) {
            if (Array.isArray(times)) {
              for (const slot of times) {
                if (availableSlots.length >= 3) break;
                const time = typeof slot === "string" ? slot : slot?.time;
                if (time) {
                  const dt = new Date(time);
                  const h = dt.getHours();
                  const m = dt.getMinutes();
                  if (isBusinessHours(h, m, duration)) {
                    const dateStr = time.split("T")[0];
                    availableSlots.push(`${dateStr} ${formatTime(h, m)}`);
                  }
                }
              }
            }
          }
        } catch {
          // skip this day
        }
        nextDate = nextBusinessDay(nextDate);
      }
    }

    const result = { success: true, available: false, requested_slot: `${appointment_date} ${preferred_time}`, suggested_slots: availableSlots };
    emit({ type: "tool_done", tool: "check_calendar_availability", response: result, date: appointment_date });
    return Response.json(result);
  } catch (error) {
    console.error("check-availability error:", error);
    emit({ type: "tool_error", tool: "check_calendar_availability" });
    return Response.json(
      { success: false, error_code: "CALENDAR_UNAVAILABLE", message: "Failed to check calendar availability" },
      { status: 500 }
    );
  }
}
