import { FileFormat, SourceType } from "@/types/review";

export function detectFileFormat(fileName: string): FileFormat {
  const ext = fileName.split(".").pop()?.toLowerCase();
  if (ext === "csv") return "csv";
  if (ext === "json") return "json";
  return "txt";
}

export function detectSourceType(fileName: string, format: FileFormat): SourceType {
  const name = fileName.toLowerCase();
  if (name.includes("calendar") || name.includes("schedule") || name.includes("meeting")) {
    return "calendar";
  }
  if (name.includes("retro")) return "retro";
  if (name.includes("log") || name.includes("project") || name.includes("sprint")) {
    return "project_log";
  }
  if (name.includes("expense") || name.includes("budget") || name.includes("activity") || format === "csv") {
    return "csv";
  }
  if (format === "json") return "retro";
  return "journal";
}

export function planToMarkdown(plan: {
  theme: string;
  realisticConstraint?: string;
  quarters: { quarter: string; focus: string; actions: string[]; groundedIn: string }[];
  stopDoing: string[];
  earlyWarningSignals: string[];
}): string {
  const lines: string[] = [];
  lines.push(`# Year-Ahead Plan: ${plan.theme}`, "");
  if (plan.realisticConstraint) {
    lines.push(`> **Realistic Constraint:** ${plan.realisticConstraint}`, "");
  }
  for (const q of plan.quarters) {
    lines.push(`## ${q.quarter}: ${q.focus}`);
    for (const action of q.actions) {
      lines.push(`- ${action}`);
    }
    lines.push("", `*Grounded in: ${q.groundedIn}*`, "");
  }
  lines.push("## Stop Doing");
  for (const s of plan.stopDoing) lines.push(`- ${s}`);
  lines.push("", "## Early-Warning Signals");
  for (const w of plan.earlyWarningSignals) lines.push(`- ${w}`);
  return lines.join("\n");
}

export function downloadMarkdown(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
