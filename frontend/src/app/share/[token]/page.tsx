"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, Copy, CheckCircle2, Sparkles, AlertCircle } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { SafeMarkdown } from "@/components/SafeMarkdown";

export default function SharedStoryPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;

  const [data, setData] = useState<{
    storyMarkdown: string;
    excludedPrivateCount: number;
    includedPublicCount: number;
    updatedAt: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    api
      .getSharedStory(token)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) setError(err.message);
        else setError("Could not load this shared story.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleCopy = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.storyMarkdown);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy to clipboard in this browser.");
    }
  };

  return (
    <main id="main-content" className="min-h-screen bg-[#0b0f19] text-slate-100 px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2 text-indigo-300 hover:text-indigo-200 rounded">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span className="text-sm font-semibold">Year-in-Review Analyst</span>
          </Link>

          {data && (
            <button
              type="button"
              onClick={handleCopy}
              aria-live="polite"
              className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center gap-1.5"
            >
              {copied ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {copied ? "Copied!" : "Copy Markdown"}
            </button>
          )}
        </header>

        {loading && (
          <div
            role="status"
            aria-live="polite"
            className="p-8 rounded-2xl bg-slate-900/70 border border-slate-800 text-sm text-slate-300"
          >
            Loading shared story...
          </div>
        )}

        {error && (
          <div
            role="alert"
            aria-live="assertive"
            className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200 flex items-start gap-2.5"
          >
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-400" aria-hidden="true" />
            <div>
              <h1 className="font-semibold text-base">Story unavailable</h1>
              <p className="text-xs text-rose-200/90 mt-1">{error}</p>
            </div>
          </div>
        )}

        {data && (
          <div className="p-6 sm:p-8 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-800">
              <div className="inline-flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 px-3 py-1.5 rounded-full border border-emerald-500/30">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Privacy-Safe Story · {data.includedPublicCount} public source(s) ·{" "}
                {data.excludedPrivateCount} private item(s) omitted
              </div>
              <span className="text-[11px] text-slate-300">
                Updated {new Date(data.updatedAt).toLocaleDateString()}
              </span>
            </div>

            <SafeMarkdown content={data.storyMarkdown} headingOffset={0} />
          </div>
        )}
      </div>
    </main>
  );
}
