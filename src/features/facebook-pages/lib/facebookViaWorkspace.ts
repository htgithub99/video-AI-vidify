import { emptyFacebookViaForm, FB_VIA_DEFAULT_PAGES_ROOT, FB_VIA_UI, FB_VIA_WORKSPACE_MARKER } from "../../../constants/facebookVia.js";
import { SOURCE_TEXT_FUNCTION, SOURCE_TEXT_OBJECT, SOURCE_TEXT_STRING } from "../../../constants/sourceText.js";
import type { FacebookPageDetailTab, FacebookViaWorkspaceSnapshot, FacebookViaWorkspaceState } from "../../../types/facebookVia";
export const FB_VIA_WORKSPACE_MARKER_KEY = FB_VIA_WORKSPACE_MARKER;
export const FB_VIA_TYPE_FUNCTION = SOURCE_TEXT_FUNCTION;
const VALID_PAGE_TABS = new Set<FacebookPageDetailTab>([FB_VIA_UI.TAB_POSTS, FB_VIA_UI.TAB_BLOGS, FB_VIA_UI.TAB_STRATEGY, FB_VIA_UI.TAB_RULES, FB_VIA_UI.TAB_BRANDING, FB_VIA_UI.TAB_ADS]);
export const emptyFacebookViaWorkspace = (): FacebookViaWorkspaceState => ({ selectedViaId: null, query: "", form: emptyFacebookViaForm(), editor: null, importOpen: false, importText: "", importParentFolder: FB_VIA_DEFAULT_PAGES_ROOT, activeView: FB_VIA_UI.VIEW_PAGES, activePageTab: FB_VIA_UI.TAB_POSTS, selectedPageFolder: null });
export function restoreFacebookViaWorkspace(value: unknown): FacebookViaWorkspaceState {
  const fallback = emptyFacebookViaWorkspace();
  if (!value || typeof value !== SOURCE_TEXT_OBJECT) return fallback;
  const state = value as Partial<FacebookViaWorkspaceState>;
  const form = state.form && typeof state.form === SOURCE_TEXT_OBJECT ? state.form : fallback.form;
  const rawAssigned = Array.isArray(form.assignedPageFolders) ? form.assignedPageFolders.filter((item): item is string => typeof item === SOURCE_TEXT_STRING && Boolean(item.trim())) : [];
  const resolvedTab = typeof state.activePageTab === SOURCE_TEXT_STRING && VALID_PAGE_TABS.has(state.activePageTab as FacebookPageDetailTab) ? (state.activePageTab as FacebookPageDetailTab) : FB_VIA_UI.TAB_POSTS;
  return {
    selectedViaId: typeof state.selectedViaId === SOURCE_TEXT_STRING ? state.selectedViaId : null,
    query: typeof state.query === SOURCE_TEXT_STRING ? state.query : "",
    form: {
      label: typeof form.label === SOURCE_TEXT_STRING ? form.label : "",
      via: typeof form.via === SOURCE_TEXT_STRING ? form.via : "",
      proxy: typeof form.proxy === SOURCE_TEXT_STRING ? form.proxy : "",
      parentFolder: typeof form.parentFolder === SOURCE_TEXT_STRING && form.parentFolder.trim() ? form.parentFolder : FB_VIA_DEFAULT_PAGES_ROOT,
      assignedPageFolders: rawAssigned,
      notes: typeof form.notes === SOURCE_TEXT_STRING ? form.notes : "",
      clearAccount: form.clearAccount === true,
      clearProxy: form.clearProxy === true,
    },
    editor: state.editor && typeof state.editor === SOURCE_TEXT_OBJECT ? { ...(typeof state.editor.id === SOURCE_TEXT_STRING ? { id: state.editor.id } : {}), hasAccount: state.editor.hasAccount === true, hasProxy: state.editor.hasProxy === true } : null,
    importOpen: state.importOpen === true,
    importText: typeof state.importText === SOURCE_TEXT_STRING ? state.importText : "",
    importParentFolder: typeof state.importParentFolder === SOURCE_TEXT_STRING && state.importParentFolder.trim() ? state.importParentFolder : FB_VIA_DEFAULT_PAGES_ROOT,
    activeView: state.activeView === FB_VIA_UI.VIEW_POSTS ? FB_VIA_UI.VIEW_POSTS : FB_VIA_UI.VIEW_PAGES,
    activePageTab: resolvedTab,
    selectedPageFolder: typeof state.selectedPageFolder === SOURCE_TEXT_STRING ? state.selectedPageFolder : null,
  };
}
export function nextFacebookViaRevision(previous: number, now = Date.now()): number {
  return Math.max(previous + 1, now);
}
export function facebookViaWorkspaceNeedsRecovery(snapshot: FacebookViaWorkspaceSnapshot | null, expectedRevision: number): boolean {
  return expectedRevision > (snapshot?.revision || 0);
}
