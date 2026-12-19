"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import Link from "next/link";
import {
  Sparkles,
  Upload,
  AlertTriangle,
  AlertCircle,
  MessageSquare,
  Calendar,
  BookOpen,
  Share2,
  CheckCircle2,
  X,
} from "lucide-react";
import {
  AnalysisResult,
  ArtifactItem,
  BackendHealth,
  ChatMessage,
  FileFormat,
  MonthCoverageSummary,
  SnapshotFlags,
  SourceType,
  StoryPayload,
  YearAheadPlan,
} from "@/types/review";
import { api, ApiError } from "@/lib/api";
import { detectFileFormat, detectSourceType } from "@/lib/parsers";
import { WorkspaceHeader } from "@/components/WorkspaceHeader";
import { ArtifactSidebar } from "@/components/ArtifactSidebar";
import { AnalysisTab } from "@/components/AnalysisTab";
import { ChatTab } from "@/components/ChatTab";
import { PlanTab } from "@/components/PlanTab";
import { StoryTab } from "@/components/StoryTab";
import { EvidenceCoverageChart } from "@/components/EvidenceCoverageChart";

type TabId = "analysis" | "chat" | "plan" | "story";
const TAB_ORDER: TabId[] = ["analysis", "chat", "plan", "story"];

const EMPTY_COVERAGE: MonthCoverageSummary = {
  monthCounts: {},
  strongMonths: [],
  thinMonths: [],
  missingMonths: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

const EMPTY_FLAGS: SnapshotFlags = {
  analysisIsStale: false,
  planIsStale: false,
  storyIsStale: false,
  shareToken: null,
  shareEnabled: false,
};

export default function HomePage() {
  const { data: session, status: sessionStatus } = useSession();
  const token = session?.accessToken;

  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [geminiKey, setGeminiKey] = useState("");

  const [artifacts, setArtifacts] = useState<ArtifactItem[]>([]);
  const [coverage, setCoverage] = useState<MonthCoverageSummary>(EMPTY_COVERAGE);
  const [expandedArtifactId, setExpandedArtifactId] = useState<string | null>(null);

  const [uploadSourceType, setUploadSourceType] = useState<SourceType | "auto">("auto");
  const [uploadPrivate, setUploadPrivate] = useState(false);

  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteType, setPasteType] = useState<SourceType>("journal");
  const [pasteFormat, setPasteFormat] = useState<FileFormat>("txt");
  const [pasteContent, setPasteContent] = useState("");
  const [pastePrivate, setPastePrivate] = useState(false);

  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [plan, setPlan] = useState<YearAheadPlan | null>(null);
  const [story, setStory] = useState<StoryPayload | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [flags, setFlags] = useState<SnapshotFlags>(EMPTY_FLAGS);

  const [activeTab, setActiveTab] = useState<TabId>("analysis");
  const [storyViewMode, setStoryViewMode] = useState<"preview" | "raw">("preview");

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [loadingChat, setLoadingChat] = useState(false);
  const [reshapingId, setReshapingId] = useState<string | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [loadingStory, setLoadingStory] = useState(false);

  const [question, setQuestion] = useState("");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({
    analysis: null,
    chat: null,
    plan: null,
    story: null,
  });

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const showError = useCallback((err: unknown, fallback = "Something went wrong.") => {
    setNoticeBanner(null);
    if (err instanceof ApiError) setErrorBanner(err.message);
    else if (err instanceof Error) setErrorBanner(err.message);
    else setErrorBanner(fallback);
  }, []);

  const showNotice = useCallback((msg: string) => {
    setErrorBanner(null);
    setNoticeBanner(msg);
  }, []);

  const copyText = useCallback(
    async (key: string, value: string) => {
      try {
        await navigator.clipboard.writeText(value);
        setCopiedKey(key);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopiedKey(null), 2000);
      } catch {
        showError(new Error("Could not copy to clipboard in this browser."));
      }
    },
    [showError]
  );

  const refreshHealth = useCallback(async () => {
    try {
      const h = await api.health();
      setHealth(h);
      setHealthError(null);
    } catch (err) {
      setHealth(null);
      setHealthError(err instanceof Error ? err.message : "Backend unreachable.");
    }
  }, []);

  const loadWorkspace = useCallback(
    async (jwt: string) => {
      setLoadingWorkspace(true);
      try {
        const [artRes, snapRes] = await Promise.all([
          api.listArtifacts(jwt),
          api.getLatestAnalysis(jwt),
        ]);
        setArtifacts(artRes.items);
        setCoverage(artRes.coverage);
        if (snapRes.hasAnalysis) {
          setAnalysis(snapRes.analysis ?? null);
          setPlan(snapRes.plan ?? null);
          setStory(snapRes.story ?? null);
          setMessages(snapRes.messages ?? []);
          setFlags(snapRes.flags ?? EMPTY_FLAGS);
        } else {
          setAnalysis(null);
          setPlan(null);
          setStory(null);
          setMessages([]);
          setFlags(EMPTY_FLAGS);
        }
      } catch (err) {
        showError(err, "Failed to load your saved workspace.");
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [showError]
  );

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  useEffect(() => {
    if (token) {
      loadWorkspace(token);
    } else if (sessionStatus === "unauthenticated") {
      setArtifacts([]);
      setCoverage(EMPTY_COVERAGE);
      setAnalysis(null);
      setPlan(null);
      setStory(null);
      setMessages([]);
      setFlags(EMPTY_FLAGS);
    }
  }, [token, sessionStatus, loadWorkspace]);

  const refreshArtifactsOnly = useCallback(async () => {
    if (!token) return;
    const artRes = await api.listArtifacts(token);
    setArtifacts(artRes.items);
    setCoverage(artRes.coverage);
  }, [token]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!token || !e.target.files?.length) return;
    setUploading(true);
    setErrorBanner(null);
    const files = Array.from(e.target.files);
    try {
      for (const file of files) {
        const format = detectFileFormat(file.name);
        const srcType =
          uploadSourceType === "auto" ? detectSourceType(file.name, format) : uploadSourceType;
        await api.uploadArtifact(token, file, srcType, uploadPrivate);
      }
      await refreshArtifactsOnly();
      if (analysis) {
        setFlags((prev) => ({
          ...prev,
          analysisIsStale: true,
          planIsStale: true,
          storyIsStale: true,
        }));
      }
      showNotice(`Uploaded and parsed ${files.length} file(s).`);
    } catch (err) {
      showError(err, "File upload failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleAddPaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !pasteContent.trim()) return;
    setUploading(true);
    try {
      const title = pasteTitle.trim() || `${pasteType}_note_${artifacts.length + 1}.${pasteFormat}`;
      await api.createArtifact(token, {
        title,
        sourceType: pasteType,
        fileFormat: pasteFormat,
        rawContent: pasteContent,
        isPrivate: pastePrivate,
      });
      await refreshArtifactsOnly();
      setPasteTitle("");
      setPasteContent("");
      setPastePrivate(false);
      if (analysis) {
        setFlags((prev) => ({
          ...prev,
          analysisIsStale: true,
          planIsStale: true,
          storyIsStale: true,
        }));
      }
      showNotice(`Added "${title}" and saved to PostgreSQL.`);
    } catch (err) {
      showError(err, "Could not add artifact.");
    } finally {
      setUploading(false);
    }
  };

  const handleLoadSample = async () => {
    if (!token) return;
    setUploading(true);
    try {
      const res = await api.loadSampleYear(token);
      setArtifacts(res.items);
      setCoverage(res.coverage);
      if (res.added > 0 && analysis) {
        setFlags((prev) => ({
          ...prev,
          analysisIsStale: true,
          planIsStale: true,
          storyIsStale: true,
        }));
      }
      showNotice(
        res.added > 0
          ? `Loaded ${res.added} sample artifact(s) (including 1 private health CSV for testing privacy exclusion).`
          : "Sample artifacts are already loaded in your workspace."
      );
    } catch (err) {
      showError(err, "Failed to load sample year.");
    } finally {
      setUploading(false);
    }
  };

  const handleTogglePrivacy = async (item: ArtifactItem) => {
    if (!token) return;
    try {
      const res = await api.togglePrivacy(token, item.id, !item.isPrivate);
      setArtifacts((prev) => prev.map((a) => (a.id === item.id ? res.item : a)));
      setFlags((prev) => ({
        ...prev,
        storyIsStale: res.storyIsStale,
        shareEnabled: res.shareEnabled,
        shareToken: res.shareEnabled ? prev.shareToken : null,
      }));
      setStory((prev) =>
        prev
          ? {
              ...prev,
              shareEnabled: res.shareEnabled,
              shareToken: res.shareEnabled ? prev.shareToken : null,
            }
          : prev
      );
      showNotice(
        res.item.isPrivate
          ? `"${item.title}" marked private. Existing public share links were paused until you regenerate the story.`
          : `"${item.title}" marked public. Regenerate the story to include it.`
      );
    } catch (err) {
      showError(err, "Could not update privacy setting.");
    }
  };

  const handleDeleteArtifact = async (item: ArtifactItem) => {
    if (!token) return;
    try {
      await api.deleteArtifact(token, item.id);
      await refreshArtifactsOnly();
      if (analysis) {
        setFlags((prev) => ({
          ...prev,
          analysisIsStale: true,
          planIsStale: true,
          storyIsStale: true,
          shareEnabled: item.isPrivate ? prev.shareEnabled : false,
          shareToken: item.isPrivate ? prev.shareToken : null,
        }));
      }
      if (!item.isPrivate) {
        setStory((prev) => (prev ? { ...prev, shareEnabled: false, shareToken: null } : prev));
      }
      showNotice(`Deleted "${item.title}".`);
    } catch (err) {
      showError(err, "Could not delete artifact.");
    }
  };

  const runAnalysis = async () => {
    if (!token || artifacts.length === 0) return;
    setLoadingAnalysis(true);
    setErrorBanner(null);
    try {
      const res = await api.runAnalysis(token, geminiKey);
      setAnalysis(res.analysis);
      setCoverage(res.coverage);
      setFlags(res.flags);
      setMessages([]);
      setPlan(null);
      setStory(null);
      setActiveTab("analysis");
      showNotice("Year-in-review analysis completed and saved.");
    } catch (err) {
      showError(err, "Analysis failed.");
    } finally {
      setLoadingAnalysis(false);
    }
  };

  const sendQuestion = async (customQ?: string) => {
    const q = (customQ ?? question).trim();
    if (!token || !q || !analysis) return;
    setLoadingChat(true);
    setErrorBanner(null);
    if (!customQ) setQuestion("");
    setActiveTab("chat");
    try {
      const res = await api.ask(token, q, geminiKey);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      if (res.reshaped) {
        setAnalysis(res.analysis);
        setFlags(res.flags);
        showNotice("Your challenge reshaped the analysis. Plan and story are marked to regenerate.");
      }
    } catch (err) {
      showError(err, "Could not get an answer.");
    } finally {
      setLoadingChat(false);
    }
  };

  const handleReshapeInsight = async (
    section: "patterns" | "turningPoints" | "blindSpots",
    insightId: string,
    feedback: string
  ) => {
    if (!token) return;
    setReshapingId(insightId);
    setErrorBanner(null);
    try {
      const res = await api.reshapeInsight(
        token,
        { section, insightId, feedback },
        geminiKey
      );
      setAnalysis(res.analysis);
      setFlags(res.flags);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      showNotice("Insight reshaped and saved. Regenerate your Year-Ahead Plan or Story to reflect the update.");
    } catch (err) {
      showError(err, "Could not reshape that insight.");
    } finally {
      setReshapingId(null);
    }
  };

  const generatePlan = async () => {
    if (!token || !analysis) return;
    setLoadingPlan(true);
    setErrorBanner(null);
    setActiveTab("plan");
    try {
      const res = await api.generatePlan(token, geminiKey);
      setPlan(res.plan);
      setFlags(res.flags);
      showNotice("Realistic Year-Ahead Plan generated and saved.");
    } catch (err) {
      showError(err, "Could not generate plan.");
    } finally {
      setLoadingPlan(false);
    }
  };

  const generateStory = async () => {
    if (!token || !analysis) return;
    setLoadingStory(true);
    setErrorBanner(null);
    setActiveTab("story");
    try {
      const res = await api.generateStory(token, geminiKey);
      setStory({
        storyMarkdown: res.storyMarkdown,
        excludedPrivateCount: res.excludedPrivateCount,
        includedPublicCount: res.includedPublicCount,
        shareToken: res.shareToken,
        shareEnabled: res.shareEnabled,
      });
      setFlags(res.flags);
      showNotice(
        `Privacy-safe story generated from ${res.includedPublicCount} public artifact(s) (${res.excludedPrivateCount} private item(s) omitted).`
      );
    } catch (err) {
      showError(err, "Could not generate shareable story.");
    } finally {
      setLoadingStory(false);
    }
  };

  const disableShareLink = async () => {
    if (!token) return;
    try {
      const res = await api.disableShareLink(token);
      setFlags(res.flags);
      setStory((prev) => (prev ? { ...prev, shareEnabled: false, shareToken: null } : prev));
      showNotice("Public share link disabled.");
    } catch (err) {
      showError(err, "Could not disable share link.");
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, currentIndex: number) => {
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") nextIndex = (currentIndex + 1) % TAB_ORDER.length;
    else if (e.key === "ArrowLeft") nextIndex = (currentIndex - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = TAB_ORDER.length - 1;

    if (nextIndex !== null) {
      e.preventDefault();
      const nextTab = TAB_ORDER[nextIndex];
      setActiveTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  const { publicCount, privateCount } = useMemo(() => {
    const pub = artifacts.filter((a) => !a.isPrivate).length;
    return { publicCount: pub, privateCount: artifacts.length - pub };
  }, [artifacts]);

  const tabs = useMemo(
    () => [
      { id: "analysis" as TabId, label: "Honest Analysis", icon: BookOpen, stale: flags.analysisIsStale },
      { id: "chat" as TabId, label: "Ask & Reshape", icon: MessageSquare, stale: false },
      { id: "plan" as TabId, label: "Year-Ahead Plan", icon: Calendar, stale: flags.planIsStale },
      { id: "story" as TabId, label: "Shareable Story", icon: Share2, stale: flags.storyIsStale },
    ],
    [flags.analysisIsStale, flags.planIsStale, flags.storyIsStale]
  );

  const shareUrl =
    story?.shareEnabled && story.shareToken && typeof window !== "undefined"
      ? `${window.location.origin}/share/${story.shareToken}`
      : null;

  return (
    <div className="min-h-screen bg-[#0b0f19] text-slate-100">
      <WorkspaceHeader
        health={health}
        healthError={healthError}
        isAuthenticated={Boolean(session)}
        userEmail={session?.user?.email}
        geminiKey={geminiKey}
        onGeminiKeyChange={setGeminiKey}
        onSignOut={() => signOut({ callbackUrl: "/" })}
      />

      {/* Status & Alert Banners */}
      <div className="max-w-7xl mx-auto px-4 pt-4 space-y-2">
        {(healthError || (health && !health.databaseConnected)) && (
          <div
            role="status"
            aria-live="polite"
            className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-100 text-xs flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {healthError
                ? healthError
                : "ASP.NET Core API is running, but PostgreSQL is not connected yet. Start PostgreSQL and configure ConnectionStrings__DefaultConnection or DATABASE_URL."}
            </span>
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            aria-live="assertive"
            className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-100 text-xs flex items-start justify-between gap-2.5"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              aria-label="Dismiss error"
              className="text-rose-200 hover:text-white rounded"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {noticeBanner && (
          <div
            role="status"
            aria-live="polite"
            className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-100 text-xs flex items-start justify-between gap-2.5"
          >
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{noticeBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setNoticeBanner(null)}
              aria-label="Dismiss notice"
              className="text-emerald-200 hover:text-white rounded"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Unauthenticated Landing */}
      {sessionStatus !== "loading" && !session && (
        <main id="main-content" className="max-w-5xl mx-auto px-4 py-12 space-y-8">
          <div className="text-center space-y-4 max-w-2xl mx-auto">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-200">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Gemini-Powered Personal & Team Reflection
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Turn your messy year into honest, evidence-cited reflection
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Bring journal notes, calendar exports, expense or activity CSVs, project logs, and
              retrospectives. Uncover patterns, turning points, and blind spots—with plain
              admissions whenever evidence is thin.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/auth"
                className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white transition"
              >
                Sign in or Create Account
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                icon: Upload,
                title: "1. Bring Your Year",
                desc: "Upload or paste CSV, JSON, and TXT files. Mark sensitive items private.",
              },
              {
                icon: BookOpen,
                title: "2. Honest Analysis",
                desc: "Every pattern, turning point, and blind spot cites exact evidence and flags thin months.",
              },
              {
                icon: MessageSquare,
                title: "3. Ask & Reshape",
                desc: "Ask why months drained you, push back on conclusions, and save reshaped insights.",
              },
              {
                icon: Share2,
                title: "4. Plan & Share Story",
                desc: "Generate a realistic year-ahead plan and a public story that omits everything private.",
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2"
                >
                  <Icon className="w-5 h-5 text-indigo-300" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-slate-100">{card.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{card.desc}</p>
                </div>
              );
            })}
          </div>
        </main>
      )}

      {/* Authenticated Workspace */}
      {session && (
        <main
          id="main-content"
          className="max-w-7xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          <ArtifactSidebar
            artifacts={artifacts}
            coverage={coverage}
            publicCount={publicCount}
            privateCount={privateCount}
            expandedArtifactId={expandedArtifactId}
            onToggleExpand={(id) => setExpandedArtifactId((prev) => (prev === id ? null : id))}
            uploadSourceType={uploadSourceType}
            onUploadSourceTypeChange={setUploadSourceType}
            uploadPrivate={uploadPrivate}
            onUploadPrivateChange={setUploadPrivate}
            onFileUpload={handleFileUpload}
            pasteTitle={pasteTitle}
            onPasteTitleChange={setPasteTitle}
            pasteType={pasteType}
            onPasteTypeChange={setPasteType}
            pasteFormat={pasteFormat}
            onPasteFormatChange={setPasteFormat}
            pasteContent={pasteContent}
            onPasteContentChange={setPasteContent}
            pastePrivate={pastePrivate}
            onPastePrivateChange={setPastePrivate}
            onAddPaste={handleAddPaste}
            onLoadSample={handleLoadSample}
            onTogglePrivacy={handleTogglePrivacy}
            onDeleteArtifact={handleDeleteArtifact}
            onRunAnalysis={runAnalysis}
            analysisIsStale={flags.analysisIsStale}
            loadingWorkspace={loadingWorkspace}
            uploading={uploading}
            loadingAnalysis={loadingAnalysis}
            showMissingKeyHint={!health?.geminiConfigured && !geminiKey.trim()}
          />

          <section aria-label="Reflection workspace" className="lg:col-span-8 space-y-4">
            {/* Accessible ARIA Tabs */}
            <div
              role="tablist"
              aria-label="Year-in-review workflow sections"
              className="flex flex-wrap gap-2 border-b border-slate-800 pb-3"
            >
              {tabs.map((t, index) => {
                const Icon = t.icon;
                const isSelected = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    ref={(el) => {
                      tabRefs.current[t.id] = el;
                    }}
                    id={`tab-${t.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-controls={`panel-${t.id}`}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => setActiveTab(t.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, index)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 border transition ${
                      isSelected
                        ? "bg-indigo-600/20 border-indigo-500/50 text-indigo-100"
                        : "bg-slate-900/60 border-slate-800 text-slate-300 hover:text-white"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    {t.label}
                    {t.stale && (
                      <span
                        title="Inputs changed — regenerate to refresh"
                        aria-label="(needs refresh)"
                        className="w-2 h-2 rounded-full bg-amber-400"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {!analysis ? (
              <div
                role="tabpanel"
                id={`panel-${activeTab}`}
                aria-labelledby={`tab-${activeTab}`}
                className="p-8 sm:p-10 rounded-xl bg-slate-900/50 border border-slate-800 space-y-6"
              >
                <div className="text-center space-y-2">
                  <Sparkles className="w-8 h-8 text-indigo-400 mx-auto" aria-hidden="true" />
                  <h2 className="text-base font-medium">Ready to analyze your year</h2>
                  <p className="text-xs text-slate-300 max-w-md mx-auto">
                    Upload your journals, calendar exports, CSVs, or project logs on the left—or
                    click <strong className="text-indigo-300">Load Sample Year</strong>—then click{" "}
                    <strong className="text-indigo-300">Analyze My Year</strong>.
                  </p>
                </div>

                {artifacts.length > 0 && (
                  <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                    <h3 className="text-xs font-semibold text-slate-200">
                      Detected Month Coverage (Pre-Analysis Check)
                    </h3>
                    <EvidenceCoverageChart coverage={coverage} />
                  </div>
                )}
              </div>
            ) : (
              <div
                role="tabpanel"
                id={`panel-${activeTab}`}
                aria-labelledby={`tab-${activeTab}`}
              >
                {activeTab === "analysis" && (
                  <AnalysisTab
                    analysis={analysis}
                    coverage={coverage}
                    analysisIsStale={flags.analysisIsStale}
                    loadingAnalysis={loadingAnalysis}
                    reshapingId={reshapingId}
                    onRunAnalysis={runAnalysis}
                    onReshapeInsight={handleReshapeInsight}
                  />
                )}

                {activeTab === "chat" && (
                  <ChatTab
                    messages={messages}
                    question={question}
                    onQuestionChange={setQuestion}
                    onSendQuestion={sendQuestion}
                    loadingChat={loadingChat}
                  />
                )}

                {activeTab === "plan" && (
                  <PlanTab
                    plan={plan}
                    planIsStale={flags.planIsStale}
                    loadingPlan={loadingPlan}
                    copiedKey={copiedKey}
                    onGeneratePlan={generatePlan}
                    onCopy={copyText}
                  />
                )}

                {activeTab === "story" && (
                  <StoryTab
                    story={story}
                    storyIsStale={flags.storyIsStale}
                    publicCount={publicCount}
                    privateCount={privateCount}
                    shareUrl={shareUrl}
                    storyViewMode={storyViewMode}
                    onStoryViewModeChange={setStoryViewMode}
                    loadingStory={loadingStory}
                    copiedKey={copiedKey}
                    onGenerateStory={generateStory}
                    onDisableShareLink={disableShareLink}
                    onCopy={copyText}
                  />
                )}
              </div>
            )}
          </section>
        </main>
      )}
    </div>
  );
}
