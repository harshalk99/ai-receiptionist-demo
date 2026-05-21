"use client";

import { useEffect, useRef } from "react";
import { Calendar, CheckCircle2, X, Loader2, Search, Check } from "lucide-react";
import type { SlotInfo, CalendarState } from "@/lib/types";

interface CalendarPanelProps {
  date: string;
  slots: SlotInfo[];
  state: CalendarState;
}

function slotStyle(status: SlotInfo["status"]) {
  switch (status) {
    case "available":
      return "bg-white border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--primary-border)] hover:bg-[var(--primary-light)]/30";
    case "booked":
      return "bg-[var(--card-muted)] border-[var(--border)] text-[var(--text-muted)]";
    case "lunch":
      return "bg-[var(--card-muted)] border-[var(--border-subtle)] text-[var(--text-disabled)] italic";
    case "selected":
      return "bg-[var(--primary-light)] border-[var(--primary-border)] text-[var(--primary-dark)] ring-2 ring-[var(--primary-60)]/40 shadow-[0_0_8px_rgba(14,165,233,0.15)] animate-pop";
    case "checking":
      return "bg-amber-50 border-amber-300 text-amber-700 ring-2 ring-amber-300/40 shadow-[0_0_10px_rgba(245,158,11,0.2)] animate-pulse-slow";
    case "target":
      return "bg-emerald-50 border-emerald-300 text-emerald-700 ring-1 ring-emerald-300/40 shadow-[0_0_8px_rgba(16,185,129,0.15)] animate-pop";
    case "confirmed":
      return "bg-emerald-600 border-emerald-700 text-white ring-2 ring-emerald-400/50 shadow-[0_0_16px_rgba(16,185,129,0.35)] animate-pop";
    default:
      return "";
  }
}

function stateLabel(state: CalendarState) {
  switch (state) {
    case "checking":
      return { text: "Searching...", color: "text-amber-700 bg-amber-50" };
    case "booking":
      return { text: "Booking...", color: "text-[var(--primary-dark)] bg-[var(--primary-light)]" };
    case "available":
      return null;
    case "unavailable":
      return { text: "Unavailable", color: "text-[var(--danger)] bg-red-50" };
    case "booked":
      return { text: "Confirmed!", color: "text-emerald-700 bg-emerald-50" };
    default:
      return null;
  }
}

function formatDateDisplay(dateStr: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

// Statuses that should trigger auto-scroll
const HIGHLIGHT_STATUSES = new Set(["selected", "checking", "target", "confirmed"]);

export default function CalendarPanel({ date, slots, state }: CalendarPanelProps) {
  const isActive = state === "checking" || state === "booking";
  const badge = stateLabel(state);
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to the first highlighted/active slot
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Find the first highlighted slot index
    const idx = slots.findIndex((s) => HIGHLIGHT_STATUSES.has(s.status));
    if (idx < 0) return;

    // Each slot is in a 2-col grid, so the row index is Math.floor(idx / 2)
    // Each row is roughly 36px tall (py-2 + border + gap)
    const rowIndex = Math.floor(idx / 2);
    const targetScroll = Math.max(0, rowIndex * 36 - 40); // 40px offset to show some context above

    container.scrollTo({ top: targetScroll, behavior: "smooth" });
  }, [slots]);

  return (
    <div
      className={`bg-white rounded-[10px] border shadow-[0_1px_2px_rgba(0,0,0,0.04)] shrink-0 transition-all duration-300 ${
        isActive
          ? "border-[var(--primary-border)] ring-2 ring-[var(--primary-60)]/20 animate-calendar-active"
          : state === "booked"
          ? "border-emerald-400 ring-2 ring-emerald-300/30"
          : "border-[var(--border)]"
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--text)] rounded-t-[10px]">
        <div className="flex items-center gap-2">
          <Calendar
            size={13}
            className="text-white/70"
          />
          <span className="font-heading text-[11.5px] font-semibold uppercase tracking-wider text-white">
            Calendar
          </span>
          {badge && (
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold ${badge.color} animate-fadeUp`}
            >
              {isActive && <Loader2 size={8} className="animate-spin-slow" />}
              {state === "available" && <CheckCircle2 size={8} />}
              {state === "booked" && <CheckCircle2 size={8} />}
              {badge.text}
            </span>
          )}
        </div>
        {date && (
          <span className="text-[10.5px] text-white/50">
            {formatDateDisplay(date)}
          </span>
        )}
      </div>

      {/* Activity bar */}
      {isActive && (
        <div className="h-[2px] bg-[var(--border-subtle)] overflow-hidden">
          <div className="h-full bg-[var(--primary)] animate-progress-bar" />
        </div>
      )}

      {/* Slots grid */}
      <div
        ref={containerRef}
        className="px-4 py-3 grid grid-cols-2 gap-1.5 max-h-[260px] overflow-y-auto transcript-scroll"
      >
        {slots.length === 0 && (
          <p className="col-span-2 text-[12px] text-[var(--text-muted)] text-center py-4">
            Calendar slots will appear when a date is mentioned...
          </p>
        )}
        {slots.map((slot) => (
          <div
            key={slot.time}
            className={`flex items-center justify-between px-2.5 py-2 rounded-lg border text-[11px] font-medium transition-all duration-300 ${slotStyle(slot.status)}`}
          >
            <span className={slot.status === "confirmed" ? "font-semibold" : ""}>
              {slot.time}
            </span>
            <span className="flex items-center gap-1">
              {slot.status === "booked" && (
                <>
                  <X size={11} />
                  {slot.label && <span className="text-[10px]">{slot.label}</span>}
                </>
              )}
              {slot.status === "lunch" && <span className="text-[10px]">Lunch</span>}
              {slot.status === "selected" && <Search size={10} className="animate-pulse-slow" />}
              {slot.status === "checking" && <Loader2 size={11} className="animate-spin-slow" />}
              {slot.status === "target" && <CheckCircle2 size={11} />}
              {slot.status === "confirmed" && (
                <span className="flex items-center gap-1">
                  <span className="flex items-center justify-center w-4 h-4 rounded-full bg-white/30">
                    <Check size={10} strokeWidth={3} />
                  </span>
                  {slot.label ? (
                    <span className="text-[10px] font-semibold">{slot.label}</span>
                  ) : (
                    <span className="text-[10px] font-semibold">Booked</span>
                  )}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
