"use client";

import { AlertTriangle } from "lucide-react";
import { AnalysisResult, MonthCoverageSummary } from "@/types/review";
import { MonthlyPulseChart } from "@/components/MonthlyPulseChart";
import { EvidenceCoverageChart } from "@/components/EvidenceCoverageChart";
import { InsightCardView } from "@/components/InsightCardView";

interface AnalysisTabProps {
  analysis: AnalysisResult;
  coverage: MonthCoverageSummary;
  analysisIsStale: boolean;
  loadingAnalysis: boolean;
  reshapingId: string | null;
  onRunAnalysis: () => void;
  onReshapeInsight: (
    section: "patterns" | "turningPoints" | "blindSpots",
    insightId: string,
    feedback: string
  ) => Promise<void>;
}

export function AnalysisTab({
  analysis,
  coverage,
  analysisIsStale,
  loadingAnalysis,
  reshapingId,
  onRunAnalysis,
  onReshapeInsight,
}: AnalysisTabProps) {
  const missingMonths = analysis.dataCoverage?.missingMonths ?? coverage.missingMonths;

  return (
    <div className="space-y-5">
      {analysisIsStale && (
        <div
          role="status"
          className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200"
        >
          <span>
            Your artifacts changed after this analysis was created. Re-analyze to incorporate the
            latest data.
          </span>
          <button
            type="button"
            onClick={onRunAnalysis}
            disabled={loadingAnalysis}
            className="px-3 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 font-medium text-amber-100"
          >
            Re-analyze
          </button>
        </div>
      )}

      <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-3">
        <p className="text-sm text-slate-100 leading-relaxed">{analysis.summary}</p>

        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 space-y-2">
          <div className="flex items-start gap-2 text-xs text-amber-100">
            <AlertTriangle
              className="w-4 h-4 text-amber-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <span className="font-semibold">Honest Data Coverage & Thin Evidence: </span>
              {analysis.dataCoverage?.admission}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 pl-6 text-[11px]">
            {(analysis.dataCoverage?.strongMonths ?? []).length > 0 && (
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Strong: {analysis.dataCoverage.strongMonths.join(", ")}
              </span>
            )}
            {(analysis.dataCoverage?.thinMonths ?? []).length > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Thin: {analysis.dataCoverage.thinMonths.join(", ")}
              </span>
            )}
            {missingMonths.length > 0 && (
              <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30">
                Missing: {missingMonths.join(", ")}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4">
        <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Monthly Energy, Drain & Output</h3>
            <span className="text-[11px] text-slate-300">
              Faded bars indicate thin or missing evidence
            </span>
          </div>
          <MonthlyPulseChart data={analysis.monthlyPulse ?? []} />
        </div>

        <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Artifact Evidence Coverage by Month</h3>
            <span className="text-[11px] text-slate-300">
              Green: 2+ artifacts · Amber: 1 artifact · Gray: 0 artifacts
            </span>
          </div>
          <EvidenceCoverageChart coverage={coverage} />
        </div>
      </div>

      {/* Patterns */}
      <section aria-labelledby="patterns-heading" className="space-y-3">
        <h3
          id="patterns-heading"
          className="text-xs font-semibold uppercase tracking-wider text-emerald-300"
        >
          Patterns ({analysis.patterns?.length ?? 0})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(analysis.patterns ?? []).map((item) => (
            <InsightCardView
              key={item.id}
              item={item}
              section="patterns"
              onReshape={onReshapeInsight}
              reshapingId={reshapingId}
            />
          ))}
        </div>
      </section>

      {/* Turning Points */}
      <section aria-labelledby="turning-points-heading" className="space-y-3">
        <h3
          id="turning-points-heading"
          className="text-xs font-semibold uppercase tracking-wider text-indigo-300"
        >
          Turning Points ({analysis.turningPoints?.length ?? 0})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(analysis.turningPoints ?? []).map((item) => (
            <InsightCardView
              key={item.id}
              item={item}
              section="turningPoints"
              dateLabel={item.date}
              onReshape={onReshapeInsight}
              reshapingId={reshapingId}
            />
          ))}
        </div>
      </section>

      {/* Blind Spots */}
      <section aria-labelledby="blind-spots-heading" className="space-y-3">
        <h3
          id="blind-spots-heading"
          className="text-xs font-semibold uppercase tracking-wider text-rose-300"
        >
          Blind Spots ({analysis.blindSpots?.length ?? 0})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(analysis.blindSpots ?? []).map((item) => (
            <InsightCardView
              key={item.id}
              item={item}
              section="blindSpots"
              onReshape={onReshapeInsight}
              reshapingId={reshapingId}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
