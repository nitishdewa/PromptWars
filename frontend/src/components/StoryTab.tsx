"use client";

import Link from "next/link";
import { CheckCircle2, Copy, Download, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import { StoryPayload } from "@/types/review";
import { downloadMarkdown } from "@/lib/parsers";
import { SafeMarkdown } from "@/components/SafeMarkdown";

interface StoryTabProps {
  story: StoryPayload | null;
  storyIsStale: boolean;
  publicCount: number;
  privateCount: number;
  shareUrl: string | null;
  storyViewMode: "preview" | "raw";
  onStoryViewModeChange: (mode: "preview" | "raw") => void;
  loadingStory: boolean;
  copiedKey: string | null;
  onGenerateStory: () => void;
  onDisableShareLink: () => void;
  onCopy: (key: string, value: string) => void;
}

export function StoryTab({
  story,
  storyIsStale,
  publicCount,
  privateCount,
  shareUrl,
  storyViewMode,
  onStoryViewModeChange,
  loadingStory,
  copiedKey,
  onGenerateStory,
  onDisableShareLink,
  onCopy,
}: StoryTabProps) {
  return (
    <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Privacy-Safe Shareable Story</h3>
          <p className="text-xs text-slate-300">
            Generated strictly from your {publicCount} public artifact(s). Your {privateCount}{" "}
            private item(s) are never sent to Gemini for this story.
          </p>
        </div>
        <button
          type="button"
          onClick={onGenerateStory}
          disabled={loadingStory || publicCount === 0}
          className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-medium text-white flex items-center gap-1.5"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loadingStory ? "animate-spin motion-reduce:animate-none" : ""}`}
            aria-hidden="true"
          />
          {story ? "Regenerate Story" : "Generate Story"}
        </button>
      </div>

      {publicCount === 0 && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200"
        >
          All artifacts are currently marked private. Mark at least one artifact public on the left
          to generate a shareable story.
        </div>
      )}

      {storyIsStale && story && (
        <div
          role="status"
          className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200"
        >
          Privacy settings or artifacts changed since this story was generated.
          {!story.shareEnabled && " Public sharing is paused until you regenerate."}
        </div>
      )}

      {loadingStory && (
        <p role="status" className="text-xs text-slate-300 py-8 text-center">
          Writing your privacy-safe story from public artifacts only...
        </p>
      )}

      {!loadingStory && !story && (
        <div className="p-8 rounded-lg bg-slate-950/60 border border-slate-800 text-center space-y-2">
          <ShieldCheck className="w-7 h-7 text-emerald-400 mx-auto" aria-hidden="true" />
          <p className="text-xs text-slate-300">
            Click <strong className="text-indigo-300">Generate Story</strong> to create a shareable
            narrative that leaves out every private item.
          </p>
        </div>
      )}

      {!loadingStory && story && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 px-3 py-1.5 rounded-full border border-emerald-500/30">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              Privacy Verified: {story.excludedPrivateCount} private item(s) omitted ·{" "}
              {story.includedPublicCount} public source(s) used
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Story display format"
                className="flex rounded-md border border-slate-700 overflow-hidden text-[11px]"
              >
                <button
                  type="button"
                  aria-pressed={storyViewMode === "preview"}
                  onClick={() => onStoryViewModeChange("preview")}
                  className={`px-2.5 py-1 ${
                    storyViewMode === "preview"
                      ? "bg-slate-700 text-white"
                      : "bg-slate-900 text-slate-300"
                  }`}
                >
                  Preview
                </button>
                <button
                  type="button"
                  aria-pressed={storyViewMode === "raw"}
                  onClick={() => onStoryViewModeChange("raw")}
                  className={`px-2.5 py-1 ${
                    storyViewMode === "raw"
                      ? "bg-slate-700 text-white"
                      : "bg-slate-900 text-slate-300"
                  }`}
                >
                  Markdown
                </button>
              </div>
              <button
                type="button"
                onClick={() => onCopy("story", story.storyMarkdown)}
                className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 flex items-center gap-1.5"
              >
                {copiedKey === "story" ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {copiedKey === "story" ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={() => downloadMarkdown("year-in-review-story.md", story.storyMarkdown)}
                aria-label="Download shareable story as Markdown"
                className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" /> .md
              </button>
            </div>
          </div>

          {shareUrl && (
            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="min-w-0 flex-1">
                <span className="text-[11px] text-slate-400 block">
                  Shareable public link (no login required, private items excluded)
                </span>
                <span className="text-indigo-300 truncate block font-mono text-[11px]">
                  {shareUrl}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onCopy("link", shareUrl)}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" aria-hidden="true" />
                  {copiedKey === "link" ? "Copied" : "Copy Link"}
                </button>
                <Link
                  href={`/share/${story.shareToken}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 flex items-center gap-1"
                >
                  Open <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={onDisableShareLink}
                  className="px-2.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-200"
                >
                  Disable
                </button>
              </div>
            </div>
          )}

          <div className="p-5 rounded-xl bg-slate-950 border border-slate-800">
            {storyViewMode === "preview" ? (
              <SafeMarkdown content={story.storyMarkdown} headingOffset={3} />
            ) : (
              <pre className="whitespace-pre-wrap text-xs text-slate-200 leading-relaxed font-mono">
                {story.storyMarkdown}
              </pre>
            )}
          </div>
        </>
      )}
    </div>
  );
}
