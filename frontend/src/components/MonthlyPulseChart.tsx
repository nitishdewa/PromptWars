"use client";

import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { MonthlyPulsePoint } from "@/types/review";

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name: string;
    value: number;
    color: string;
    payload: MonthlyPulsePoint;
  }>;
  label?: string;
}

function PulseTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  const level = point.evidenceLevel ?? "medium";

  return (
    <div className="max-w-xs rounded-lg border border-slate-700 bg-slate-950/95 p-3 text-xs text-slate-100 shadow-lg">
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <span className="font-semibold text-white">{label}</span>
        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] uppercase ${
            level === "strong"
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
              : level === "medium"
                ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-300"
                : "border-rose-500/40 bg-rose-500/15 text-rose-300"
          }`}
        >
          {level === "missing" ? "no data" : `${level} evidence`}
        </span>
      </div>
      <div className="space-y-0.5">
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4">
            <span style={{ color: entry.color }}>{entry.name}</span>
            <span className="font-medium tabular-nums">
              {level === "missing" ? "—" : entry.value}
            </span>
          </div>
        ))}
      </div>
      {point.note && (
        <p className="mt-2 border-t border-slate-800 pt-1.5 text-[11px] text-slate-300">
          {point.note}
        </p>
      )}
    </div>
  );
}

export function MonthlyPulseChart({ data }: { data: MonthlyPulsePoint[] }) {
  const isMuted = (p: MonthlyPulsePoint) =>
    p.evidenceLevel === "thin" || p.evidenceLevel === "missing";

  const chartLabel = `Monthly energy, drain, and output chart across ${data.length} months. Faded bars indicate thin or missing evidence.`;

  return (
    <figure className="space-y-1">
      <div className="h-72 w-full" role="img" aria-label={chartLabel}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey="month" stroke="#94a3b8" fontSize={12} />
            <YAxis stroke="#94a3b8" fontSize={12} domain={[0, 100]} />
            <Tooltip content={<PulseTooltip />} />
            <Legend />
            <Bar dataKey="energy" name="Energy" fill="#34d399" radius={[4, 4, 0, 0]}>
              {data.map((entry) => (
                <Cell
                  key={`energy-${entry.month}`}
                  fill="#34d399"
                  fillOpacity={isMuted(entry) ? 0.3 : 0.95}
                />
              ))}
            </Bar>
            <Bar dataKey="drain" name="Drain" fill="#f43f5e" radius={[4, 4, 0, 0]}>
              {data.map((entry) => (
                <Cell
                  key={`drain-${entry.month}`}
                  fill="#f43f5e"
                  fillOpacity={isMuted(entry) ? 0.3 : 0.95}
                />
              ))}
            </Bar>
            <Bar dataKey="output" name="Output" fill="#60a5fa" radius={[4, 4, 0, 0]}>
              {data.map((entry) => (
                <Cell
                  key={`output-${entry.month}`}
                  fill="#60a5fa"
                  fillOpacity={isMuted(entry) ? 0.3 : 0.95}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">
        <p>{chartLabel}</p>
        <table>
          <caption>Monthly energy, drain, output, and evidence level</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Energy</th>
              <th scope="col">Drain</th>
              <th scope="col">Output</th>
              <th scope="col">Evidence</th>
              <th scope="col">Note</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.month}>
                <th scope="row">{row.month}</th>
                <td>{row.evidenceLevel === "missing" ? "No data" : row.energy}</td>
                <td>{row.evidenceLevel === "missing" ? "No data" : row.drain}</td>
                <td>{row.evidenceLevel === "missing" ? "No data" : row.output}</td>
                <td>{row.evidenceLevel ?? "medium"}</td>
                <td>{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
