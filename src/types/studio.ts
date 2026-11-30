

export enum MotionJobStatus {
  QUEUED = "queued",
  PREPARING = "preparing",
  RENDERING = "rendering",
  ENCODING = "encoding",
  COMPLETED = "completed",
  ERROR = "error",
  CANCELLED = "cancelled",
}

export interface MotionStorySegment {
  t: number;
  text: string;
}

export interface MotionStorySource {
  kind?: "brief" | "transcript" | "article";
  title: string;
  notes?: string;
  fetched?: { kind: "youtube" | "page"; ok: boolean; note: string; url: string };
  cleaned?: { splitNumbers: number; soundCues: number; missingQuotes: number };
  url?: string;
  text: string;
  segments: MotionStorySegment[];
  words: number;
  sourceSeconds: number;
}

export interface MotionSeoOption {
  title: string;
  sourceTitleBased?: boolean;
  description: string;
  hashtags: string[];
  tags: string[];
  seoScore: number;
}

export interface MotionThumbnail {
  image: string;
  prompt: string;
  optionIndex?: number;
  tag?: string;
  concept?: string;
}

export interface MotionSeoPack {
  options: MotionSeoOption[];
  chapters: { id: string; t: number; title: string }[];
  timingFrom: "estimate" | "voice";
  scriptKey: string;
}

export interface MotionVoicePreset {
  id: string;
  name: string;
  gender?: string;
  description?: string;
  age?: string;
  custom?: boolean;
  source?: string;
  language?: string;
  speed?: number;
}

export interface MotionVoiceSpeedTarget {
  rateBasis?: "text" | "acoustic";
  fingerprint?: string;
  rate: number;
  url: string;
  title: string;
  window?: number;
  pauses?: { clause?: number; sentence: number; suspense: number; beat: number; articulation: number };
  source?: "captions" | "audio";
  phrase?: number;
  speechRatio?: number;
  language?: string;
  at: number;
}

export interface MotionVoiceSpeedSettings {
  target?: MotionVoiceSpeedTarget;
  correction: number;
  rates: Record<string, number>;
  acousticRates?: Record<string, number>;
}

export type MotionVoiceGroup = "male_adult" | "female_adult" | "child" | "senior_male" | "senior_female";

export interface MotionVoiceChannel {
  id: string;
  name: string;
  narratorVoiceId: string;
  roleVoices?: Partial<Record<MotionVoiceGroup, string>>;
  updatedAt: number;
}

export interface MotionVoiceChannels {
  channels: MotionVoiceChannel[];
  defaultId?: string;
}

export enum MotionStoryJobKind {
  PRODUCTION = "production",
  ANALYZE = "analyze",
  SCRIPT = "script",
  VOICE = "voice",
  SCENES = "scenes",
  SEO = "seo",
  THUMBNAIL = "thumbnail",
  LIBRARY = "library",
  TRAIN_VOICE = "train_voice",
}

export interface MotionLogEvent {
  sequence: number;
  timestamp?: number;
  workerId?: string;
  provider?: string;
  model?: string;
  artifact?: string;
  phase?: string;
  severity?: "info" | "warning" | "error";
}

export interface MotionAiExecution {
  responseSchema?: "motion-html-chapter" | "motion-html-edit";
  outputFormat?: "html";
  requestId?: string;
  submission?: { attempted: boolean; completed: boolean; abandoned?: boolean };
  submissionChanged?: () => void;
  responseReceived?: (text: string) => void;
  allowFallback?: boolean;
  multiSceneRooms?: boolean;
  multiRoom?: boolean;
  singleResponse?: boolean;
  uncertainRetry?: boolean;
  provider?: string;
  model?: string;
  mode?: string;
  chromeHeadless?: boolean;
  strictProvider?: boolean;
  role?: string;
  chained?: boolean;
  bible?: { key: string; text: string };
  worker?: string;
  workerAssigned?: (workerId: string) => void;
  avoidWorker?: string;
  urgent?: boolean;
  renderRecovery?: boolean;
  light?: { provider: string; model: string; chromeHeadless: boolean; allowFallback: boolean; multiRoom?: boolean };
  routeUsed?: (route: { provider: string; model: string }) => void;
}

export interface MotionAiActivity {
  workerId: string;
  provider: string;
  model: string;
  artifact: string;
  phase: string;
  owner?: string;
  requestId?: string;
  phaseStartedAt?: number;
  roomGeneration?: number;
  targetIds?: string[];
}

export type MotionAiLog = (line: string, activity?: MotionAiActivity) => void;

export interface MotionStepState {
  id: string;
  status: MotionJobStatus;
  updatedAt?: number;
  stage?: string;
  progress?: number;
  startedAt?: number;
  error?: string;
  elapsedMs?: number;
  segmentAt?: number;
}

export interface MotionStoryJobState {
  stepStates?: Record<string, MotionStepState>;
  productionId?: string;
  interrupted?: boolean;
  id: string;
  kind: MotionStoryJobKind;
  status: MotionJobStatus;
  progress: number;
  stage?: string;
  log: string[];
  activeAi?: Record<string, MotionAiActivity>;
  error?: string;
  result?: unknown;
  resultRev?: string;
  resultSame?: boolean;
  startedAt: number;
}
