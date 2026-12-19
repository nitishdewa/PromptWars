import {
  AnalysisResult,
  ArtifactItem,
  BackendHealth,
  ChatMessage,
  FileFormat,
  LatestSnapshotResponse,
  MonthCoverageSummary,
  SnapshotFlags,
  SourceType,
  StoryPayload,
  YearAheadPlan,
} from "@/types/review";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "http://localhost:5000";

const DEFAULT_TIMEOUT_MS = 15_000;
const AI_TIMEOUT_MS = 95_000;

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { token?: string; geminiKey?: string; timeoutMs?: number } = {}
): Promise<T> {
  const { token, geminiKey, timeoutMs = DEFAULT_TIMEOUT_MS, headers, signal, ...rest } = options;
  const mergedHeaders = new Headers(headers);

  if (token) {
    mergedHeaders.set("Authorization", `Bearer ${token}`);
  }
  if (geminiKey?.trim()) {
    mergedHeaders.set("X-Gemini-Api-Key", geminiKey.trim());
  }
  if (rest.body && !(rest.body instanceof FormData) && !mergedHeaders.has("Content-Type")) {
    mergedHeaders.set("Content-Type", "application/json");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  signal?.addEventListener("abort", onExternalAbort, { once: true });

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: mergedHeaders,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(
        "The request timed out or was cancelled. Please try again.",
        0,
        "REQUEST_TIMEOUT"
      );
    }
    throw new ApiError(
      `Cannot reach the ASP.NET Core backend at ${API_BASE_URL}. Make sure the backend server is running.`,
      0,
      "BACKEND_UNREACHABLE"
    );
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", onExternalAbort);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  if (text) {
    try {
      const parsed = JSON.parse(text);
      data = typeof parsed === "object" && parsed !== null ? parsed : { error: text };
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const errMessage =
      (typeof data?.error === "string" && data.error) ||
      (typeof data?.title === "string" && data.title) ||
      `Request failed (${res.status})`;
    const errCode = typeof data?.code === "string" ? data.code : undefined;
    throw new ApiError(errMessage, res.status, errCode);
  }

  return data as unknown as T;
}

export const api = {
  health: () => request<BackendHealth>("/api/health"),

  register: (payload: { name: string; email: string; password: string }) =>
    request<{ token: string; user: { id: string; name: string; email: string } }>(
      "/api/auth/register",
      { method: "POST", body: JSON.stringify(payload) }
    ),

  listArtifacts: (token: string) =>
    request<{ items: ArtifactItem[]; coverage: MonthCoverageSummary }>("/api/artifacts", {
      token,
    }),

  createArtifact: (
    token: string,
    payload: {
      title: string;
      sourceType: SourceType;
      fileFormat: FileFormat;
      rawContent: string;
      isPrivate: boolean;
    }
  ) =>
    request<ArtifactItem>("/api/artifacts", {
      method: "POST",
      token,
      body: JSON.stringify(payload),
    }),

  uploadArtifact: (token: string, file: File, sourceType: SourceType, isPrivate: boolean) => {
    const form = new FormData();
    form.append("file", file);
    form.append("sourceType", sourceType);
    form.append("isPrivate", String(isPrivate));
    return request<ArtifactItem>("/api/artifacts/upload", {
      method: "POST",
      token,
      body: form,
      timeoutMs: 30_000,
    });
  },

  loadSampleYear: (token: string) =>
    request<{ added: number; items: ArtifactItem[]; coverage: MonthCoverageSummary }>(
      "/api/artifacts/sample",
      { method: "POST", token }
    ),

  togglePrivacy: (token: string, id: string, isPrivate: boolean) =>
    request<{ item: ArtifactItem; storyIsStale: boolean; shareEnabled: boolean }>(
      `/api/artifacts/${encodeURIComponent(id)}/privacy`,
      { method: "PATCH", token, body: JSON.stringify({ isPrivate }) }
    ),

  deleteArtifact: (token: string, id: string) =>
    request<void>(`/api/artifacts/${encodeURIComponent(id)}`, { method: "DELETE", token }),

  getLatestAnalysis: (token: string) =>
    request<LatestSnapshotResponse>("/api/analysis/latest", { token }),

  runAnalysis: (token: string, geminiKey?: string) =>
    request<{
      snapshotId: string;
      analysis: AnalysisResult;
      coverage: MonthCoverageSummary;
      flags: SnapshotFlags;
      updatedAt: string;
    }>("/api/analysis/run", {
      method: "POST",
      token,
      geminiKey,
      timeoutMs: AI_TIMEOUT_MS,
      body: JSON.stringify({}),
    }),

  ask: (token: string, question: string, geminiKey?: string) =>
    request<{
      userMessage: ChatMessage;
      assistantMessage: ChatMessage;
      reshaped: boolean;
      updatedNote?: string;
      analysis: AnalysisResult;
      flags: SnapshotFlags;
    }>("/api/analysis/ask", {
      method: "POST",
      token,
      geminiKey,
      timeoutMs: AI_TIMEOUT_MS,
      body: JSON.stringify({ question }),
    }),

  reshapeInsight: (
    token: string,
    payload: {
      section: "patterns" | "turningPoints" | "blindSpots";
      insightId: string;
      feedback: string;
    },
    geminiKey?: string
  ) =>
    request<{
      userMessage: ChatMessage;
      assistantMessage: ChatMessage;
      analysis: AnalysisResult;
      flags: SnapshotFlags;
    }>("/api/analysis/reshape", {
      method: "POST",
      token,
      geminiKey,
      timeoutMs: AI_TIMEOUT_MS,
      body: JSON.stringify(payload),
    }),

  generatePlan: (token: string, geminiKey?: string) =>
    request<{ plan: YearAheadPlan; flags: SnapshotFlags }>("/api/analysis/plan", {
      method: "POST",
      token,
      geminiKey,
      timeoutMs: AI_TIMEOUT_MS,
      body: JSON.stringify({}),
    }),

  generateStory: (token: string, geminiKey?: string) =>
    request<StoryPayload & { flags: SnapshotFlags }>("/api/analysis/story", {
      method: "POST",
      token,
      geminiKey,
      timeoutMs: AI_TIMEOUT_MS,
      body: JSON.stringify({}),
    }),

  disableShareLink: (token: string) =>
    request<{ flags: SnapshotFlags }>("/api/analysis/share", {
      method: "DELETE",
      token,
    }),

  getSharedStory: (shareToken: string) =>
    request<{
      storyMarkdown: string;
      excludedPrivateCount: number;
      includedPublicCount: number;
      updatedAt: string;
    }>(`/api/analysis/share/${encodeURIComponent(shareToken)}`),
};
