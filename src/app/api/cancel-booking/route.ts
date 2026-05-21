import { calHeaders, calUrl } from "@/lib/cal-com";
import { parseTime } from "@/lib/time-utils";
import { emit } from "@/lib/event-bus";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    emit({ type: "tool_start", tool: "cancel_calendar_booking", request: body, date: body.appointment_date });
    const { patient_name, appointment_date, appointment_time, cancellation_confirmed, booking_uid } = body;

    if (!patient_name || !appointment_date || !appointment_time) {
      return Response.json(
        { success: false, error_code: "INVALID_INPUT", message: "Missing required fields" },
        { status: 400 }
      );
    }

    if (cancellation_confirmed !== true) {
      return Response.json(
        { success: false, error_code: "INVALID_INPUT", message: "Cancellation must be confirmed" },
        { status: 400 }
      );
    }

    // Find the booking UID
    let uid = booking_uid;
    if (!uid) {
      const listRes = await fetch(calUrl("/bookings?status=upcoming"), {
        headers: calHeaders("2024-08-13"),
      });
      const listData = await listRes.json();
      const bookings = listData?.data?.bookings || listData?.data || [];

      const parsed = parseTime(appointment_time);
      const targetStart = parsed
        ? `${appointment_date}T${String(parsed.hours).padStart(2, "0")}:${String(parsed.minutes).padStart(2, "0")}`
        : appointment_date;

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
          { success: false, error_code: "APPOINTMENT_NOT_FOUND", message: "Could not find the appointment" },
          { status: 404 }
        );
      }
      uid = match.uid;
    }

    // Cancel via Cal.com
    const cancelRes = await fetch(calUrl(`/bookings/${uid}/cancel`), {
      method: "POST",
      headers: calHeaders("2024-08-13"),
    });

    if (!cancelRes.ok) {
      const cancelData = await cancelRes.json();
      console.error("Cal.com cancel error:", cancelData);
      return Response.json(
        { success: false, error_code: "CALENDAR_UNAVAILABLE", message: "Failed to cancel booking" },
        { status: 500 }
      );
    }

    const appointmentId = `apt_${uid.toString().substring(0, 8)}`;

    const result = { success: true, appointment_id: appointmentId, status: "canceled" };
    emit({ type: "tool_done", tool: "cancel_calendar_booking", response: result, date: appointment_date });
    return Response.json(result);
  } catch (error) {
    console.error("cancel-booking error:", error);
    emit({ type: "tool_error", tool: "cancel_calendar_booking" });
    return Response.json(
      { success: false, error_code: "CALENDAR_UNAVAILABLE", message: "Failed to cancel booking" },
      { status: 500 }
    );
  }
}
