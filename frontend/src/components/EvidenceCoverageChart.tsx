"use client";

import { useMemo } from "react";
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { MonthCoverageSummary } from "@/types/review";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function EvidenceCoverageChart({ coverage }: { coverage: MonthCoverageSummary }) {
  const data = useMemo(
    () =>
      MONTHS.map((month) => {
        const count = coverage.monthCounts?.[month] ?? 0;
        const status = count >= 2 ? "Strong" : count === 1 ? "Thin" : "Missing";
        return { month, count, status };
      }),
    [coverage.monthCounts]
  );

  const summary = `Evidence coverage across 12 months: ${coverage.strongMonths.length} strong, ${coverage.thinMonths.length} thin, and ${coverage.missingMonths.length} missing.`;

  return (
    <figure className="space-y-1">
      <div className="h-44 w-full" role="img" aria-label={summary}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: -24, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} />
            <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
            <Tooltip
              contentStyle={{
                backgroundColor: "#020617",
                border: "1px solid #334155",
                borderRadius: "8px",
                color: "#f8fafc",
                fontSize: "12px",
              }}
              formatter={(value: number, _name, item) => [
                `${value} artifact(s) (${item?.payload?.status})`,
                "Coverage",
              ]}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
              {data.map((entry) => (
                <Cell
                  key={entry.month}
                  fill={entry.count >= 2 ? "#34d399" : entry.count === 1 ? "#f59e0b" : "#334155"}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">
        <p>{summary}</p>
        <table>
          <caption>Artifact count and evidence strength per month</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Artifacts</th>
              <th scope="col">Coverage</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.month}>
                <th scope="row">{row.month}</th>
                <td>{row.count}</td>
                <td>{row.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
