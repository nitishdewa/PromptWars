"use client";

import { Calendar, CheckCircle2, Copy, Download, RefreshCw } from "lucide-react";
import { YearAheadPlan } from "@/types/review";
import { downloadMarkdown, planToMarkdown } from "@/lib/parsers";

interface PlanTabProps {
  plan: YearAheadPlan | null;
  planIsStale: boolean;
  loadingPlan: boolean;
  copiedKey: string | null;
  onGeneratePlan: () => void;
  onCopy: (key: string, value: string) => void;
}

export function PlanTab({
  plan,
  planIsStale,
  loadingPlan,
  copiedKey,
  onGeneratePlan,
  onCopy,
}: PlanTabProps) {
  return (
    <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Realistic Plan for the Year Ahead</h3>
          <p className="text-xs text-slate-300">
            Grounded in your evidence and any reshaped conclusions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {plan && (
            <>
              <button
                type="button"
                onClick={() => onCopy("plan", planToMarkdown(plan))}
                className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 flex items-center gap-1.5"
              >
                {copiedKey === "plan" ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {copiedKey === "plan" ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={() => downloadMarkdown("year-ahead-plan.md", planToMarkdown(plan))}
                aria-label="Download year-ahead plan as Markdown"
                className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" /> .md
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onGeneratePlan}
            disabled={loadingPlan}
            className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-medium text-white flex items-center gap-1.5"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingPlan ? "animate-spin motion-reduce:animate-none" : ""}`}
              aria-hidden="true"
            />
            {plan ? "Regenerate Plan" : "Generate Plan"}
          </button>
        </div>
      </div>

      {planIsStale && plan && (
        <div
          role="status"
          className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200"
        >
          Your analysis was reshaped or artifacts changed. Regenerate the plan to reflect the latest
          conclusions.
        </div>
      )}

      {loadingPlan && (
        <p role="status" className="text-xs text-slate-300 py-8 text-center">
          Converting your reflection into a grounded plan with Gemini...
        </p>
      )}

      {!loadingPlan && !plan && (
        <div className="p-8 rounded-lg bg-slate-950/60 border border-slate-800 text-center space-y-2">
          <Calendar className="w-7 h-7 text-indigo-400 mx-auto" aria-hidden="true" />
          <p className="text-xs text-slate-300">
            Click <strong className="text-indigo-300">Generate Plan</strong> to turn your analysis
            into a realistic quarterly plan.
          </p>
        </div>
      )}

      {!loadingPlan && plan && (
        <>
          <div className="p-3.5 rounded-lg bg-indigo-500/10 border border-indigo-500/25 space-y-1">
            <div className="text-sm font-semibold text-indigo-200">Theme: {plan.theme}</div>
            {plan.realisticConstraint && (
              <p className="text-xs text-slate-200">
                <span className="font-medium text-indigo-300">Real-world constraint:</span>{" "}
                {plan.realisticConstraint}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(plan.quarters ?? []).map((q) => (
              <div
                key={q.quarter}
                className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5"
              >
                <div className="text-xs font-bold text-emerald-300">
                  {q.quarter}: {q.focus}
                </div>
                <ul className="text-xs text-slate-200 list-disc list-inside space-y-0.5">
                  {(q.actions ?? []).map((act, i) => (
                    <li key={i}>{act}</li>
                  ))}
                </ul>
                <p className="text-[11px] text-slate-400 pt-1">Grounded in: {q.groundedIn}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20">
              <h4 className="font-semibold text-rose-300 mb-1">Stop Doing</h4>
              <ul className="list-disc list-inside text-slate-200 space-y-0.5">
                {(plan.stopDoing ?? []).map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <h4 className="font-semibold text-amber-300 mb-1">Early-Warning Signals</h4>
              <ul className="list-disc list-inside text-slate-200 space-y-0.5">
                {(plan.earlyWarningSignals ?? []).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
