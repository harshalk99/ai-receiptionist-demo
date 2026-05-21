"use client";

import { useEffect, useRef } from "react";
import { Zap, ArrowRight, Loader2, CheckCircle2 } from "lucide-react";
import StatusPill from "./status-pill";
import type { ToolEvent } from "@/lib/types";

interface ToolFeedProps {
  events: ToolEvent[];
}

export default function ToolFeed({ events }: ToolFeedProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [events]);

  return (
    <div className="bg-white rounded-[10px] border border-[var(--border)] shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex-1 min-h-0 flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--text)] rounded-t-[10px] shrink-0">
        <Zap size={13} className="text-white/70" />
        <span className="font-heading text-[11.5px] font-semibold uppercase tracking-wider text-white">
          Tool Activity
        </span>
      </div>

      {/* Events */}
      <div ref={containerRef} className="px-4 py-3 space-y-2.5 flex-1 overflow-y-auto transcript-scroll">
        {events.length === 0 && (
          <p className="text-[12px] text-[var(--text-muted)] text-center py-3">
            Tool calls will appear here...
          </p>
        )}
        {events.map((evt) => (
          <div
            key={evt.id}
            className={`animate-fadeUp rounded-lg p-2.5 ${
              evt.status === "done"
                ? "bg-[var(--success-bg)] border border-[var(--success-border)]"
                : evt.status === "error"
                ? "bg-red-50 border border-red-200"
                : "bg-[var(--card-muted)] border border-[var(--border)]"
            }`}
          >
            {/* Tool name + status */}
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-mono text-[10.5px] font-medium text-[var(--text-body)]">
                {evt.tool}
              </span>
              {evt.status === "running" ? (
                <StatusPill variant="warning">
                  <Loader2 size={9} className="animate-spin-slow" />
                  Running
                </StatusPill>
              ) : evt.status === "done" ? (
                <StatusPill variant="success">
                  <CheckCircle2 size={9} />
                  Done
                </StatusPill>
              ) : (
                <StatusPill variant="neutral">Error</StatusPill>
              )}
            </div>

            {/* Request payload */}
            {evt.request && (
              <div className="mb-1">
                <span className="text-[9.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Request
                </span>
                <pre className="font-mono text-[10.5px] text-[var(--text-secondary)] mt-0.5 whitespace-pre-wrap break-all leading-snug">
                  {JSON.stringify(evt.request, null, 2)}
                </pre>
              </div>
            )}

            {/* Response payload */}
            {evt.response && (
              <div>
                <div className="flex items-center gap-1 mb-0.5">
                  <ArrowRight size={10} className="text-[var(--text-muted)]" />
                  <span className="text-[9.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Response
                  </span>
                </div>
                <pre className="font-mono text-[10.5px] text-[var(--text-secondary)] whitespace-pre-wrap break-all leading-snug">
                  {JSON.stringify(evt.response, null, 2)}
                </pre>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
