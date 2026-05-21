"use client";

interface WaveformProps {
  active: boolean;
}

export default function Waveform({ active }: WaveformProps) {
  return (
    <div className="flex items-center gap-[3px] h-6">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="w-[3px] rounded-full"
          style={{
            backgroundColor: active
              ? "var(--primary)"
              : "var(--text-disabled)",
            height: active ? undefined : "3px",
            animation: active
              ? `wf 0.4s ease-in-out ${i * 0.08}s infinite alternate`
              : "none",
          }}
        />
      ))}
    </div>
  );
}
