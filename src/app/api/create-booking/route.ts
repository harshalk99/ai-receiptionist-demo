import { calHeaders, calUrl, CAL_EVENT_TYPE_ID, TIMEZONE, DEFAULT_DURATION } from "@/lib/cal-com";
import { parseTime, isWeekday, isBusinessHours } from "@/lib/time-utils";
import { emit } from "@/lib/event-bus";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    emit({ type: "tool_start", tool: "create_calendar_booking", request: body, date: body.appointment_date });
    const {
      patient_name,
      patient_type,
      reason_for_visit,
      appointment_date,
      appointment_time,
      phone_number,
      email,
    } = body;

    if (!patient_name || !patient_type || !reason_for_visit || !appointment_date || !appointment_time) {
      return Response.json(
        { success: false, error_code: "INVALID_INPUT", message: "Missing required fields" },
        { status: 400 }
      );
    }

    const parsed = parseTime(appointment_time);
    if (!parsed) {
      return Response.json(
        { success: false, error_code: "INVALID_INPUT", message: "Invalid time format" },
        { status: 400 }
      );
    }

    if (!isWeekday(appointment_date) || !isBusinessHours(parsed.hours, parsed.minutes, DEFAULT_DURATION)) {
      return Response.json(
        { success: false, error_code: "OUTSIDE_BUSINESS_HOURS", message: "Requested time is outside business hours" },
        { status: 400 }
      );
    }

    // Build ISO start time
    const startISO = `${appointment_date}T${String(parsed.hours).padStart(2, "0")}:${String(parsed.minutes).padStart(2, "0")}:00`;

    // Create booking via Cal.com
    const bookingRes = await fetch(calUrl("/bookings"), {
      method: "POST",
      headers: calHeaders("2024-08-13"),
      body: JSON.stringify({
        eventTypeId: parseInt(CAL_EVENT_TYPE_ID),
        start: startISO,
        timeZone: TIMEZONE,
        attendee: {
          name: patient_name,
          email: email || "noreply@brightsmile.demo",
          timeZone: TIMEZONE,
          language: "en",
        },
        metadata: {
          patient_type,
          reason_for_visit,
          phone_number: phone_number || "",
          source: "ElevenLabs AI Receptionist",
        },
      }),
    });

    const bookingData = await bookingRes.json();

    if (!bookingRes.ok) {
      console.error("Cal.com booking error:", bookingData);
      // Check if it's a slot conflict
      if (bookingRes.status === 409 || bookingData?.error?.includes("unavailable")) {
        return Response.json(
          { success: false, error_code: "SLOT_TAKEN", message: "This slot was just booked. Please try another time." },
          { status: 409 }
        );
      }
      return Response.json(
        { success: false, error_code: "CALENDAR_UNAVAILABLE", message: bookingData?.message || "Failed to create booking" },
        { status: 500 }
      );
    }

    const booking = bookingData?.data;
    const appointmentId = `apt_${(booking?.uid || booking?.id || "").toString().substring(0, 8)}`;

    const result = {
      success: true,
      appointment_id: appointmentId,
      booking_uid: booking?.uid,
      confirmed_date: appointment_date,
      confirmed_time: appointment_time,
    };
    emit({ type: "tool_done", tool: "create_calendar_booking", response: result, date: appointment_date });
    return Response.json(result);
  } catch (error) {
    console.error("create-booking error:", error);
    emit({ type: "tool_error", tool: "create_calendar_booking" });
    return Response.json(
      { success: false, error_code: "CALENDAR_UNAVAILABLE", message: "Failed to create booking" },
      { status: 500 }
    );
  }
}
