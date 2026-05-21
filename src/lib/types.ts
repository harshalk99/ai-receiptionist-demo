export interface TranscriptEntry {
  id: number;
  role: "agent" | "user" | "system";
  text: string;
}

export interface SlotInfo {
  time: string;
  status: "available" | "booked" | "lunch" | "checking" | "target" | "confirmed" | "selected";
  label?: string;
}

export interface ToolEvent {
  id: number;
  tool: string;
  status: "running" | "done" | "error";
  request?: Record<string, unknown>;
  response?: Record<string, unknown>;
  timestamp: number;
}

export interface BookingConfirmation {
  appointment_id: string;
  patient_name: string;
  confirmed_date: string;
  confirmed_time: string;
  reason_for_visit: string;
}

export type CalendarState =
  | "idle"
  | "checking"
  | "available"
  | "unavailable"
  | "booking"
  | "booked";

export type CallStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "ended";

export interface CallSummaryData {
  conversation_id: string;
  agent_id?: string;
  status?: string;
  call_duration_secs?: number | null;
  message_count?: number;
  call_successful?: string | null; // "success" | "failure" | "unknown" | null
  termination_reason?: string | null;
  transcript_summary?: string | null;
  call_summary_title?: string | null;
  data_collection?: Record<string, string> | null;
  evaluations?: { id: string; result: string; rationale: string }[];
  tool_names?: string[];
  transcript?: { role: string; message: string; time_in_call_secs?: number }[];
}
