"use client";

import { useState, useEffect, useCallback } from "react";
import {
  CheckCircle2,
  Clock,
  MessageSquare,
  Wrench,
  XCircle,
  AlertCircle,
  RotateCcw,
  Sparkles,
  FileText,
  Shield,
  User,
  ClipboardList,
} from "lucide-react";
import type { ToolEvent, CallSummaryData } from "@/lib/types";

interface CallSummaryProps {
  conversationId: string | null;
  toolEvents: ToolEvent[];
  callDuration: number;
}

function formatDuration(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}

function SkeletonBlock({ className = "" }: { className?: string }) {
  return (
    <div
      className={`rounded-md bg-gradient-to-r from-[var(--border-subtle)] via-[var(--card-muted)] to-[var(--border-subtle)] bg-[length:200%_100%] animate-shimmer ${className}`}
    />
  );
}

function LoadingState() {
  return (
    <div className="space-y-4 p-5">
      {/* Header skeleton */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-[var(--border-subtle)] animate-pulse-slow" />
        <div className="space-y-2 flex-1">
          <SkeletonBlock className="h-4 w-36" />
          <SkeletonBlock className="h-3 w-24" />
        </div>
      </div>

      {/* Stats skeleton */}
      <div className="grid grid-cols-3 gap-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-lg border border-[var(--border-subtle)] p-3 space-y-2"
          >
            <SkeletonBlock className="h-3 w-12" />
            <SkeletonBlock className="h-5 w-16" />
          </div>
        ))}
      </div>

      {/* Summary skeleton */}
      <div className="space-y-2">
        <SkeletonBlock className="h-3 w-20" />
        <SkeletonBlock className="h-4 w-full" />
        <SkeletonBlock className="h-4 w-5/6" />
        <SkeletonBlock className="h-4 w-4/6" />
      </div>

      {/* Data collection skeleton */}
      <div className="space-y-2">
        <SkeletonBlock className="h-3 w-32" />
        <SkeletonBlock className="h-7 w-full" />
        <SkeletonBlock className="h-7 w-full" />
        <SkeletonBlock className="h-7 w-3/4" />
      </div>

      {/* Tool calls skeleton */}
      <div className="space-y-2">
        <SkeletonBlock className="h-3 w-24" />
        <SkeletonBlock className="h-8 w-full" />
        <SkeletonBlock className="h-8 w-full" />
      </div>

      {/* Loading label */}
      <div className="flex items-center justify-center gap-2 pt-2">
        <Sparkles
          size={12}
          className="text-[var(--primary)] animate-pulse-slow"
        />
        <span className="text-[11px] text-[var(--text-muted)] animate-pulse-slow">
          Loading insights...
        </span>
      </div>
    </div>
  );
}

function toolDisplayName(name: string): string {
  return name
    .replace(/^calcom_/, "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function criteriaDisplayName(id: string): string {
  return id
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function dataKeyDisplayName(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function evalBadge(result: string) {
  if (result === "success")
    return {
      className: "bg-[var(--success-bg)] text-[var(--success-text)]",
      icon: <CheckCircle2 size={8} />,
      label: "Pass",
    };
  if (result === "failure")
    return {
      className: "bg-red-50 text-[var(--danger)]",
      icon: <XCircle size={8} />,
      label: "Fail",
    };
  return {
    className: "bg-[var(--card-muted)] text-[var(--text-muted)]",
    icon: null,
    label: "N/A",
  };
}

export default function CallSummary({
  conversationId,
  toolEvents,
  callDuration,
}: CallSummaryProps) {
  const [data, setData] = useState<CallSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSummary = useCallback(async (): Promise<boolean> => {
    try {
      const param = conversationId ? `conversation_id=${conversationId}` : "";
      const res = await fetch(`/api/call-summary?${param}`);
      if (!res.ok) {
        throw new Error(`API returned ${res.status}`);
      }
      const json = await res.json();
      setData(json);
      // Check if analysis is ready (transcript_summary populated means ElevenLabs finished processing)
      return !!json.transcript_summary;
    } catch (err) {
      console.error("[CallSummary] fetch error:", err);
      setError(err instanceof Error ? err.message : "Failed to load summary");
      return true; // stop retrying on hard errors
    }
  }, [conversationId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    // Poll with increasing delays: 4s, 7s, 11s, 16s — giving ElevenLabs time to process
    const delays = [4000, 7000, 11000, 16000];

    const poll = async () => {
      for (const delay of delays) {
        if (cancelled) return;
        await new Promise((r) => setTimeout(r, delay));
        if (cancelled) return;
        console.log(`[CallSummary] Fetching after ${delay}ms...`);
        const ready = await fetchSummary();
        if (ready || cancelled) break;
        console.log("[CallSummary] Analysis not ready yet, retrying...");
      }
      if (!cancelled) setLoading(false);
    };

    poll();
    return () => { cancelled = true; };
  }, [fetchSummary]);

  const callSuccess = data?.call_successful;
  const duration = data?.call_duration_secs ?? callDuration;
  const messageCount = data?.message_count ?? 0;
  const uniqueTools = [
    ...new Set([
      ...(data?.tool_names || []),
      ...toolEvents.map((e) => e.tool),
    ]),
  ].filter((t) => t !== "end_call"); // filter out system tools
  const summary = data?.transcript_summary || null;
  const title = data?.call_summary_title || null;
  const dataCollection = data?.data_collection || {};
  const evaluations = data?.evaluations || [];
  const hasDataCollection = Object.keys(dataCollection).length > 0;
  const hasEvaluations = evaluations.length > 0;

  return (
    <div className="bg-white rounded-[10px] border border-[var(--border)] shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex flex-col min-h-0 flex-1 animate-fadeUp">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)] bg-gradient-to-r from-white to-[var(--card-muted)] shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-[var(--success-bg)] flex items-center justify-center">
            <FileText size={12} className="text-[var(--success-text)]" />
          </div>
          <div>
            <span className="font-heading text-[12.5px] font-semibold text-[var(--text)]">
              Conversation Summary
            </span>
            {title && (
              <p className="text-[10px] text-[var(--text-muted)]">{title}</p>
            )}
          </div>
        </div>
        {!loading && !error && (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold ${
              callSuccess === "success"
                ? "bg-[var(--success-bg)] text-[var(--success-text)]"
                : callSuccess === "failure"
                ? "bg-red-50 text-[var(--danger)]"
                : "bg-[var(--card-muted)] text-[var(--text-muted)]"
            }`}
          >
            {callSuccess === "success" && <CheckCircle2 size={9} />}
            {callSuccess === "failure" && <XCircle size={9} />}
            {callSuccess === "success"
              ? "Successful"
              : callSuccess === "failure"
              ? "Unsuccessful"
              : "Completed"}
          </span>
        )}
      </div>

      {/* Loading state */}
      {loading && <LoadingState />}

      {/* Error state */}
      {!loading && error && (
        <div className="px-4 py-8 text-center space-y-3">
          <AlertCircle size={24} className="mx-auto text-[var(--text-muted)]" />
          <p className="text-[12px] text-[var(--text-muted)]">{error}</p>
          <button
            onClick={fetchSummary}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-white text-[11.5px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--card-muted)] transition-colors"
          >
            <RotateCcw size={11} />
            Retry
          </button>
        </div>
      )}

      {/* Summary content */}
      {!loading && !error && (
        <div className="px-4 py-3 space-y-3.5 flex-1 overflow-y-auto transcript-scroll">
          {/* Stats row */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--card-muted)] px-3 py-2 text-center">
              <div className="flex items-center justify-center gap-1 mb-0.5">
                <Clock size={10} className="text-[var(--text-muted)]" />
                <span className="text-[9px] font-medium text-[var(--text-muted)] uppercase tracking-wider">
                  Duration
                </span>
              </div>
              <span className="font-heading text-[14px] font-semibold text-[var(--text)]">
                {formatDuration(duration)}
              </span>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--card-muted)] px-3 py-2 text-center">
              <div className="flex items-center justify-center gap-1 mb-0.5">
                <MessageSquare size={10} className="text-[var(--text-muted)]" />
                <span className="text-[9px] font-medium text-[var(--text-muted)] uppercase tracking-wider">
                  Messages
                </span>
              </div>
              <span className="font-heading text-[14px] font-semibold text-[var(--text)]">
                {messageCount}
              </span>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--card-muted)] px-3 py-2 text-center">
              <div className="flex items-center justify-center gap-1 mb-0.5">
                <Wrench size={10} className="text-[var(--text-muted)]" />
                <span className="text-[9px] font-medium text-[var(--text-muted)] uppercase tracking-wider">
                  Tools
                </span>
              </div>
              <span className="font-heading text-[14px] font-semibold text-[var(--text)]">
                {uniqueTools.length}
              </span>
            </div>
          </div>

          {/* AI Summary */}
          {summary && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Sparkles size={10} className="text-[var(--primary)]" />
                <span className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  AI Summary
                </span>
              </div>
              <p className="text-[12px] leading-[1.6] text-[var(--text-body)] bg-[var(--agent-bubble)] rounded-lg px-3 py-2.5 border border-[var(--primary-border)]/30">
                {summary}
              </p>
            </div>
          )}

          {/* Collected Information */}
          {hasDataCollection && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <User size={10} className="text-[var(--text-muted)]" />
                <span className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Collected Information
                </span>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] overflow-hidden">
                {Object.entries(dataCollection).map(([key, val], i) => (
                  <div
                    key={key}
                    className={`flex items-start gap-2 text-[11.5px] px-3 py-2 ${
                      i > 0 ? "border-t border-[var(--border-subtle)]" : ""
                    } ${i % 2 === 0 ? "bg-white" : "bg-[var(--card-muted)]"}`}
                  >
                    <span className="font-medium text-[var(--text-muted)] shrink-0 min-w-[100px]">
                      {dataKeyDisplayName(key)}
                    </span>
                    <span className="text-[var(--text-body)] font-medium">
                      {String(val ?? "—")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Evaluation Criteria */}
          {hasEvaluations && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Shield size={10} className="text-[var(--text-muted)]" />
                <span className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Quality Evaluation
                </span>
              </div>
              <div className="space-y-1">
                {evaluations.map((ev) => {
                  const badge = evalBadge(ev.result);
                  return (
                    <div
                      key={ev.id}
                      className="rounded-md border border-[var(--border-subtle)] bg-white px-3 py-2"
                    >
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-[11px] font-medium text-[var(--text-body)]">
                          {criteriaDisplayName(ev.id)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold ${badge.className}`}
                        >
                          {badge.icon}
                          {badge.label}
                        </span>
                      </div>
                      {ev.rationale && (
                        <p className="text-[10px] leading-[1.5] text-[var(--text-muted)]">
                          {ev.rationale}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tool Activity */}
          {(toolEvents.length > 0 || uniqueTools.length > 0) && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <ClipboardList size={10} className="text-[var(--text-muted)]" />
                <span className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Tool Activity
                </span>
              </div>
              <div className="space-y-1">
                {toolEvents.length > 0
                  ? toolEvents.map((evt) => (
                      <div
                        key={evt.id}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] bg-white"
                      >
                        <span className="text-[11px] font-medium text-[var(--text-body)]">
                          {toolDisplayName(evt.tool)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold ${
                            evt.status === "done"
                              ? "bg-[var(--success-bg)] text-[var(--success-text)]"
                              : evt.status === "error"
                              ? "bg-red-50 text-[var(--danger)]"
                              : "bg-[var(--warning-bg)] text-[var(--warning-text)]"
                          }`}
                        >
                          {evt.status === "done" && <CheckCircle2 size={8} />}
                          {evt.status === "error" && <XCircle size={8} />}
                          {evt.status === "done"
                            ? "Done"
                            : evt.status === "error"
                            ? "Error"
                            : "Running"}
                        </span>
                      </div>
                    ))
                  : uniqueTools.map((name) => (
                      <div
                        key={name}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] bg-white"
                      >
                        <span className="text-[11px] font-medium text-[var(--text-body)]">
                          {toolDisplayName(name)}
                        </span>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-[var(--success-bg)] text-[var(--success-text)]">
                          <CheckCircle2 size={8} />
                          Done
                        </span>
                      </div>
                    ))}
              </div>
            </div>
          )}

          {/* Termination reason */}
          {data?.termination_reason && (
            <div className="pt-1.5 border-t border-[var(--border-subtle)]">
              <span className="text-[10px] text-[var(--text-muted)]">
                Ended: {data.termination_reason}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
