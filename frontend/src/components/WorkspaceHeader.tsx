"use client";

import Link from "next/link";
import { Sparkles, LogOut, LogIn } from "lucide-react";
import { BackendHealth } from "@/types/review";

interface WorkspaceHeaderProps {
  health: BackendHealth | null;
  healthError: string | null;
  isAuthenticated: boolean;
  userEmail?: string | null;
  geminiKey: string;
  onGeminiKeyChange: (value: string) => void;
  onSignOut: () => void;
}

export function WorkspaceHeader({
  health,
  healthError,
  isAuthenticated,
  userEmail,
  geminiKey,
  onGeminiKeyChange,
  onSignOut,
}: WorkspaceHeaderProps) {
  const statusLabel = health?.databaseConnected ? "PostgreSQL Ready" : "DB Offline";

  return (
    <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur sticky top-0 z-20">
      <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-indigo-500/20 border border-indigo-500/30 text-indigo-300">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-semibold text-base sm:text-lg leading-tight">
              Year-in-Review Analyst
            </h1>
            <p className="text-[11px] text-slate-300">
              Evidence-cited reflection · Honest gaps · Privacy-safe shareable story
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="status"
            aria-label={
              healthError ||
              `Database ${health?.databaseConnected ? "connected" : "offline"}, Gemini ${
                health?.geminiConfigured ? "configured on server" : "key not set on server"
              }`
            }
            title={
              healthError ||
              `Database: ${health?.databaseConnected ? "Connected" : "Offline"} | Gemini: ${
                health?.geminiConfigured ? "Configured on server" : "Enter key or set GEMINI_API_KEY"
              }`
            }
            className="hidden sm:flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-300"
          >
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full ${
                health?.databaseConnected ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {statusLabel}
          </div>

          {isAuthenticated && (
            <div>
              <label htmlFor="gemini-key-override" className="sr-only">
                Optional Gemini API key override (stored in memory only)
              </label>
              <input
                id="gemini-key-override"
                type="password"
                autoComplete="off"
                maxLength={256}
                value={geminiKey}
                onChange={(e) => onGeminiKeyChange(e.target.value)}
                placeholder={
                  health?.geminiConfigured ? "Override Gemini Key (opt.)" : "Gemini API Key"
                }
                title="Optional: held in browser memory only and sent via X-Gemini-Api-Key header (never saved in DB)."
                className="px-3 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 w-48"
              />
            </div>
          )}

          {isAuthenticated ? (
            <button
              type="button"
              onClick={onSignOut}
              aria-label={`Sign out ${userEmail ?? ""}`}
              className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="max-w-36 truncate">{userEmail}</span>
            </button>
          ) : (
            <Link
              href="/auth"
              className="inline-flex items-center gap-1.5 text-xs px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 font-medium text-white"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              Sign in / Register
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
