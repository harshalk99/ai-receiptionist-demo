import { calHeaders, calUrl, TIMEZONE, DEFAULT_DURATION } from "@/lib/cal-com";
import { parseTime, isWeekday, isBusinessHours } from "@/lib/time-utils";
import { emit } from "@/lib/event-bus";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    emit({ type: "tool_start", tool: "reschedule_calendar_booking", request: body, date: body.new_appointment_date });
    const {
      patient_name,
      current_appointment_date,
      current_appointment_time,
      new_appointment_date,
      new_appointment_time,
      booking_uid,
    } = body;

    if (!patient_name || !new_appointment_date || !new_appointment_time) {
      return Response.json(
        { success: false, error_code: "INVALID_INPUT", message: "Missing required fields" },
        { status: 400 }
      );
    }

    const newParsed = parseTime(new_appointment_time);
    if (!newParsed) {
      return Response.json(
        { success: false, error_code: "INVALID_INPUT", message: "Invalid new time format" },
        { status: 400 }
      );
    }

    if (!isWeekday(new_appointment_date) || !isBusinessHours(newParsed.hours, newParsed.minutes, DEFAULT_DURATION)) {
      return Response.json(
        { success: false, error_code: "OUTSIDE_BUSINESS_HOURS", message: "New time is outside business hours" },
        { status: 400 }
      );
    }

    // Find the booking UID — either passed directly or search by listing bookings
    let uid = booking_uid;
    if (!uid) {
      // List bookings and find by patient name + date
      const listRes = await fetch(calUrl("/bookings?status=upcoming"), {
        headers: calHeaders("2024-08-13"),
      });
      const listData = await listRes.json();
      const bookings = listData?.data?.bookings || listData?.data || [];

      const currentParsed = parseTime(current_appointment_time || "");
      const targetStart = currentParsed
        ? `${current_appointment_date}T${String(currentParsed.hours).padStart(2, "0")}:${String(currentParsed.minutes).padStart(2, "0")}`
        : current_appointment_date;

      const match = bookings.find((b: Record<string, unknown>) => {
        const attendees = (b.attendees as Array<{ name: string }>) || [];
        const nameMatch = attendees.some(
          (a) => a.name?.toLowerCase() === patient_name.toLowerCase()
        );
        const timeMatch = typeof b.startTime === "string" && b.startTime.includes(targetStart);
        return nameMatch && timeMatch;
      });

      if (!match) {
        return Response.json(
          { success: false, error_code: "APPOINTMENT_NOT_FOUND", message: "Could not find the existing appointment" },
          { status: 404 }
        );
      }
      uid = match.uid;
    }

    // Reschedule via Cal.com
    const newStartISO = `${new_appointment_date}T${String(newParsed.hours).padStart(2, "0")}:${String(newParsed.minutes).padStart(2, "0")}:00`;

    const rescheduleRes = await fetch(calUrl(`/bookings/${uid}/reschedule`), {
      method: "POST",
      headers: calHeaders("2024-08-13"),
      body: JSON.stringify({
        start: newStartISO,
        timeZone: TIMEZONE,
      }),
    });

    const rescheduleData = await rescheduleRes.json();

    if (!rescheduleRes.ok) {
      console.error("Cal.com reschedule error:", rescheduleData);
      if (rescheduleRes.status === 409) {
        return Response.json(
          { success: false, error_code: "SLOT_TAKEN", message: "The new time slot is not available" },
          { status: 409 }
        );
      }
      return Response.json(
        { success: false, error_code: "CALENDAR_UNAVAILABLE", message: "Failed to reschedule booking" },
        { status: 500 }
      );
    }

    const newBooking = rescheduleData?.data;
    const appointmentId = `apt_${(newBooking?.uid || uid).toString().substring(0, 8)}`;

    const result = {
      success: true,
      appointment_id: appointmentId,
      booking_uid: newBooking?.uid || uid,
      new_date: new_appointment_date,
      new_time: new_appointment_time,
    };
    emit({ type: "tool_done", tool: "reschedule_calendar_booking", response: result, date: new_appointment_date });
    return Response.json(result);
  } catch (error) {
    console.error("reschedule-booking error:", error);
    emit({ type: "tool_error", tool: "reschedule_calendar_booking" });
    return Response.json(
      { success: false, error_code: "CALENDAR_UNAVAILABLE", message: "Failed to reschedule booking" },
      { status: 500 }
    );
  }
}
