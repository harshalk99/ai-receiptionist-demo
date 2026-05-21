"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useConversation } from "@elevenlabs/react";
import {
  Stethoscope,
  Phone,
  PhoneOff,
  Activity,
  Loader2,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  Mic,
  Wifi,
  AppWindow,
  ArrowRight,
} from "lucide-react";
import Waveform from "./waveform";
import StatusPill from "./status-pill";
import TranscriptPanel from "./transcript-panel";
import CalendarPanel from "./calendar-panel";
import ToolFeed from "./tool-feed";
import ConfirmationCard from "./confirmation-card";
import CallSummary from "./call-summary";
import type {
  TranscriptEntry,
  SlotInfo,
  ToolEvent,
  BookingConfirmation,
  CallStatus,
  CalendarState,
} from "@/lib/types";

const AGENT_ID = "agent_5101kn7yekvgfgbsbvesdxy8axys";

// ---------- Helper: generate empty slot grid ----------

function generateEmptySlots(): SlotInfo[] {
  const slots: SlotInfo[] = [];
  for (let h = 9; h < 17; h++) {
    for (const m of [0, 15, 30, 45]) {
      const period = h >= 12 ? "PM" : "AM";
      const displayH = h % 12 || 12;
      const time = `${displayH}:${String(m).padStart(2, "0")} ${period}`;
      if (h === 12 && m < 30) {
        slots.push({ time, status: "lunch" });
      } else {
        slots.push({ time, status: "available" });
      }
    }
  }
  return slots;
}

// ---------- Helper: today's date as YYYY-MM-DD ----------

function todayDate(): string {
  // Use Asia/Kolkata timezone to match clinic timezone
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(new Date()); // returns YYYY-MM-DD in en-CA locale
}

// ---------- Helper: extract time from tool call params ----------

function normalizeTime(t: string): string | null {
  const match = t?.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!match) return null;
  const h = parseInt(match[1]);
  const m = match[2];
  const p = match[3].toUpperCase();
  return `${h}:${m} ${p}`;
}

// ---------- Helper: detect a date from speech (user or agent) ----------

const MONTH_NAMES: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

const DAY_NAMES: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
};

// Word ordinals → number (speech-to-text often writes "tenth" not "10th")
const ORDINAL_WORDS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7,
  eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13,
  fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18,
  nineteenth: 19, twentieth: 20, "twenty first": 21, "twenty second": 22,
  "twenty third": 23, "twenty fourth": 24, "twenty fifth": 25, "twenty sixth": 26,
  "twenty seventh": 27, "twenty eighth": 28, "twenty ninth": 29, thirtieth: 30,
  "thirty first": 31,
};
const ORDINAL_PATTERN = Object.keys(ORDINAL_WORDS).sort((a, b) => b.length - a.length).join("|");

function todayIST(): Date {
  // Get current date in IST
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const y = parseInt(parts.find(p => p.type === "year")!.value);
  const m = parseInt(parts.find(p => p.type === "month")!.value) - 1;
  const d = parseInt(parts.find(p => p.type === "day")!.value);
  return new Date(y, m, d);
}

function toYMD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseDay(s: string): number | null {
  // Try digit: "10", "10th", "3rd"
  const digitMatch = s.match(/^(\d{1,2})(?:st|nd|rd|th)?$/);
  if (digitMatch) return parseInt(digitMatch[1]);
  // Try word ordinal: "tenth", "twenty first"
  const n = ORDINAL_WORDS[s.trim()];
  return n ?? null;
}

const MONTHS_PATTERN = "(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)";
const DAY_PATTERN = `(?:\\d{1,2}(?:st|nd|rd|th)?|${ORDINAL_PATTERN})`;

function buildDate(dayNum: number, month: number, now: Date): string {
  let year = now.getFullYear();
  const candidate = new Date(year, month - 1, dayNum);
  if (candidate < now) year++;
  return `${year}-${String(month).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
}

function detectDate(text: string): string | null {
  const lower = text.toLowerCase();
  const now = todayIST();

  // Match YYYY-MM-DD
  const iso = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];

  // Match "April 10th", "April tenth", "March 3", "March third" (month first)
  const monthFirst = new RegExp(`\\b(${MONTHS_PATTERN})\\s+(${DAY_PATTERN})\\b`, "i");
  const mf = lower.match(monthFirst);
  if (mf) {
    const month = MONTH_NAMES[mf[1]];
    const day = parseDay(mf[2]);
    if (month && day && day >= 1 && day <= 31) return buildDate(day, month, now);
  }

  // Match "10th April", "tenth April", "10th of April", "tenth of April" (day first)
  const dayFirst = new RegExp(`\\b(${DAY_PATTERN})\\s+(?:of\\s+)?(${MONTHS_PATTERN})\\b`, "i");
  const df = lower.match(dayFirst);
  if (df) {
    const day = parseDay(df[1]);
    const month = MONTH_NAMES[df[2]];
    if (month && day && day >= 1 && day <= 31) return buildDate(day, month, now);
  }

  // Match "MM/DD" or "M/D"
  const slashDate = text.match(/\b(\d{1,2})\/(\d{1,2})\b/);
  if (slashDate) {
    const month = parseInt(slashDate[1]);
    const day = parseInt(slashDate[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return buildDate(day, month, now);
  }

  // "tomorrow"
  if (/\btomorrow\b/.test(lower)) {
    const d = new Date(now); d.setDate(d.getDate() + 1); return toYMD(d);
  }
  // "day after tomorrow"
  if (/\bday after tomorrow\b/.test(lower)) {
    const d = new Date(now); d.setDate(d.getDate() + 2); return toYMD(d);
  }

  // "next Monday", "this Friday", etc.
  const nextDay = lower.match(/\b(?:next|this|coming)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/);
  if (nextDay) {
    const target = DAY_NAMES[nextDay[1]];
    const d = new Date(now);
    let diff = target - d.getDay();
    if (diff <= 0) diff += 7;
    d.setDate(d.getDate() + diff);
    return toYMD(d);
  }

  // Just a day name: "Monday", "Friday"
  const justDay = lower.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/);
  if (justDay) {
    const target = DAY_NAMES[justDay[1]];
    const d = new Date(now);
    let diff = target - d.getDay();
    if (diff <= 0) diff += 7;
    d.setDate(d.getDate() + diff);
    return toYMD(d);
  }

  return null;
}

// ---------- Helper: detect ALL times from speech ----------

const WORD_TO_NUM: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const MINUTE_WORDS: Record<string, string> = {
  "o'clock": "00", "oclock": "00", "o clock": "00",
  fifteen: "15", thirty: "30", "forty five": "45", "forty-five": "45",
};

// Normalize various am/pm formats: "p m", "pm", "p.m.", "a m", "am", "a.m." → "am"/"pm"
function normalizeAmPm(input: string): string {
  return input.replace(/\s/g, "").replace(/\./g, "").toLowerCase();
}

// The AM/PM pattern that handles: "pm", "p m", "p.m.", "a m", "am", "a.m."
const AMPM_PATTERN = "(?:a\\.?\\s*m\\.?|p\\.?\\s*m\\.?)";

function detectAllTimes(text: string): string[] {
  const times: string[] = [];
  const lower = text.toLowerCase();
  let match;

  // Pattern 1: digit-based — "10:00 AM", "2:30 PM", "10 AM", "2 P M", "10:00 p.m.", "2 p m"
  const digitRegex = new RegExp(
    `\\b(\\d{1,2})(?::(\\d{2}))?\\s*(${AMPM_PATTERN})\\b`,
    "gi"
  );
  while ((match = digitRegex.exec(lower)) !== null) {
    const h = parseInt(match[1]);
    const m = match[2] || "00";
    const p = normalizeAmPm(match[3]).toUpperCase();
    if (h >= 1 && h <= 12) {
      times.push(`${h}:${m} ${p}`);
    }
  }

  // Pattern 2: word-based — "one pm", "one fifteen p m", "one thirty p.m.", "two p m"
  const wordHours = Object.keys(WORD_TO_NUM).join("|");
  const wordMinutes = Object.keys(MINUTE_WORDS).join("|");
  const wordRegex = new RegExp(
    `\\b(${wordHours})\\s+(?:(${wordMinutes})\\s+)?(${AMPM_PATTERN})\\b`,
    "gi"
  );
  while ((match = wordRegex.exec(lower)) !== null) {
    const h = WORD_TO_NUM[match[1].toLowerCase()];
    const m = match[2] ? (MINUTE_WORDS[match[2].toLowerCase()] || "00") : "00";
    const p = normalizeAmPm(match[3]).toUpperCase();
    if (h >= 1 && h <= 12) {
      const timeStr = `${h}:${m} ${p}`;
      if (!times.includes(timeStr)) {
        times.push(timeStr);
      }
    }
  }

  return times;
}

// ---------- Main Demo Component ----------

export default function Demo() {
  const calendarDateRef = useRef(todayDate());
  const [callStatus, setCallStatus] = useState<CallStatus>("idle");
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [calendarDate, _setCalendarDate] = useState(todayDate);
  const setCalendarDate = useCallback((d: string) => { calendarDateRef.current = d; _setCalendarDate(d); }, []);
  const [slots, setSlots] = useState<SlotInfo[]>(generateEmptySlots);
  const [toolEvents, setToolEvents] = useState<ToolEvent[]>([]);
  const [booking, setBooking] = useState<BookingConfirmation | null>(null);
  const [calendarState, setCalendarState] = useState<CalendarState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [chatInput, setChatInput] = useState("");
  const [isMuted, setIsMuted] = useState(false);
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const conversationIdRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval>>(null);

  const idCounter = useRef(0);
  const nextId = () => ++idCounter.current;

  // Stable refs for callbacks used by useConversation
  const addTranscriptRef = useRef<(entry: Omit<TranscriptEntry, "id">) => void>(() => {});
  const addToolEventRef = useRef<(evt: Omit<ToolEvent, "id" | "timestamp">) => void>(() => {});
  const updateToolEventRef = useRef<(tool: string, update: Partial<ToolEvent>) => void>(() => {});
  const fetchDaySlotsRef = useRef<(date: string) => void>(() => {});
  const setCalendarDateRef = useRef<(date: string) => void>(() => {});
  const setSlotsRef = useRef(setSlots);
  const setCalendarStateRef = useRef(setCalendarState);
  const activeSlotRef = useRef<string | null>(null); // tracks the time slot being discussed
  const dateLockedRef = useRef(false); // true after the calendar has switched to a discussed date
  setSlotsRef.current = setSlots;
  setCalendarStateRef.current = setCalendarState;

  const addTranscript = useCallback(
    (entry: Omit<TranscriptEntry, "id">) => {
      setTranscript((prev) => [...prev, { ...entry, id: nextId() }]);
    },
    []
  );

  const addToolEvent = useCallback(
    (evt: Omit<ToolEvent, "id" | "timestamp">) => {
      setToolEvents((prev) => [
        ...prev,
        { ...evt, id: nextId(), timestamp: Date.now() },
      ]);
    },
    []
  );

  const updateToolEvent = useCallback((tool: string, update: Partial<ToolEvent>) => {
    setToolEvents((prev) =>
      prev.map((e) => (e.tool === tool && e.status === "running" ? { ...e, ...update } : e))
    );
  }, []);

  // Keep refs current
  addTranscriptRef.current = addTranscript;
  addToolEventRef.current = addToolEvent;
  updateToolEventRef.current = updateToolEvent;

  // ---------- ElevenLabs Conversation Hook ----------

  const conversation = useConversation({
    onConnect: (props) => {
      setCallStatus("connected");
      const cid = props?.conversationId;
      console.log("[11labs] onConnect props:", props, "conversationId:", cid);
      if (cid) {
        conversationIdRef.current = cid;
        setConversationId(cid);
      }
      addTranscriptRef.current({ role: "system", text: "Conversation started" });
    },
    onDisconnect: () => {
      setCallStatus("ended");
      addTranscriptRef.current({ role: "system", text: "Conversation ended" });
      if (timerRef.current) clearInterval(timerRef.current);
    },
    onMessage: (message) => {
      // Use role (new SDK) with fallback to source (deprecated) for safety
      const rawRole = message.role ?? (message.source === "user" ? "user" : "agent");
      const role = rawRole === "user" ? "user" : "agent";
      console.log("[11labs] onMessage:", { role, text: message.message, raw: message });
      addTranscriptRef.current({ role, text: message.message });

      // Auto-detect dates from BOTH user and agent messages to update calendar
      const dateMatch = detectDate(message.message);
      if (dateMatch) {
        console.log("[11labs] Detected date in speech:", dateMatch, "from", role);
        dateLockedRef.current = true;
        setCalendarDateRef.current(dateMatch);
        fetchDaySlotsRef.current(dateMatch);
      }

      // Only highlight times AFTER a date has been confirmed
      if (dateLockedRef.current) {
        const times = detectAllTimes(message.message);
        if (times.length > 0) {
          console.log("[11labs] Detected times in speech:", times, "from", role);
          // Track the last mentioned time as the "active" one
          activeSlotRef.current = times[times.length - 1];
          // Highlight all mentioned times
          const timeSet = new Set(times);
          setSlotsRef.current((prev) =>
            prev.map((s) => {
              if (timeSet.has(s.time) && s.status === "available") {
                return { ...s, status: "selected" };
              }
              return s;
            })
          );
        }
      }
    },
    onError: (error) => {
      console.error("ElevenLabs error:", error);
      addTranscriptRef.current({ role: "system", text: `Error: ${error}` });
    },
    onModeChange: () => {
      // isSpeaking is tracked via conversation.isSpeaking
    },
    onAgentToolRequest: (request) => {
      console.log("[11labs] onAgentToolRequest:", request);
      addToolEventRef.current({
        tool: request.tool_name,
        status: "running",
        request: { tool_call_id: request.tool_call_id, tool_type: request.tool_type },
      });

      const isBookingTool = ["calcom_create_booking", "create_calendar_booking"].includes(request.tool_name);

      if (isBookingTool) {
        setCalendarStateRef.current("booking");
        // Pulse the active slot amber during booking
        if (activeSlotRef.current) {
          setSlotsRef.current((prev) =>
            prev.map((s) =>
              s.time === activeSlotRef.current && s.status !== "booked" && s.status !== "lunch"
                ? { ...s, status: "checking" }
                : s
            )
          );
        }
      } else {
        setCalendarStateRef.current("checking");
        // Pulse ALL selected slots amber while searching
        setSlotsRef.current((prev) =>
          prev.map((s) =>
            s.status === "selected" ? { ...s, status: "checking" } : s
          )
        );
      }
    },
    onAgentToolResponse: (response) => {
      console.log("[11labs] onAgentToolResponse:", response);
      updateToolEventRef.current(response.tool_name, {
        status: response.is_error ? "error" : "done",
        response: { tool_call_id: response.tool_call_id, is_error: response.is_error },
      });

      const isBookingTool = ["calcom_create_booking", "calcom_cancel_booking", "create_calendar_booking", "cancel_calendar_booking"].includes(response.tool_name);
      const isAvailabilityTool = ["calcom_get_available_slots", "check_calendar_availability"].includes(response.tool_name);

      if (isBookingTool && !response.is_error) {
        setCalendarStateRef.current("booked");
        // Mark the active slot as confirmed (green with ring)
        if (activeSlotRef.current) {
          setSlotsRef.current((prev) =>
            prev.map((s) =>
              s.time === activeSlotRef.current && s.status !== "booked" && s.status !== "lunch"
                ? { ...s, status: "confirmed" }
                : s
            )
          );
        }
        fetchDaySlotsRef.current(calendarDateRef.current);
      } else if (isAvailabilityTool && !response.is_error) {
        setCalendarStateRef.current("available");
        // Turn all checking/selected slots to target (green = available)
        setSlotsRef.current((prev) =>
          prev.map((s) =>
            s.status === "checking" || s.status === "selected"
              ? { ...s, status: "target" }
              : s
          )
        );
      } else if (response.is_error) {
        setCalendarStateRef.current("idle");
        setSlotsRef.current((prev) =>
          prev.map((s) =>
            s.status === "checking" || s.status === "selected"
              ? { ...s, status: "available" }
              : s
          )
        );
      } else {
        setCalendarStateRef.current("idle");
      }
    },
    onDebug: (props) => {
      console.log("[11labs] debug:", props);
    },
  });

  // ---------- Client Tools (intercept tool calls from agent) ----------
  // These are defined as client-side tools so we can visualize them in the UI.
  // The agent's server-side webhook tools will also work — these are additive.

  const clientTools = useRef({
    check_calendar_availability: async (params: Record<string, unknown>) => {
      const toolName = "check_calendar_availability";
      addToolEventRef.current({ tool: toolName, status: "running", request: params });

      // Update calendar to show checking state
      const time = normalizeTime(params.preferred_time as string);
      if (time) {
        setSlots((prev) =>
          prev.map((s) => (s.time === time ? { ...s, status: "checking" } : s))
        );
      }
      if (params.appointment_date) {
        setCalendarDate(params.appointment_date as string);
        fetchDaySlots(params.appointment_date as string);
      }
      setCalendarState("checking");

      try {
        const res = await fetch("/api/check-availability", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
        const data = await res.json();
        updateToolEventRef.current(toolName, { status: "done", response: data });

        if (data.available && time) {
          setSlots((prev) =>
            prev.map((s) => (s.time === time ? { ...s, status: "target" } : s))
          );
          setCalendarState("available");
        } else {
          if (time) {
            setSlots((prev) =>
              prev.map((s) => (s.time === time ? { ...s, status: "available" } : s))
            );
          }
          setCalendarState("unavailable");
        }
        return JSON.stringify(data);
      } catch (err) {
        updateToolEventRef.current(toolName, { status: "error" });
        setCalendarState("idle");
        return JSON.stringify({ error: "Failed to check availability" });
      }
    },

    create_calendar_booking: async (params: Record<string, unknown>) => {
      const toolName = "create_calendar_booking";
      addToolEventRef.current({ tool: toolName, status: "running", request: params });
      setCalendarState("booking");

      try {
        const res = await fetch("/api/create-booking", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
        const data = await res.json();
        updateToolEventRef.current(toolName, { status: "done", response: data });

        if (data.success) {
          const time = normalizeTime(params.appointment_time as string);
          const name = params.patient_name as string;
          const nameParts = name.split(" ");
          const label =
            nameParts.length > 1
              ? `${nameParts[0]} ${nameParts[nameParts.length - 1][0]}.`
              : name;

          if (time) {
            setSlots((prev) =>
              prev.map((s) =>
                s.time === time ? { ...s, status: "confirmed", label } : s
              )
            );
          }
          setCalendarState("booked");
          setBooking({
            appointment_id: data.appointment_id,
            patient_name: name,
            confirmed_date: data.confirmed_date,
            confirmed_time: data.confirmed_time,
            reason_for_visit: params.reason_for_visit as string,
          });
          // Refresh calendar
          if (params.appointment_date) {
            fetchDaySlots(params.appointment_date as string);
          }
        }
        return JSON.stringify(data);
      } catch (err) {
        updateToolEventRef.current(toolName, { status: "error" });
        return JSON.stringify({ error: "Failed to create booking" });
      }
    },

    reschedule_calendar_booking: async (params: Record<string, unknown>) => {
      const toolName = "reschedule_calendar_booking";
      addToolEventRef.current({ tool: toolName, status: "running", request: params });

      try {
        const res = await fetch("/api/reschedule-booking", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
        const data = await res.json();
        updateToolEventRef.current(toolName, { status: "done", response: data });
        if (data.success && data.new_date) {
          setCalendarDate(data.new_date);
          fetchDaySlots(data.new_date);
        }
        return JSON.stringify(data);
      } catch (err) {
        updateToolEventRef.current(toolName, { status: "error" });
        return JSON.stringify({ error: "Failed to reschedule" });
      }
    },

    cancel_calendar_booking: async (params: Record<string, unknown>) => {
      const toolName = "cancel_calendar_booking";
      addToolEventRef.current({ tool: toolName, status: "running", request: params });

      try {
        const res = await fetch("/api/cancel-booking", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
        const data = await res.json();
        updateToolEventRef.current(toolName, { status: "done", response: data });
        if (data.success && params.appointment_date) {
          fetchDaySlots(params.appointment_date as string);
        }
        return JSON.stringify(data);
      } catch (err) {
        updateToolEventRef.current(toolName, { status: "error" });
        return JSON.stringify({ error: "Failed to cancel" });
      }
    },
  });

  // ---------- Fetch live calendar slots ----------

  const fetchDaySlots = async (date: string) => {
    try {
      const res = await fetch(`/api/day-slots?date=${date}`);
      const data = await res.json();
      if (data.slots) {
        setSlots(
          data.slots.map((s: { time: string; status: string; label?: string }) => ({
            time: s.time,
            status: s.status as SlotInfo["status"],
            label: s.label,
          }))
        );
      }
    } catch {
      // Keep existing slots if fetch fails
    }
  };

  fetchDaySlotsRef.current = fetchDaySlots;
  setCalendarDateRef.current = setCalendarDate;

  // Fetch today's slots on mount
  useEffect(() => {
    fetchDaySlots(todayDate());
  }, []);

  // ---------- Poll server for tool events (from ElevenLabs webhooks) ----------
  useEffect(() => {
    let active = true;

    const poll = async () => {
      while (active) {
        try {
          const res = await fetch("/api/events");
          const { events } = await res.json();

          for (const data of events) {
            console.log("[poll] event:", data);

            if (data.type === "tool_start") {
              addToolEvent({
                tool: data.tool,
                status: "running",
                request: data.request,
              });
              if (data.date) {
                setCalendarDate(data.date);
                fetchDaySlots(data.date);
              }
              setCalendarState("checking");
            }

            if (data.type === "tool_done") {
              updateToolEvent(data.tool, {
                status: "done",
                response: data.response,
              });
              if (data.date) {
                fetchDaySlots(data.date);
              }
              if (data.tool === "create_calendar_booking" && data.response?.success) {
                setCalendarState("booked");
                setBooking({
                  appointment_id: data.response.appointment_id as string,
                  patient_name: (data.request?.patient_name as string) || "Patient",
                  confirmed_date: data.response.confirmed_date as string,
                  confirmed_time: data.response.confirmed_time as string,
                  reason_for_visit: (data.request?.reason_for_visit as string) || "",
                });
              } else if (data.tool === "check_calendar_availability") {
                setCalendarState(data.response?.available ? "available" : "unavailable");
              } else {
                setCalendarState("idle");
              }
            }

            if (data.type === "tool_error") {
              updateToolEvent(data.tool, { status: "error" });
              setCalendarState("idle");
            }
          }
        } catch {
          // network error, retry next cycle
        }
        // Wait 500ms before next poll
        await new Promise((r) => setTimeout(r, 500));
      }
    };

    poll();
    return () => { active = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Timer
  useEffect(() => {
    if (callStatus === "connected") {
      timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [callStatus]);

  const formatElapsed = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${String(sec).padStart(2, "0")}`;
  };

  // ---------- Start call ----------
  const startCall = () => {
    // Show disclaimer modal first; actual session starts on "Proceed"
    setShowDisclaimer(true);
  };

  const proceedAfterDisclaimer = async () => {
    setShowDisclaimer(false);
    setCallStatus("connecting");
    setTranscript([]);
    setToolEvents([]);
    setBooking(null);
    setCalendarState("idle");
    setElapsed(0);

    try {
      // Request microphone access
      await navigator.mediaDevices.getUserMedia({ audio: true });

      // Start ElevenLabs conversation directly with agent ID (websocket for reliability)
      await conversation.startSession({
        agentId: AGENT_ID,
        connectionType: "websocket",
        clientTools: clientTools.current,
      });
    } catch (err) {
      console.error("Failed to start call:", err);
      setCallStatus("idle");
      addTranscript({
        role: "system",
        text: `Failed to connect: ${err instanceof Error ? err.message : "Unknown error"}. Please allow microphone access and try again.`,
      });
    }
  };

  // ---------- End call ----------
  const endCall = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    // Capture conversationId via getId() before ending session (fallback if onConnect didn't provide it)
    try {
      const id = conversation.getId();
      console.log("[11labs] getId() before endSession:", id);
      if (id && !conversationIdRef.current) {
        conversationIdRef.current = id;
        setConversationId(id);
      }
    } catch {
      // getId() throws if no active session
    }
    await conversation.endSession();
  };

  // ---------- Reset ----------
  const reset = () => {
    setCallStatus("idle");
    setTranscript([]);
    setToolEvents([]);
    setBooking(null);
    setCalendarState("idle");
    setElapsed(0);
    setIsMuted(false);
    setShowDisclaimer(false);
    setConversationId(null);
    dateLockedRef.current = false;
    activeSlotRef.current = null;
    fetchDaySlots(todayDate());
    setCalendarDate(todayDate());
  };

  const toggleMute = () => {
    const newMuted = !isMuted;
    // Mute/unmute the agent's audio output (not the user's mic)
    try {
      conversation.setVolume({ volume: newMuted ? 0 : 1 });
    } catch {
      // fallback — some SDK versions
    }
    setIsMuted(newMuted);
  };

  // ---------- Send chat message ----------
  const sendChat = () => {
    const text = chatInput.trim();
    if (!text || callStatus !== "connected") return;
    addTranscript({ role: "user", text });
    conversation.sendUserMessage(text);
    setChatInput("");
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[var(--bg)]">
      {/* ===== HEADER ===== */}
      <header className="flex items-center justify-between px-5 py-2.5 border-b border-[var(--border)] bg-white shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[var(--primary)] flex items-center justify-center">
            <Stethoscope size={16} className="text-white" />
          </div>
          <div>
            <h1 className="font-heading text-[14px] font-[650] text-[var(--text)]">
              Bright Smile Dental
            </h1>
            <p className="text-[10.5px] text-[var(--text-muted)]">
              AI Receptionist — Live Demo
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {callStatus === "connecting" && (
            <StatusPill variant="warning">
              <Loader2 size={11} className="animate-spin-slow" />
              Connecting
            </StatusPill>
          )}
          {callStatus === "connected" && (
            <StatusPill variant="active">
              <Activity size={11} />
              {formatElapsed(elapsed)}
            </StatusPill>
          )}
          {callStatus === "ended" && (
            <button
              onClick={reset}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-white text-[12.5px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--card-muted)] transition-colors"
            >
              <RotateCcw size={12} />
              New Conversation
            </button>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/elevenlabs-logo.svg"
            alt="ElevenLabs"
            className="h-[32px] opacity-90"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        </div>
      </header>

      {/* ===== MAIN GRID ===== */}
      <main className="flex-1 grid grid-cols-2 gap-3.5 px-5 pt-3.5 pb-2.5 min-h-0 overflow-hidden">
        {/* Left column */}
        <div className="flex flex-col gap-3 min-h-0 overflow-hidden">
          {/* Call card */}
          <div className="bg-white rounded-[10px] border border-[var(--border)] shadow-[0_1px_2px_rgba(0,0,0,0.04)] p-4 shrink-0">
            <div className="flex items-center gap-4">
              {/* Avatar */}
              <div
                className={`w-12 h-12 rounded-full bg-[var(--primary-light)] flex items-center justify-center shrink-0 ${
                  callStatus === "connecting" ? "animate-glow" : ""
                }`}
              >
                <span className="font-heading text-[18px] font-bold text-[var(--primary-dark)]">
                  A
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <p className="font-heading text-[13px] font-semibold text-[var(--text)]">
                  Ava
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  AI Receptionist
                </p>
                <div className="mt-1.5">
                  <Waveform active={conversation.isSpeaking && callStatus === "connected"} />
                </div>
              </div>

              {/* Call buttons */}
              <div className="shrink-0">
                {callStatus === "idle" && (
                  <button
                    onClick={startCall}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg border-2 border-green-500 bg-white text-[var(--text-secondary)] text-[12.5px] font-semibold hover:bg-green-50 transition-colors"
                  >
                    <Phone size={14} className="text-green-500" />
                    Start Conversation
                  </button>
                )}
                {callStatus === "connecting" && (
                  <button
                    disabled
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--text-disabled)] text-white text-[12.5px] font-semibold cursor-not-allowed"
                  >
                    <Loader2 size={14} className="animate-spin-slow" />
                    Connecting...
                  </button>
                )}
                {callStatus === "connected" && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={toggleMute}
                      className={`flex items-center justify-center w-9 h-9 rounded-lg border transition-colors ${
                        isMuted
                          ? "bg-red-50 border-red-200 text-[var(--danger)] hover:bg-red-100"
                          : "bg-white border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--card-muted)]"
                      }`}
                      title={isMuted ? "Unmute Agent" : "Mute Agent"}
                    >
                      {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                    </button>
                    <button
                      onClick={endCall}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--danger)] text-white text-[12.5px] font-semibold hover:opacity-90 transition-opacity"
                    >
                      <PhoneOff size={14} />
                      End Conversation
                    </button>
                  </div>
                )}
                {callStatus === "ended" && (
                  <button
                    onClick={reset}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--border)] bg-white text-[var(--text-secondary)] text-[12.5px] font-semibold hover:bg-[var(--card-muted)] transition-colors"
                  >
                    <RotateCcw size={12} />
                    New Conversation
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Transcript */}
          <TranscriptPanel entries={transcript} />

          {/* Chat input */}
          {callStatus === "connected" && (
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendChat()}
                placeholder="Type a message to Ava..."
                className="flex-1 px-3 py-2 rounded-lg border border-[var(--border)] bg-white text-[12.5px] text-[var(--text-body)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary-border)] focus:ring-1 focus:ring-[var(--primary-60)]"
              />
              <button
                onClick={sendChat}
                disabled={!chatInput.trim()}
                className="px-3 py-2 rounded-lg bg-[var(--primary)] text-white text-[12.5px] font-semibold hover:bg-[var(--primary-dark)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send size={14} />
              </button>
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-3 min-h-0 overflow-y-auto transcript-scroll">
          {callStatus === "ended" ? (
            <CallSummary
              conversationId={conversationId}
              toolEvents={toolEvents}
              callDuration={elapsed}
            />
          ) : (
            <>
              <CalendarPanel date={calendarDate} slots={slots} state={calendarState} />
              <ToolFeed events={toolEvents} />
              <ConfirmationCard booking={booking} />
            </>
          )}
        </div>
      </main>

      {/* ===== FOOTER ===== */}
      <footer className="flex items-center justify-center gap-4 py-2 border-t border-[var(--border)] bg-white shrink-0">
        <span className="text-[11px] text-[var(--text-muted)]">
          Powered by <span className="font-heading font-semibold text-[var(--text-secondary)]">ElevenLabs</span>
        </span>
        <span className="text-[11px] text-[var(--text-muted)]">
          Want your own customised AI agent? <a href="https://wa.me/917219559972?text=Hi%20Harshal%2C%20I%27m%20interested%20in%20your%20AI%20receptionist%20demo" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#25D366] hover:underline">Contact Harshal</a>
        </span>
      </footer>

      {/* ===== DISCLAIMER MODAL ===== */}
      {showDisclaimer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm animate-fadeUp">
          <div className="bg-white rounded-2xl shadow-[0_8px_30px_rgba(0,0,0,0.12)] w-[420px] max-w-[90vw] overflow-hidden">
            {/* Modal header */}
            <div className="px-6 pt-6 pb-4">
              <h2 className="font-heading text-[17px] font-bold text-[var(--text)]">
                Before you start
              </h2>
            </div>

            {/* Disclaimer items */}
            <div className="px-6 pb-5 space-y-3.5">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-[var(--primary-light)] flex items-center justify-center shrink-0 mt-0.5">
                  <Mic size={15} className="text-[var(--primary-dark)]" />
                </div>
                <p className="text-[13px] text-[var(--text-body)] leading-relaxed">
                  Ensure microphone permissions are granted for this site
                </p>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center shrink-0 mt-0.5">
                  <AppWindow size={15} className="text-amber-600" />
                </div>
                <p className="text-[13px] text-[var(--text-body)] leading-relaxed">
                  Close other apps that may be using your microphone
                </p>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center shrink-0 mt-0.5">
                  <Wifi size={15} className="text-emerald-600" />
                </div>
                <p className="text-[13px] text-[var(--text-body)] leading-relaxed">
                  Web latency varies and depends on your internet connection
                </p>
              </div>
            </div>

            {/* Proceed button */}
            <div className="px-6 pb-6">
              <button
                onClick={proceedAfterDisclaimer}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--primary)] text-white text-[13.5px] font-semibold hover:bg-[var(--primary-dark)] transition-colors shadow-[0_2px_8px_rgba(14,165,233,0.25)]"
              >
                Proceed
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
