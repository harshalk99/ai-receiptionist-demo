"use client";

import { useEffect, useRef } from "react";
import { MessageSquare, Mic, User } from "lucide-react";
import type { TranscriptEntry } from "@/lib/types";

interface TranscriptPanelProps {
  entries: TranscriptEntry[];
}

export default function TranscriptPanel({ entries }: TranscriptPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [entries]);

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-white rounded-[10px] border border-[var(--border)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--text)] rounded-t-[10px] shrink-0">
        <MessageSquare size={13} className="text-white/70" />
        <span className="font-heading text-[11.5px] font-semibold uppercase tracking-wider text-white">
          Transcript
        </span>
      </div>

      {/* Scroll area */}
      <div className="flex-1 overflow-y-auto transcript-scroll px-4 py-3 space-y-2.5 min-h-0">
        {entries.length === 0 && (
          <p className="text-[12px] text-[var(--text-muted)] text-center py-6">
            Conversation will appear here...
          </p>
        )}
        {entries.map((entry) => (
          <div key={entry.id} className="animate-fadeUp">
            {entry.role === "system" ? (
              <div className="flex justify-center">
                <span className="text-[10.5px] px-3 py-1 rounded-full bg-[var(--system-bubble)] text-[var(--system-accent)] font-medium">
                  {entry.text}
                </span>
              </div>
            ) : (
              <div
                className={`flex gap-2 ${
                  entry.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {entry.role === "agent" && (
                  <div className="w-5 h-5 rounded-full bg-[var(--primary-light)] flex items-center justify-center shrink-0 mt-0.5">
                    <Mic size={9} className="text-[var(--primary-dark)]" />
                  </div>
                )}
                <div
                  className={`max-w-[80%] px-3 py-2 rounded-xl text-[12.5px] leading-relaxed ${
                    entry.role === "agent"
                      ? "bg-[var(--agent-bubble)] text-[var(--text-body)]"
                      : "bg-[var(--user-bubble)] text-[var(--text-body)]"
                  }`}
                >
                  {entry.text}
                </div>
                {entry.role === "user" && (
                  <div className="w-5 h-5 rounded-full bg-[var(--user-bubble)] flex items-center justify-center shrink-0 mt-0.5">
                    <User size={9} className="text-[var(--text-secondary)]" />
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        <div ref={scrollRef} />
      </div>
    </div>
  );
}
