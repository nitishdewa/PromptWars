"use client";

import {
  ChevronDown,
  ChevronUp,
  Lock,
  RefreshCw,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
} from "lucide-react";
import { ArtifactItem, FileFormat, MonthCoverageSummary, SourceType } from "@/types/review";

interface ArtifactSidebarProps {
  artifacts: ArtifactItem[];
  coverage: MonthCoverageSummary;
  publicCount: number;
  privateCount: number;
  expandedArtifactId: string | null;
  onToggleExpand: (id: string) => void;
  uploadSourceType: SourceType | "auto";
  onUploadSourceTypeChange: (value: SourceType | "auto") => void;
  uploadPrivate: boolean;
  onUploadPrivateChange: (value: boolean) => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  pasteTitle: string;
  onPasteTitleChange: (value: string) => void;
  pasteType: SourceType;
  onPasteTypeChange: (value: SourceType) => void;
  pasteFormat: FileFormat;
  onPasteFormatChange: (value: FileFormat) => void;
  pasteContent: string;
  onPasteContentChange: (value: string) => void;
  pastePrivate: boolean;
  onPastePrivateChange: (value: boolean) => void;
  onAddPaste: (e: React.FormEvent) => void;
  onLoadSample: () => void;
  onTogglePrivacy: (item: ArtifactItem) => void;
  onDeleteArtifact: (item: ArtifactItem) => void;
  onRunAnalysis: () => void;
  analysisIsStale: boolean;
  loadingWorkspace: boolean;
  uploading: boolean;
  loadingAnalysis: boolean;
  showMissingKeyHint: boolean;
}

export function ArtifactSidebar(props: ArtifactSidebarProps) {
  const {
    artifacts,
    coverage,
    publicCount,
    privateCount,
    expandedArtifactId,
    onToggleExpand,
    uploadSourceType,
    onUploadSourceTypeChange,
    uploadPrivate,
    onUploadPrivateChange,
    onFileUpload,
    pasteTitle,
    onPasteTitleChange,
    pasteType,
    onPasteTypeChange,
    pasteFormat,
    onPasteFormatChange,
    pasteContent,
    onPasteContentChange,
    pastePrivate,
    onPastePrivateChange,
    onAddPaste,
    onLoadSample,
    onTogglePrivacy,
    onDeleteArtifact,
    onRunAnalysis,
    analysisIsStale,
    loadingWorkspace,
    uploading,
    loadingAnalysis,
    showMissingKeyHint,
  } = props;

  return (
    <aside aria-label="Artifacts and privacy controls" className="lg:col-span-4 space-y-4">
      <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-xs uppercase tracking-wider text-slate-200">
            1. Bring Your Year
          </h2>
          <button
            type="button"
            onClick={onLoadSample}
            disabled={uploading}
            className="text-xs px-2.5 py-1 rounded-md bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30 border border-indigo-500/30 disabled:opacity-50"
          >
            Load Sample Year
          </button>
        </div>

        {/* File Upload (keyboard-accessible sr-only input) */}
        <div className="space-y-2">
          <label
            htmlFor="artifact-file-upload"
            className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-slate-700 rounded-lg cursor-pointer hover:border-indigo-500/60 focus-within:ring-2 focus-within:ring-indigo-400 transition"
          >
            <Upload className="w-5 h-5 text-slate-300 mb-1.5" aria-hidden="true" />
            <span className="text-xs text-slate-100 font-medium">
              {uploading ? "Parsing & saving..." : "Upload CSV, JSON, or TXT"}
            </span>
            <span className="text-[11px] text-slate-400 mt-0.5">
              Journals, calendars, expenses, project logs, retros
            </span>
            <input
              id="artifact-file-upload"
              type="file"
              multiple
              accept=".txt,.csv,.json"
              disabled={uploading}
              onChange={onFileUpload}
              className="sr-only"
            />
          </label>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
            <div>
              <label htmlFor="upload-source-type" className="sr-only">
                Source type for uploaded files
              </label>
              <select
                id="upload-source-type"
                value={uploadSourceType}
                onChange={(e) => onUploadSourceTypeChange(e.target.value as SourceType | "auto")}
                className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200"
              >
                <option value="auto">Auto-detect type</option>
                <option value="journal">Journal Notes</option>
                <option value="calendar">Calendar Export</option>
                <option value="csv">Expense / Activity CSV</option>
                <option value="project_log">Project Log</option>
                <option value="retro">Retrospective</option>
              </select>
            </div>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={uploadPrivate}
                onChange={(e) => onUploadPrivateChange(e.target.checked)}
                className="rounded"
              />
              Upload as private
            </label>
          </div>
        </div>

        {/* Paste Form */}
        <form onSubmit={onAddPaste} className="space-y-2 pt-3 border-t border-slate-800">
          <div>
            <label htmlFor="paste-title" className="sr-only">
              Artifact title
            </label>
            <input
              id="paste-title"
              maxLength={200}
              value={pasteTitle}
              onChange={(e) => onPasteTitleChange(e.target.value)}
              placeholder="Title (e.g. Q3_retro.txt)"
              className="w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-950 border border-slate-700 text-slate-100 placeholder:text-slate-400"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="paste-type" className="sr-only">
                Artifact source type
              </label>
              <select
                id="paste-type"
                value={pasteType}
                onChange={(e) => onPasteTypeChange(e.target.value as SourceType)}
                className="w-full px-2 py-1.5 text-xs rounded-md bg-slate-950 border border-slate-700 text-slate-100"
              >
                <option value="journal">Journal Notes</option>
                <option value="calendar">Calendar Export</option>
                <option value="csv">Expense / Activity</option>
                <option value="project_log">Project Log</option>
                <option value="retro">Retrospective</option>
              </select>
            </div>
            <div>
              <label htmlFor="paste-format" className="sr-only">
                Artifact format
              </label>
              <select
                id="paste-format"
                value={pasteFormat}
                onChange={(e) => onPasteFormatChange(e.target.value as FileFormat)}
                className="w-full px-2 py-1.5 text-xs rounded-md bg-slate-950 border border-slate-700 text-slate-100"
              >
                <option value="txt">TXT format</option>
                <option value="csv">CSV format</option>
                <option value="json">JSON format</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="paste-content" className="sr-only">
              Paste notes, CSV rows, or JSON entries
            </label>
            <textarea
              id="paste-content"
              rows={3}
              value={pasteContent}
              onChange={(e) => onPasteContentChange(e.target.value)}
              placeholder="Or paste notes, CSV rows, or JSON entries directly..."
              className="w-full px-2.5 py-1.5 text-xs rounded-md bg-slate-950 border border-slate-700 text-slate-100 placeholder:text-slate-400"
            />
          </div>
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={pastePrivate}
                onChange={(e) => onPastePrivateChange(e.target.checked)}
                className="rounded"
              />
              Mark private
            </label>
            <button
              type="submit"
              disabled={uploading || !pasteContent.trim()}
              className="text-xs px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-40 text-slate-100"
            >
              Add Artifact
            </button>
          </div>
        </form>

        {/* Coverage Strip */}
        <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between text-slate-300">
            <span>Artifacts: {artifacts.length}</span>
            <span>
              {publicCount} public · {privateCount} private
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
              Strong: {coverage.strongMonths.length} mo
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">
              Thin: {coverage.thinMonths.length} mo
            </span>
            <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/25">
              Missing: {coverage.missingMonths.length} mo
            </span>
          </div>
        </div>

        {/* Artifact List */}
        <ul aria-label="Uploaded artifacts" className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
          {loadingWorkspace && artifacts.length === 0 && (
            <li role="status" className="text-xs text-slate-400 py-3 text-center">
              Loading artifacts...
            </li>
          )}
          {!loadingWorkspace && artifacts.length === 0 && (
            <li className="text-xs text-slate-400 py-3 text-center">
              No artifacts yet. Upload files or click Load Sample Year.
            </li>
          )}
          {artifacts.map((a) => {
            const isExpanded = expandedArtifactId === a.id;
            const summaryId = `artifact-summary-${a.id}`;
            return (
              <li
                key={a.id}
                className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate text-slate-100">{a.title}</p>
                    <p className="text-[11px] text-slate-400">
                      <span className="uppercase">{a.sourceType}</span> ·{" "}
                      <span className="uppercase">{a.fileFormat}</span> · {a.entryCount} entries
                      {a.dateRange ? ` · ${a.dateRange}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleExpand(a.id)}
                      aria-expanded={isExpanded}
                      aria-controls={summaryId}
                      aria-label={`${isExpanded ? "Hide" : "Inspect"} parsed summary for ${a.title}`}
                      title="Inspect parsed summary"
                      className="p-1.5 rounded-md bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onTogglePrivacy(a)}
                      aria-pressed={a.isPrivate}
                      aria-label={
                        a.isPrivate
                          ? `${a.title} is private. Click to mark public.`
                          : `${a.title} is public. Click to mark private.`
                      }
                      title={
                        a.isPrivate
                          ? "Private — excluded from shareable story"
                          : "Public — eligible for shareable story"
                      }
                      className={`p-1.5 rounded-md border ${
                        a.isPrivate
                          ? "bg-rose-500/15 border-rose-500/30 text-rose-300"
                          : "bg-slate-900 border-slate-700 text-slate-300 hover:text-emerald-300"
                      }`}
                    >
                      {a.isPrivate ? (
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteArtifact(a)}
                      aria-label={`Delete ${a.title}`}
                      title="Delete artifact"
                      className="p-1.5 rounded-md bg-slate-900 border border-slate-700 text-slate-300 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {isExpanded && (
                  <pre
                    id={summaryId}
                    className="whitespace-pre-wrap text-[10px] leading-relaxed text-slate-300 bg-slate-900/70 p-2 rounded border border-slate-800 max-h-40 overflow-y-auto font-mono"
                  >
                    {a.parsedSummary}
                  </pre>
                )}
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={artifacts.length === 0 || loadingAnalysis}
          className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 font-medium text-sm text-white flex items-center justify-center gap-2 transition"
        >
          {loadingAnalysis ? (
            <RefreshCw
              className="w-4 h-4 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : (
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          )}
          {loadingAnalysis
            ? "Analyzing with Gemini..."
            : analysisIsStale
              ? "Re-analyze With Latest Artifacts"
              : "Analyze My Year"}
        </button>

        {showMissingKeyHint && (
          <p className="text-[11px] text-amber-200 text-center">
            Add your Gemini API key above or set{" "}
            <code className="text-amber-100">GEMINI_API_KEY</code> on the backend before running AI
            analysis.
          </p>
        )}
      </div>
    </aside>
  );
}
