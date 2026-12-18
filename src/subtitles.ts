// Subtitle generation (SRT / VTT) from WordBoundary / SentenceBoundary metadata.

import { TICKS_PER_SECOND } from "./constants";

export interface Boundary {
  type: "WordBoundary" | "SentenceBoundary";
  /** Offset in 100-nanosecond ticks (already CBR-compensated). */
  offset: number;
  /** Duration in 100-nanosecond ticks. */
  duration: number;
  text: string;
}

/** Converts 100ns ticks to milliseconds. */
function ticksToMs(ticks: number): number {
  return ticks / (TICKS_PER_SECOND / 1000);
}

function formatSrtTime(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  const h = Math.floor(total / 3_600_000);
  const m = Math.floor((total % 3_600_000) / 60_000);
  const s = Math.floor((total % 60_000) / 1000);
  const msPart = total % 1000;
  return (
    `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:` +
    `${String(s).padStart(2, "0")},${String(msPart).padStart(3, "0")}`
  );
}

function formatVttTime(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  const h = Math.floor(total / 3_600_000);
  const m = Math.floor((total % 3_600_000) / 60_000);
  const s = Math.floor((total % 60_000) / 1000);
  const msPart = total % 1000;
  return (
    `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:` +
    `${String(s).padStart(2, "0")}.${String(msPart).padStart(3, "0")}`
  );
}

/** Builds an SRT document from boundary metadata. */
export function toSrt(boundaries: Boundary[]): string {
  let out = "";
  let idx = 1;
  for (const b of boundaries) {
    const start = ticksToMs(b.offset);
    const end = ticksToMs(b.offset + b.duration);
    out +=
      `${idx}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n` +
      `${b.text}\n\n`;
    idx++;
  }
  return out;
}

/** Builds a VTT document from boundary metadata. */
export function toVtt(boundaries: Boundary[]): string {
  let out = "WEBVTT\n\n";
  for (const b of boundaries) {
    const start = ticksToMs(b.offset);
    const end = ticksToMs(b.offset + b.duration);
    out += `${formatVttTime(start)} --> ${formatVttTime(end)}\n${b.text}\n\n`;
  }
  return out;
}
