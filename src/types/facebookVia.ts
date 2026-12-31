import type { LayoutId } from "../features/facebook-pages/lib/photoLayouts.js";
export type FacebookViaSession = "closed" | "opening" | "open" | "closing";
export type FacebookPostStatus = "draft" | "scheduled" | "posted";
export type FacebookPostAssetKind = "cover" | "inline" | "post" | "video" | "other";
export type FacebookPostMediaType = "image" | "video";
export type FacebookPostContentKind = "photo" | "video";
export type FacebookPostBlogStatus = "uploaded" | "not_uploaded" | "unknown";
export type FacebookPageDetailTab = "posts" | "blogs" | "strategy" | "rules" | "branding" | "ads";
export type FacebookAssetScope = "post" | "blog";
export type FacebookPostMetricsSource = "graph_api" | "scanner_chrome" | "public" | "manual" | "cdp";
export type FacebookOldPostCleanupMode = "posted_or_before_today" | "posted_only" | "before_today";
export type FacebookOldBlogCleanupMode = "uploaded_only" | "before_today" | "uploaded_or_before_today";
export interface FacebookPageScheduleConfig {
  startDate: string;
  firstDayEveningOnly: boolean;
  morningTime: string;
  eveningTime: string;
}
export interface FacebookViaAccountFields {
  uid: string;
  password: string;
  twoFactor: string;
  email: string;
  emailPassword: string;
  secondaryMail: string;
  cookie: string;
  userAgent: string;
}
export interface FacebookViaInput {
  label: string;
  via: string;
  uid?: string;
  password?: string;
  twoFactor?: string;
  email?: string;
  emailPassword?: string;
  secondaryMail?: string;
  cookie?: string;
  userAgent?: string;
  proxy: string;
  parentFolder: string;
  assignedPageFolders?: string[];
  notes: string;
  clearAccount?: boolean;
  clearProxy?: boolean;
}
export interface FacebookViaProfile {
  id: string;
  label: string;
  uid: string;
  uidMasked: string;
  email: string;
  hasAccount: boolean;
  hasTwoFactor: boolean;
  hasSecondaryMail: boolean;
  secondaryMailLabel: string;
  hasCookie: boolean;
  hasProxy: boolean;
  proxyLabel: string;
  parentFolder: string;
  assignedPageFolders: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string | null;
  session: FacebookViaSession;
  pageCount: number;
  availablePageCount: number;
}
export interface FacebookViaDetail extends FacebookViaProfile, FacebookViaAccountFields {
  proxy: string;
  warning?: string;
}
export interface FacebookViaOpenOptions {
  injectCookie?: boolean;
  cookieOverride?: string;
}
export interface FacebookViaOpenResult {
  warning?: string;
  cookieInjected?: boolean;
  alreadyOpen?: boolean;
}
export interface FacebookCatalogPage {
  folderName: string;
  folderPath: string;
  name: string;
  username: string;
  category: string;
  postCount: number;
  blogCount: number;
  avatarFile: string;
  coverFile: string;
  assignedViaIds: string[];
  assignedViaLabels: string[];
}
// Optional page.json data. Only aggregate distributions enter prompts, never individual profiles.
export type AudienceSnapshot = {
  source: "Meta Insights" | "Page report";
  asOf: string;
  age?: Record<string, number>;
  gender?: Record<string, number>;
  country?: Record<string, number>;
  language?: Record<string, number>;
};

export interface FacebookPage {
  audienceSnapshot?: AudienceSnapshot;
  followerHistory?: {at:string;count:number}[];
  viaId: string;
  folderName: string;
  folderPath: string;
  name: string;
  username: string;
  category: string;
  bio: string;
  linkDisplayName: string;
  websiteUrl: string;
  websiteAdminUrl: string;
  email: string;
  niche: string;
  followersCount: number;
  talkingAboutCount?: number;
  followersDelta?: number;
  followersFetchedAt?: string | null;
  facebookPageUrl?: string;
  hasGraphToken?: boolean;
  postCount: number;
  blogCount: number;
  adsCount: number;
  hasBranding: boolean;
  avatarFile: string;
  coverFile: string;
  schedule: FacebookPageScheduleConfig;
  /** Confirmed dates kept in the Page's own _events.json. */
  events?: FacebookPageEvent[];
}
export interface FacebookPageEvent {
  name: string;
  kind: "birthday" | "death" | "wedding" | "release" | "milestone";
  date: string;
  weight: 1 | 2 | 3;
  died?: string;
  source?: string;
}
export interface FacebookPageAdSection {
  key: string;
  heading: string;
  body: string;
}
export interface FacebookPageAdAsset {
  fileName: string;
  sizeBytes: number;
}
export interface FacebookPageAdsOverview {
  rawCopy: string;
  sections: FacebookPageAdSection[];
  assets: FacebookPageAdAsset[];
}
export interface FacebookPostAsset {
  fileName: string;
  kind: FacebookPostAssetKind;
  mediaType: FacebookPostMediaType;
  sizeBytes: number;
}
export interface FacebookReactionBreakdown {
  like: number;
  love: number;
  care: number;
  haha: number;
  wow: number;
  sad: number;
  angry: number;
}
export type FacebookDetectedAttachmentType = "photo" | "multi_photo" | "video" | "colored_text" | "link_card" | "unknown";
export interface FacebookPostMetricsInsights {
  fbPublishedAt?: string | null;
  ageHoursAtScan?: number;
  reactionsPerHour?: number;
  commentsPerHour?: number;
  commentToReactionPct?: number;
  shareToReactionPct?: number;
  fbAttachmentType?: FacebookDetectedAttachmentType;
  reactionBreakdown?: Partial<FacebookReactionBreakdown>;
  impressions?: number;
  engagedUsers?: number;
  photoViews?: number;
  otherClicks?: number;
  negativeFeedback?: number;
  sampleComments?: string[];
}
export interface WebOutcome {
  linkedAt?: string;
  clicks?: number; impressions?: number; sessions?: number; views?: number; revenue?: number;
  delay?: number; campaign?: string; strategy?: string; subject?: string; placement?: string; goal?: number;
}
export type MissingEngagement = ('comments'|'shares'|'reactions')[];
export interface MetricSample { source?: FacebookPostMetricsSource | null; linkClicks?: number; missing?: MissingEngagement; at: string; reactions: number; comments: number; shares: number; reach?: number }
export interface FacebookPostMetrics {
  missing?: MissingEngagement;
  reachKnown?: boolean;
  clicksKnown?: boolean;
  web?: WebOutcome;
  history?: MetricSample[];
  reach: number;
  reactions: number;
  comments: number;
  shares: number;
  linkClicks: number;
  /** Views entered by hand from Meta Business Suite (Content → Views). */
  views?: number;
  fetchedAt: string | null;
  source: FacebookPostMetricsSource | null;
  insights?: FacebookPostMetricsInsights;
}
export type LinkPointer = "detail" | "visual";
export interface FacebookPost {
  aiLayoutSuggestion?: LayoutId;
  layoutId?: LayoutId | null;
  role?: FacebookPostRole;
  /** The published version predates the image stored in this project. */
  publishedWithoutImage?: boolean;
  imageStyle?: import("../features/facebook-pages/lib/photoLayouts.js").Treatment;
  layoutVariant?: "RIGHT" | "BOTTOM";
  /** Kind of extra the link caption's pointer promises; compared on 24h clicks per reach. */
  linkPointer?: LinkPointer;
  /** Kind of story the post tells (contentFormats.ts), used to keep the Page varied. */
  contentFormat?: import("../features/facebook-pages/lib/contentFormats.js").ContentFormat;
  id: string;
  order: number;
  viaId: string;
  pageFolder: string;
  folderName: string;
  folderPath: string;
  caption: string;
  comment: string;
  blogTitle: string;
  blogSlug: string;
  blogMeta: string;
  blogBody: string;
  blogPublishedAt?: string;
  blogMarkedAt?: string;
  blogStatus: FacebookPostBlogStatus;
  blogUrl: string;
  blogNote: string;
  blogAssets: FacebookPostAsset[];
  contentKind: FacebookPostContentKind;
  imageText?: string;
  isAiImage?: boolean;
  imageSourceMode?: FacebookAiImageSourceMode;
  assets: FacebookPostAsset[];
  status: FacebookPostStatus;
  scheduledAt: string | null;
  postedAt: string | null;
  postUrl: string;
  notes: string;
  metrics: FacebookPostMetrics;
  linkHijackPlan?: FacebookPostLinkHijackPlan | null;
  commentReplySession?: FacebookPostCommentReplySession | null;
  createdAt: string;
  updatedAt: string;
}
export interface FacebookSyncOverdueResult {
  updatedCount: number;
  posts?: FacebookPost[];
}
export interface FacebookPostPatch {
  web?: WebOutcome;
  status?: FacebookPostStatus;
  scheduledAt?: string | null;
  postedAt?: string | null;
  postUrl?: string;
  notes?: string;
  metrics?: Partial<FacebookPostMetrics>;
  blogStatus?: FacebookPostBlogStatus;
  blogPublishedAt?: string;
  blogUrl?: string;
  blogNote?: string;
  commentReplySession?: FacebookPostCommentReplySession | null;
}
export interface FacebookPageMetaPatch {
  followersCount?: number;
  talkingAboutCount?: number;
  facebookPageUrl?: string;
  graphAccessToken?: string;
  clearGraphToken?: boolean;
}
export interface FacebookFetchPageFollowersResult {
  page: FacebookPage;
  followersCount: number;
  talkingAboutCount?: number;
  followersDelta?: number;
  resolvedPageUrl: string;
  source: "graph_api" | "scanner_chrome" | "public";
}
export type FacebookAiImageSourceMode =
  | "REAL_HD"
  | "AI_RESTORED_REAL"
  | "AI_EXTENDED_REAL"
  | "AI_GENERATED";
export type FacebookPostRoleCategory = "ENGAGEMENT" | "POST";
export type FacebookPostRole = "Q" | "C" | "V" | "E" | "S" | "N" | "G" | "I" | "J";
export const isFacebookPostRole = (value: unknown): value is FacebookPostRole => typeof value === "string" && /^[QCVESNGIJ]$/.test(value);
export type PageGrowthMode = "auto" | "launch" | "recovery" | "growth" | "traffic" | "steady" | "link_push";
export interface PageDevelopment {
  recoveryStart?: string;
  mode: PageGrowthMode;
  startDate?: string;
  day?: number;
  phase: number;
  summary: string;
  history: {date: string; mode: PageGrowthMode; total: number; links: number; engagement: number; topics: string[]}[];
  checkpoints: {hours: number; count: number; reactions: number | null; comments: number | null; shares: number | null}[];
}
export interface PageAnalysisOptions {
  showChrome?: boolean;
  mode?: PageGrowthMode;
  restartLaunch?: boolean;
  targetDate?: string;
  mix?: { total: number; engagement: number; links: number };
  newsHours?: 6 | 24 | 72 | 168;
  /** Detected Page topic (pageAudience). Selects the topic profile. */
  topic?: string;
}
export interface PageNewsSource {
  title: string;
  url: string;
  eventAt: string;
  publishedAt: string;
}
export interface FacebookAiMarketingSlotPlan {
  targetDate?: string;
  newsSource?: PageNewsSource;
  engagementFormat?: string;
  slotNumber: 1 | 2 | 3 | 4;
  strategy?: string;
  postCategory?: FacebookPostRoleCategory;
  postSequenceRole: string;
  timeVn: string;
  timeUtc: string;
  isLinkSlot: boolean;
  weaponCode: string;
  weaponTitle: string;
  imageSourceMode: FacebookAiImageSourceMode;
  photoCountSuggestion?: number;
  layoutId?: LayoutId;
  layoutReason?: string;
  photoSubject?: string;
  topicAndHookAngle: string;
  whyOrderAndTiming: string;
  visualDirection: string;
  captionDirection: string;
  curiosityGapHook?: string;
  debateClosingQuestion?: string;
  sampleEnglishCaption: string;
  firstCommentDirection: string;
  sampleFirstComment: string;
  sampleSecondComment?: string;
  webStyle?: string;
  webRulesText?: string;
  blogTopicAndAngle?: string;
  blogReadNextSuggestion?: string;
}
export interface FacebookAiMarketingPlan {
  recentDays?: Record<string,Omit<FacebookAiMarketingPlan,"recentDays">>;
  dayContext?: {goal:number; existing:number; reference:string; zone?:string};
  development?: PageDevelopment;
  analysisOptions?: PageAnalysisOptions;
  researchSummary?: string;
  weekly?: string; monthly?: string;
  generatedAt: string;
  providerModel: string;
  basedOnTrackedPosts: number;
  followersSnapshot: number;
  talkingAboutSnapshot: number;
  talkingAboutRatioPct?: number;
  avgLinkCtrPct?: number;
  linkRetentionPct?: number;
  dailyMixSummary?: string;
  dailyMixRationale?: string;
  executiveDiagnosis: string;
  conversionDiagnosis?: string;
  winningPatterns: string[];
  weaknessAndFixes: string[];
  linkStrategyDecision: string;
  freeTrafficHijackTip: string;
  orderStrategyRationale: string;
  slots: FacebookAiMarketingSlotPlan[];
  recentProposedTopics?: string[];
  productionBriefMarkdown: string;
}
export interface FacebookAnalysisProgress {
  stage: "preparing" | "news" | "plan" | "saving";
  total: 1 | 2;
}
export interface FacebookAiMarketingPlanStatusResult {
  progress?: FacebookAnalysisProgress;
  lastFailure?: import("../features/facebook-pages/lib/analysisFailure.js").AnalysisFailure | null;
  runId?: string;
  analyzing: boolean;
  startedAt: string | null;
}
export interface FacebookFetchPostMetricsResult {
  post: FacebookPost;
  source: "graph_api" | "scanner_chrome" | "public";
  warning?: string;
}
export type FacebookLinkHijackMode = "matched_existing" | "propose_new";
export interface FacebookMatchedExistingBlogInfo {
  postOrder: number;
  postFolder: string;
  codeLabel: string;
  blogTitle: string;
  blogSlug: string;
  blogUrl: string;
  blogStatus: FacebookPostBlogStatus;
  matchScorePct: number;
  matchReasonVi: string;
}
export interface FacebookProposedNewBlogInfo {
  proposedTitleEn: string;
  proposedSlug: string;
  webStyle?: string;
  aboveTheFoldHookVi: string;
  angleAndOutlineVi: string;
  productionPromptMarkdown: string;
}
export interface FacebookPostLinkHijackPlan {
  generatedAt: string;
  providerModel: string;
  rescannedBeforeAi: boolean;
  basedOnReactions: number;
  basedOnComments: number;
  recommendedMode: FacebookLinkHijackMode;
  postInsightSummaryVi: string;
  matchedBlog: FacebookMatchedExistingBlogInfo | null;
  matchedCommentTemplateEn: string;
  proposedNewBlog: FacebookProposedNewBlogInfo;
  proposedCommentTemplateEn: string;
}
export interface FacebookGeneratePostLinkHijackInput {
  showChrome?: boolean;
  postUrl?: string;
  rescanFirst?: boolean;
}
export interface FacebookGeneratePostLinkHijackResult {
  warning?: string;
  draftOnly?: boolean;
  post: FacebookPost;
  plan: FacebookPostLinkHijackPlan;
  rescanned: boolean;
  rescanSource?: "graph_api" | "scanner_chrome" | "public" | null;
}
export type FacebookMetricsScanRange = "3d" | "5d" | "7d" | "14d" | "30d" | "all";
export interface FacebookBatchFetchMetricsInput {
  range?: FacebookMetricsScanRange;
  onlyUnscanned?: boolean;
  postFolders?: string[];
  urlOverrides?: Record<string, string>;
}
export interface FacebookBatchFetchMetricsResult {
  loginRequired?: number;
  updatedCount: number;
  failedCount: number;
  skippedCount: number;
  matchedCount?: number;
  range?: FacebookMetricsScanRange;
  warning?: string;
}
export interface FacebookPaginationMeta {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}
export interface FacebookPaginatedResult<T> extends FacebookPaginationMeta {
  items: T[];
}
export interface FacebookViasGlobalSummary {
  totalVias: number;
  totalUniquePages: number;
  openSessions: number;
  withProxyCount: number;
}
export interface FacebookPaginatedViasResult extends FacebookPaginatedResult<FacebookViaProfile> {
  summary: FacebookViasGlobalSummary;
  allFilteredIds: string[];
  selectedVia: FacebookViaProfile | null;
}
export interface FacebookPageSummaryOption {
  folderName: string;
  name: string;
  username: string;
  postCount: number;
  blogCount: number;
}
export interface FacebookPaginatedPagesResult extends FacebookPaginatedResult<FacebookPage> {
  allPages: FacebookPageSummaryOption[];
  selectedPage: FacebookPage | null;
}
export interface FacebookPaginatedCatalogResult extends FacebookPaginatedResult<FacebookCatalogPage> {
  catalogTotalCount: number;
  allFilteredFolderNames: string[];
}
export interface FacebookPostSummaryOption {
  folderName: string;
  order: number;
  title: string;
  status: FacebookPostStatus;
  blogStatus: FacebookPostBlogStatus;
  scheduledAt: string | null;
  hasBlog?: boolean;
  blogTitle?: string;
}
export interface FacebookReorderPostInput {
  sourceFolder: string;
  targetOrder: number;
}
export interface FacebookReorderPostResult {
  mode: "swap" | "move";
  sourceOldOrder: number;
  sourceNewOrder: number;
  sourceOldFolder: string;
  sourceNewFolder: string;
  swappedFolder: string | null;
}
export interface FacebookDeletePostsResult {
  deletedCount: number;
  hardDelete: boolean;
  trashDir: string;
}
export interface FacebookPaginatedPostsResult extends FacebookPaginatedResult<FacebookPost> {
  allTotalCount: number;
  dateTotalCount: number;
  postedInDateCount: number;
  unpostedInDateCount: number;
  blogUploadedTotalCount: number;
  blogNotUploadedTotalCount: number;
  overdueCount: number;
  countsByDate: Record<string, number>;
  allFilteredFolderNames: string[];
  allItemsSummary: FacebookPostSummaryOption[];
}
export interface FacebookPostsQueryOptions {
  scope?: FacebookAssetScope;
  page?: number;
  pageSize?: number;
  dateFilter?: string;
  tzOffsetMinutes?: number;
  statusFilter?: string;
  blogFilter?: string;
  query?: string;
}
export interface FacebookViaWorkspaceState {
  selectedViaId: string | null;
  query: string;
  form: FacebookViaInput;
  editor: { id?: string; hasAccount?: boolean; hasProxy?: boolean } | null;
  importOpen: boolean;
  importText: string;
  importParentFolder: string;
  activeView: "pages" | "posts";
  activePageTab: FacebookPageDetailTab;
  selectedPageFolder: string | null;
}
export interface FacebookViaWorkspaceSnapshot {
  revision: number;
  state: FacebookViaWorkspaceState;
}
export interface FacebookWebWritingRules {
  title: string;
  intro: string;
  rulesText: string;
  updatedAt: string;
}
export interface FacebookWebWritingRulesInput {
  title?: string;
  intro?: string;
  rulesText: string;
}
export type FacebookCommentReplyTone = "auto" | "engage" | "concise" | "link";
export interface FacebookCommentReplyOption {
  replyEn: string;
  meaningVi: string;
}
export interface FacebookCommentReplyItem {
  fanComment: string;
  replies: FacebookCommentReplyOption[];
}
export interface FacebookPostCommentReplySession {
  commentsText: string;
  tone: FacebookCommentReplyTone;
  items: FacebookCommentReplyItem[];
  updatedAt: string;
}
export interface FacebookGenerateCommentReplyInput {
  commentsText: string;
  tone?: FacebookCommentReplyTone;
}
export interface FacebookGenerateCommentReplyResult {
  items: FacebookCommentReplyItem[];
  provider: string;
  model: string;
  session?: FacebookPostCommentReplySession;
  post?: FacebookPost;
}
