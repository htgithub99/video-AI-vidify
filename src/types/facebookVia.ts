export type FacebookViaSession = "closed" | "opening" | "open" | "closing";
export type FacebookPostStatus = "draft" | "scheduled" | "posted";
export type FacebookPostAssetKind = "cover" | "inline" | "post" | "video" | "other";
export type FacebookPostMediaType = "image" | "video";
export type FacebookPostContentKind = "photo" | "video";
export type FacebookPostBlogStatus = "uploaded" | "not_uploaded" | "unknown";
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
  notes: string;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string | null;
  session: FacebookViaSession;
  pageCount: number;
  excludedPageCount: number;
}
export interface FacebookViaDetail extends FacebookViaProfile, FacebookViaAccountFields {
  proxy: string;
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
export interface FacebookPage {
  viaId: string;
  folderName: string;
  folderPath: string;
  name: string;
  username: string;
  category: string;
  bio: string;
  websiteUrl: string;
  niche: string;
  postCount: number;
  hasBranding: boolean;
  avatarFile: string;
  coverFile: string;
}
export interface FacebookPostAsset {
  fileName: string;
  kind: FacebookPostAssetKind;
  mediaType: FacebookPostMediaType;
  sizeBytes: number;
}
export interface FacebookPost {
  id: string;
  viaId: string;
  pageFolder: string;
  folderName: string;
  folderPath: string;
  caption: string;
  comment: string;
  blogTitle: string;
  blogSlug: string;
  blogMeta: string;
  blogStatus: FacebookPostBlogStatus;
  blogUrl: string;
  blogNote: string;
  contentKind: FacebookPostContentKind;
  assets: FacebookPostAsset[];
  status: FacebookPostStatus;
  scheduledAt: string | null;
  postedAt: string | null;
  postUrl: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}
export interface FacebookSyncOverdueResult {
  updatedCount: number;
  posts?: FacebookPost[];
}
export interface FacebookPostPatch {
  status?: FacebookPostStatus;
  scheduledAt?: string | null;
  postedAt?: string | null;
  postUrl?: string;
  notes?: string;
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
  selectedPageFolder: string | null;
}
export interface FacebookViaWorkspaceSnapshot {
  revision: number;
  state: FacebookViaWorkspaceState;
}
