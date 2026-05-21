"use client";

interface StatusPillProps {
  variant: "active" | "warning" | "success" | "neutral";
  children: React.ReactNode;
}

const variantStyles: Record<StatusPillProps["variant"], string> = {
  active:
    "bg-[var(--primary-light)] text-[var(--primary-dark)] border border-[var(--primary-border)]",
  warning:
    "bg-[var(--warning-bg)] text-[var(--warning-text)] border border-[var(--warning-border)]",
  success:
    "bg-[var(--success-bg)] text-[var(--success-text)] border border-[var(--success-border)]",
  neutral:
    "bg-[var(--card-muted)] text-[var(--text-secondary)] border border-[var(--border)]",
};

export default function StatusPill({ variant, children }: StatusPillProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-2xl px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-wide ${variantStyles[variant]}`}
    >
      {children}
    </span>
  );
}
