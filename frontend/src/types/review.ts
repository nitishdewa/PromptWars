export type SourceType = "journal" | "calendar" | "csv" | "project_log" | "retro";
export type FileFormat = "txt" | "csv" | "json";
export type ConfidenceLevel = "high" | "medium" | "thin";
export type EvidenceLevel = "strong" | "medium" | "thin" | "missing";

export interface ArtifactItem {
  id: string;
  title: string;
  sourceType: SourceType;
  fileFormat: FileFormat;
  parsedSummary: string;
  dateRange?: string | null;
  detectedMonths: string[];
  entryCount: number;
  isPrivate: boolean;
  createdAt: string;
}

export interface MonthCoverageSummary {
  monthCounts: Record<string, number>;
  strongMonths: string[];
  thinMonths: string[];
  missingMonths: string[];
}

export interface EvidenceCitation {
  source: string;
  date: string;
  excerpt: string;
}

export interface InsightCard {
  id: string;
  title: string;
  description: string;
  confidence: ConfidenceLevel;
  thinEvidenceNote?: string;
  evidence: EvidenceCitation[];
  userReshapedNote?: string;
  reshapedAt?: string;
}

export interface TurningPoint extends InsightCard {
  date: string;
}

export interface MonthlyPulsePoint {
  month: string;
  energy: number;
  drain: number;
  output: number;
  evidenceLevel?: EvidenceLevel;
  note: string;
}

export interface AnalysisResult {
  summary: string;
  dataCoverage: {
    strongMonths: string[];
    thinMonths: string[];
    missingMonths?: string[];
    admission: string;
  };
  monthlyPulse: MonthlyPulsePoint[];
  patterns: InsightCard[];
  turningPoints: TurningPoint[];
  blindSpots: InsightCard[];
}

export interface ChatCitation {
  source: string;
  excerpt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: ChatCitation[];
  reshaped: boolean;
  targetInsightId?: string | null;
  createdAt: string;
}

export interface YearAheadPlan {
  theme: string;
  realisticConstraint?: string;
  quarters: {
    quarter: string;
    focus: string;
    actions: string[];
    groundedIn: string;
  }[];
  stopDoing: string[];
  earlyWarningSignals: string[];
}

export interface StoryPayload {
  storyMarkdown: string;
  excludedPrivateCount: number;
  includedPublicCount: number;
  shareToken: string | null;
  shareEnabled: boolean;
}

export interface SnapshotFlags {
  analysisIsStale: boolean;
  planIsStale: boolean;
  storyIsStale: boolean;
  shareToken: string | null;
  shareEnabled: boolean;
}

export interface LatestSnapshotResponse {
  hasAnalysis: boolean;
  snapshotId?: string;
  analysis?: AnalysisResult | null;
  plan?: YearAheadPlan | null;
  story?: StoryPayload | null;
  messages?: ChatMessage[];
  flags?: SnapshotFlags;
  coverage: MonthCoverageSummary;
  updatedAt?: string;
  geminiServerConfigured: boolean;
}

export interface BackendHealth {
  status: string;
  databaseConnected: boolean;
  geminiConfigured: boolean;
  geminiModel: string;
}
