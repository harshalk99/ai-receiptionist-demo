"use client";

import { CalendarCheck } from "lucide-react";
import type { BookingConfirmation } from "@/lib/types";

interface ConfirmationCardProps {
  booking: BookingConfirmation | null;
}

export default function ConfirmationCard({ booking }: ConfirmationCardProps) {
  if (!booking) return null;

  return (
    <div className="animate-pop bg-white rounded-xl border border-[var(--primary-border)] shadow-[0_4px_12px_rgba(0,0,0,0.05),0_0_20px_hsla(199,89%,48%,0.06)] p-4">
      {/* Header */}
      <div className="flex items-center gap-2.5 mb-3">
        <div className="w-9 h-9 rounded-full bg-[var(--primary-light)] flex items-center justify-center">
          <CalendarCheck size={18} className="text-[var(--primary-dark)]" />
        </div>
        <div>
          <p className="font-heading text-[13px] font-semibold text-[var(--text)]">
            Booking Confirmed
          </p>
          <p className="text-[10.5px] text-[var(--text-muted)]">
            Appointment ID: {booking.appointment_id}
          </p>
        </div>
      </div>

      {/* Details */}
      <div className="space-y-1.5 text-[12px]">
        <div className="flex justify-between">
          <span className="text-[var(--text-muted)]">Patient</span>
          <span className="font-medium text-[var(--text-body)]">
            {booking.patient_name}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--text-muted)]">Date</span>
          <span className="font-medium text-[var(--text-body)]">
            {booking.confirmed_date}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--text-muted)]">Time</span>
          <span className="font-medium text-[var(--text-body)]">
            {booking.confirmed_time}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--text-muted)]">Reason</span>
          <span className="font-medium text-[var(--text-body)]">
            {booking.reason_for_visit}
          </span>
        </div>
      </div>
    </div>
  );
}
