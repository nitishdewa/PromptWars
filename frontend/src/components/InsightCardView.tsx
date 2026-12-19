"use client";

import { useId, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { InsightCard, TurningPoint } from "@/types/review";

type SectionKey = "patterns" | "turningPoints" | "blindSpots";

function confidenceBadge(c: string) {
  if (c === "high") return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
  if (c === "medium") return "bg-amber-500/15 text-amber-300 border-amber-500/30";
  return "bg-rose-500/15 text-rose-300 border-rose-500/30";
}

export function InsightCardView({
  item,
  section,
  dateLabel,
  onReshape,
  reshapingId,
}: {
  item: InsightCard | TurningPoint;
  section: SectionKey;
  dateLabel?: string;
  onReshape: (section: SectionKey, insightId: string, feedback: string) => Promise<void>;
  reshapingId: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const textareaId = useId();
  const isSubmitting = reshapingId === item.id;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = feedback.trim();
    if (!trimmed) return;
    await onReshape(section, item.id, trimmed);
    setFeedback("");
    setOpen(false);
  };

  return (
    <article className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          {dateLabel && (
            <span className="inline-block text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
              {dateLabel}
            </span>
          )}
          <h4 className="text-sm font-semibold text-slate-100 leading-snug">{item.title}</h4>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {item.userReshapedNote && (
            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-indigo-500/40 bg-indigo-500/15 text-indigo-200">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              Reshaped
            </span>
          )}
          <span
            aria-label={`Confidence: ${item.confidence}`}
            className={`text-[10px] px-2 py-0.5 rounded-full border uppercase font-medium ${confidenceBadge(
              item.confidence
            )}`}
          >
            {item.confidence}
          </span>
        </div>
      </div>

      <p className="text-xs text-slate-300 leading-relaxed">{item.description}</p>

      {item.userReshapedNote && (
        <div className="text-[11px] text-indigo-200 bg-indigo-500/10 border border-indigo-500/25 rounded-md p-2">
          <span className="font-semibold">Your context applied: </span>
          {item.userReshapedNote}
        </div>
      )}

      {item.thinEvidenceNote && (
        <div className="text-[11px] text-rose-200 bg-rose-500/10 p-2 rounded-md border border-rose-500/25 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{item.thinEvidenceNote}</span>
        </div>
      )}

      {item.evidence && item.evidence.length > 0 && (
        <ul aria-label="Supporting evidence" className="space-y-1 pt-1">
          {item.evidence.map((ev, idx) => (
            <li
              key={`${ev.source}-${idx}`}
              className="text-[11px] text-slate-300 bg-slate-950 p-2 rounded-md border border-slate-800"
            >
              <span className="text-indigo-300 font-medium">
                {ev.source}
                {ev.date ? ` (${ev.date})` : ""}:
              </span>{" "}
              &ldquo;{ev.excerpt}&rdquo;
            </li>
          ))}
        </ul>
      )}

      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          className="text-[11px] text-indigo-300 hover:text-indigo-200 hover:underline pt-0.5 rounded"
        >
          Challenge or reshape this conclusion →
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-2 pt-2 border-t border-slate-800">
          <label htmlFor={textareaId} className="sr-only">
            Challenge or add context for {item.title}
          </label>
          <textarea
            id={textareaId}
            rows={2}
            maxLength={2000}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="Explain what the data missed, why you disagree, or how this conclusion should change..."
            className="w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-950 border border-slate-700 text-slate-100 placeholder:text-slate-400 focus:border-indigo-500"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setFeedback("");
              }}
              className="text-[11px] px-2.5 py-1 rounded-md text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!feedback.trim() || isSubmitting}
              className="inline-flex items-center gap-1.5 text-[11px] px-3 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-medium text-white"
            >
              <RefreshCw
                className={`w-3 h-3 ${isSubmitting ? "animate-spin motion-reduce:animate-none" : ""}`}
                aria-hidden="true"
              />
              {isSubmitting ? "Reshaping..." : "Reshape with AI"}
            </button>
          </div>
        </form>
      )}
    </article>
  );
}
