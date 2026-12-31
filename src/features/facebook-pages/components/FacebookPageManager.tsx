import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ArrowUpRight, BookOpen, Check, CheckCircle2, Chrome, Clock, Copy, Download, FileText, FolderOpen, Globe2, Image as ImageIcon, KeyRound, Mail, Megaphone, Newspaper, Pencil, Plus, RefreshCw, Shield, ShieldCheck, Trash2, TrendingUp, Users } from "lucide-react";
import { ImagePreviewModal, type ImagePreviewState } from "../../../components/common/ImagePreviewModal.js";
import { LoadingIcon } from "../../../components/common/LoadingIcon.js";
import { PageReadyGate } from "../../../components/common/PageReadyGate.js";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import { StudioCanvas, StudioHeader, StudioInput, StudioPage, StudioSelect } from "../../../components/ui/Studio.js";
import { CLIPBOARD_FEEDBACK } from "../../../constants/clipboardFeedback.js";
import { emptyFacebookViaCredentials, emptyFacebookViaForm, FB_PAGE_TAB_STYLES as TS, FB_VIA_PAGINATION, FB_VIA_PARSER, FB_VIA_REFRESH_MS, FB_VIA_ROUTES, FB_VIA_STYLES as S, FB_VIA_TEXTS, FB_VIA_UI, type FbViaTextSet } from "../../../constants/facebookVia.js";
import { useClipboardFeedback } from "../../../hooks/useClipboardFeedback.js";
import type { Lang } from "../../../lib/lang.js";
import { lowSpecPollMs } from "../../../lib/lowSpecClient.js";
import { cn } from "../../../lib/utils.js";
import type { FacebookPage, FacebookPageDetailTab, FacebookPageSummaryOption, FacebookPaginatedPagesResult, FacebookPaginatedViasResult, FacebookPost, FacebookSyncOverdueResult, FacebookViaAccountFields, FacebookViaDetail, FacebookViaInput, FacebookViaOpenResult, FacebookViaProfile, FacebookViasGlobalSummary } from "../../../types/facebookVia";
import { getErrorMessage } from "../../../utils/errorUtils.js";
import { useFacebookViaWorkspace } from "../hooks/useFacebookViaWorkspace";
import { useLocalTabBarScroll } from "../hooks/useLocalTabBarScroll.js";
import { parseFacebookAccountVia, type FacebookViaImportRow } from "../lib/facebookViaParser";
import { facebookBrandingUrl, requestFacebookViaApi } from "../services/facebookViaApi";
import { isFacebookPageTabReady, prefetchFacebookPageTab, warmFacebookPageAllTabs } from "../services/facebookPagePrefetch.js";
import { FacebookAssignPagesModal } from "./FacebookAssignPagesModal.js";
import { FacebookCollapsibleChips, type FacebookChipEntry } from "./FacebookCollapsibleChips.js";
import { FacebookAdsTab, FacebookBlogsTab, FacebookBrandingTab, FacebookWritingRulesTab } from "./FacebookPageOverviewTabs.js";
import { FacebookPaginationBar } from "./FacebookPaginationBar.js";
import { FacebookPostPanel } from "./FacebookPostPanel.js";
import { FacebookStrategyTab } from "./FacebookStrategyTab.js";
import { FacebookViaBulkImportModal } from "./FacebookViaBulkImportModal.js";
import { FacebookViaFormModal } from "./FacebookViaFormModal.js";
const SessionPill = ({ session, t }: { session: FacebookViaProfile["session"]; t: FbViaTextSet }) => {
  if (session === FB_VIA_UI.SESSION_CLOSED) return <span className={S.SESSION_CLOSED_TEXT}>{t.closed}</span>;
  const label = session === FB_VIA_UI.SESSION_OPEN ? t.openSession : session === FB_VIA_UI.SESSION_OPENING ? t.opening : t.closing;
  const tone = session === FB_VIA_UI.SESSION_OPEN ? S.SESSION_OPEN_TONE : S.SESSION_BUSY_TONE;
  return (
    <span className={cn(S.SESSION_PILL_BASE, tone)}>
      <span className={cn(S.SESSION_DOT_BASE, session === FB_VIA_UI.SESSION_OPEN ? S.SESSION_DOT_OPEN : S.SESSION_DOT_BUSY)} />
      {label}
    </span>
  );
};
export default function FacebookPageManager({ currentLang = FB_VIA_UI.LANG_VI }: { currentLang?: Lang }) {
  const t = FB_VIA_TEXTS[currentLang === FB_VIA_UI.LANG_EN ? FB_VIA_UI.LANG_EN : FB_VIA_UI.LANG_VI];
  const [vias, setVias] = useState<FacebookViaProfile[]>([]);
  const [viaPage, setViaPage] = useState<number>(FB_VIA_PAGINATION.FIRST_PAGE);
  const [viaPageSize] = useState<number>(FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE);
  const [viaFilteredTotal, setViaFilteredTotal] = useState(0);
  const [allFilteredViaIds, setAllFilteredViaIds] = useState<string[]>([]);
  const [viaSummary, setViaSummary] = useState<FacebookViasGlobalSummary>({ totalVias: 0, totalUniquePages: 0, openSessions: 0, withProxyCount: 0 });
  const [activeSelectedVia, setActiveSelectedVia] = useState<FacebookViaProfile | null>(null);
  const knownViasMapRef = useRef<Map<string, FacebookViaProfile>>(new Map());
  const viaListScrollRef = useRef<HTMLDivElement | null>(null);
  const lastViasQueryKeyRef = useRef("");
  const [bootstrapped, setBootstrapped] = useState(false);
  const [detailPreparing, setDetailPreparing] = useState(false);
  const detailPrepareSeqRef = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletingPages, setDeletingPages] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assigningPages, setAssigningPages] = useState(false);
  const [syncingViaOverdue, setSyncingViaOverdue] = useState(false);
  const [syncViaCutoffLabel, setSyncViaCutoffLabel] = useState("");
  const [formError, setFormError] = useState("");
  const [importError, setImportError] = useState("");
  const [pending, setPending] = useState<Record<string, string>>({});
  const [checkedViaIds, setCheckedViaIds] = useState<string[]>([]);
  const [deleteTargets, setDeleteTargets] = useState<FacebookViaProfile[]>([]);
  const [checkedPageFolders, setCheckedPageFolders] = useState<string[]>([]);
  const [deletePageTargets, setDeletePageTargets] = useState<FacebookPageSummaryOption[]>([]);
  const [pickingFolder, setPickingFolder] = useState(false);
  const [pages, setPages] = useState<FacebookPage[]>([]);
  const [pagesPage, setPagesPage] = useState<number>(FB_VIA_PAGINATION.FIRST_PAGE);
  const [pagesPageSize, setPagesPageSize] = useState<number>(FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE);
  const [pagesTotal, setPagesTotal] = useState(0);
  const [allViaPages, setAllViaPages] = useState<FacebookPageSummaryOption[]>([]);
  const [activeSelectedPage, setActiveSelectedPage] = useState<FacebookPage | null>(null);
  const pagesScrollRef = useRef<HTMLDivElement | null>(null);
  const [loadedPagesKey, setLoadedPagesKey] = useState("");
  const [pagesLoading, setPagesLoading] = useState(false);
  const [pagesError, setPagesError] = useState("");
  const pagesCacheRef = useRef<Map<string, FacebookPaginatedPagesResult>>(new Map());
  const syncAdsCount = useCallback((viaId: string, folder: string, count: number) => {
    const sync = (page: FacebookPage) =>
      page.viaId === viaId && page.folderName === folder && page.adsCount !== count ? { ...page, adsCount: count } : page;
    const syncList = (items: FacebookPage[]) => items.some(p => p.viaId === viaId && p.folderName === folder && p.adsCount !== count)
      ? items.map(sync) : items;
    setPages(syncList);
    setActiveSelectedPage(page => page && sync(page));
    pagesCacheRef.current.forEach((cached, key) => {
      const items = syncList(cached.items);
      const selectedPage = cached.selectedPage && sync(cached.selectedPage);
      if (items !== cached.items || selectedPage !== cached.selectedPage) {
        pagesCacheRef.current.set(key, { ...cached, items, selectedPage });
      }
    });
  }, []);
  const prefetchedPageKeysRef = useRef<Set<string>>(new Set());
  const pagesLoadSeqRef = useRef(0);
  const [previewImage, setPreviewImage] = useState<ImagePreviewState | null>(null);
  const [blogJumpRequest, setBlogJumpRequest] = useState<{ query: string; nonce: number } | null>(null);
  const openImagePreview = useCallback((url: string, galleryUrls?: readonly string[]) => {
    setPreviewImage({ url, urls: galleryUrls });
  }, []);
  const clearBlogJumpRequest = useCallback(() => setBlogJumpRequest(null), []);
  const [credentials, setCredentials] = useState<FacebookViaAccountFields>(emptyFacebookViaCredentials);
  const [detailLoading, setDetailLoading] = useState(false);
  const locks = useRef(new Set<string>());
  const mounted = useRef(false);
  const bootstrapStarted = useRef(false);
  const refreshSequence = useRef(0);
  const detailSequence = useRef(0);
  const { copiedKey, copyText } = useClipboardFeedback({ duration: CLIPBOARD_FEEDBACK.SHORT_DURATION_MS, language: currentLang });
  const { workspace, update, ready: workspaceReady, status: draftStatus, recoveryError, recover, retrySave } = useFacebookViaWorkspace();
  const { selectedViaId, query, form, editor, importOpen, importText, importParentFolder, activeView, activePageTab, selectedPageFolder } = workspace;
  const setSelectedViaId = useCallback((value: string | null | ((id: string | null) => string | null)) => update(FB_VIA_UI.KEY_SELECTED_VIA, value), [update]);
  const setQuery = (value: string) => {
    setViaPage(FB_VIA_PAGINATION.FIRST_PAGE);
    update(FB_VIA_UI.KEY_QUERY, value);
    viaListScrollRef.current?.scrollTo({ top: 0 });
  };
  const setForm = useCallback((value: FacebookViaInput | ((current: FacebookViaInput) => FacebookViaInput)) => update(FB_VIA_UI.KEY_FORM, value), [update]);
  const setEditor = (value: typeof editor) => update(FB_VIA_UI.KEY_EDITOR, value);
  const setImportOpen = (value: boolean) => update(FB_VIA_UI.KEY_IMPORT_OPEN, value);
  const setImportText = (value: string) => update(FB_VIA_UI.KEY_IMPORT_TEXT, value);
  const setImportParentFolder = (value: string) => update(FB_VIA_UI.KEY_IMPORT_FOLDER, value);
  const setActiveView = useCallback((value: "pages" | "posts") => update(FB_VIA_UI.KEY_ACTIVE_VIEW, value), [update]);
  const setActivePageTab = useCallback((value: FacebookPageDetailTab) => update(FB_VIA_UI.KEY_ACTIVE_PAGE_TAB, value), [update]);
  const setSelectedPageFolder = useCallback((value: string | null) => update(FB_VIA_UI.KEY_SELECTED_PAGE, value), [update]);
  const selectedViaIdRef = useRef(selectedViaId);
  selectedViaIdRef.current = selectedViaId;
  const selectedPageFolderRef = useRef(selectedPageFolder);
  selectedPageFolderRef.current = selectedPageFolder;
  const applyViasPayload = useCallback((data: FacebookPaginatedViasResult) => {
    data.items.forEach((item) => knownViasMapRef.current.set(item.id, item));
    if (data.selectedVia) knownViasMapRef.current.set(data.selectedVia.id, data.selectedVia);
    setVias(data.items);
    setViaFilteredTotal(data.totalCount);
    setAllFilteredViaIds(data.allFilteredIds);
    setViaSummary(data.summary);
    setActiveSelectedVia(data.selectedVia);
    setViaPage((prev) => (prev === data.page ? prev : data.page));
  }, []);
  const applyPagesPayload = useCallback((targetKey: string, data: FacebookPaginatedPagesResult) => {
    pagesCacheRef.current.set(targetKey, data);
    prefetchedPageKeysRef.current.add(targetKey);
    setPages(data.items);
    setPagesTotal(data.totalCount);
    setAllViaPages(data.allPages);
    setActiveSelectedPage(data.selectedPage);
    setPagesPage((prev) => (prev === data.page ? prev : data.page));
    setLoadedPagesKey(targetKey);
  }, []);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const refresh = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    const data = await requestFacebookViaApi<FacebookPaginatedViasResult>(FB_VIA_ROUTES.viasPaginated(viaPage, viaPageSize, query, selectedViaIdRef.current));
    if (!mounted.current || sequence !== refreshSequence.current) return;
    lastViasQueryKeyRef.current = `${data.page}-${data.pageSize}-${query}`;
    applyViasPayload(data);
    if (workspaceReady && (data.selectedVia?.id || null) !== selectedViaIdRef.current) {
      setSelectedViaId(data.selectedVia?.id || null);
    }
    setLoadError("");
  }, [viaPage, viaPageSize, query, workspaceReady, applyViasPayload, setSelectedViaId]);
  useEffect(() => {
    if (!workspaceReady || bootstrapStarted.current) return;
    bootstrapStarted.current = true;
    let completed = false;
    let postBootWarmTimer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      try {
        const viasData = await requestFacebookViaApi<FacebookPaginatedViasResult>(FB_VIA_ROUTES.viasPaginated(FB_VIA_PAGINATION.FIRST_PAGE, viaPageSize, query, selectedViaId));
        if (!mounted.current) {
          bootstrapStarted.current = false;
          return;
        }
        const resolvedVia = viasData.selectedVia || viasData.items[0] || null;
        let initialPagesData: FacebookPaginatedPagesResult | null = null;
        let initialPagesKey = "";
        let initialPagesError = "";
        if (resolvedVia && resolvedVia.parentFolder) {
          try {
            initialPagesData = await requestFacebookViaApi<FacebookPaginatedPagesResult>(FB_VIA_ROUTES.pagesPaginated(resolvedVia.id, FB_VIA_PAGINATION.FIRST_PAGE, pagesPageSize, selectedPageFolder));
            initialPagesKey = FB_VIA_UI.viaPaginatedPagesCacheKey(resolvedVia.id, resolvedVia.parentFolder, resolvedVia.assignedPageFolders, initialPagesData.page, initialPagesData.pageSize);
          } catch (error) {
            initialPagesError = getErrorMessage(error, t.loadError);
          }
        }
        if (!mounted.current) {
          bootstrapStarted.current = false;
          return;
        }
        const canRestorePosts = Boolean(resolvedVia && activeView === FB_VIA_UI.VIEW_POSTS && selectedPageFolder && initialPagesData?.allPages.some((page) => page.folderName === selectedPageFolder));
        if (canRestorePosts && resolvedVia && selectedPageFolder) {
          await prefetchFacebookPageTab(resolvedVia.id, selectedPageFolder, activePageTab);
          const warmViaId = resolvedVia.id;
          const warmFolder = selectedPageFolder;
          postBootWarmTimer = setTimeout(() => {
            if (mounted.current) warmFacebookPageAllTabs(warmViaId, warmFolder);
          }, 250);
        } else if (!canRestorePosts && activeView === FB_VIA_UI.VIEW_POSTS) {
          setActiveView(FB_VIA_UI.VIEW_PAGES);
          setSelectedPageFolder(null);
        }
        lastViasQueryKeyRef.current = `${viasData.page}-${viasData.pageSize}-${query}`;
        applyViasPayload(viasData);
        if ((resolvedVia?.id || null) !== selectedViaId) {
          setSelectedViaId(resolvedVia?.id || null);
        }
        if (initialPagesData && initialPagesKey) {
          applyPagesPayload(initialPagesKey, initialPagesData);
        } else {
          setPages([]);
          setPagesTotal(0);
          setAllViaPages([]);
          setActiveSelectedPage(null);
          setLoadedPagesKey(initialPagesKey);
        }
        setPagesError(initialPagesError);
        setLoadError("");
        completed = true;
      } catch {
        if (mounted.current) {
          setLoadError(t.loadError);
          completed = true;
        } else {
          bootstrapStarted.current = false;
        }
      } finally {
        if (mounted.current) {
          completed = true;
          setBootstrapped(true);
        } else if (!completed) {
          bootstrapStarted.current = false;
        }
      }
    })();
    return () => {
      if (postBootWarmTimer) clearTimeout(postBootWarmTimer);
    };
  }, [workspaceReady, selectedViaId, viaPageSize, pagesPageSize, query, activeView, activePageTab, selectedPageFolder, applyViasPayload, applyPagesPayload, setSelectedViaId, setActiveView, setSelectedPageFolder, t.loadError]);
  useEffect(() => {
    if (!bootstrapped) return;
    const activeQueryKey = `${viaPage}-${viaPageSize}-${query}`;
    if (lastViasQueryKeyRef.current === activeQueryKey) return;
    lastViasQueryKeyRef.current = activeQueryKey;
    refresh().catch(() => {
      if (mounted.current) setLoadError(t.loadError);
    });
  }, [bootstrapped, viaPage, viaPageSize, query, refresh, t.loadError]);
  useEffect(() => {
    if (!bootstrapped) return;
    const timer = setInterval(() => {
      if (document.visibilityState === FB_VIA_UI.VISIBLE) {
        refresh().catch(() => {
          if (mounted.current) setLoadError(t.loadError);
        });
      }
    }, lowSpecPollMs(FB_VIA_REFRESH_MS));
    return () => clearInterval(timer);
  }, [bootstrapped, refresh, t.loadError]);
  useEffect(() => {
    if (!bootstrapped || !vias.length) return;
    vias.forEach((via) => {
      if (!via.parentFolder) return;
      const cacheKey = FB_VIA_UI.viaPaginatedPagesCacheKey(via.id, via.parentFolder, via.assignedPageFolders, FB_VIA_PAGINATION.FIRST_PAGE, FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE);
      if (pagesCacheRef.current.has(cacheKey) || prefetchedPageKeysRef.current.has(cacheKey)) return;
      prefetchedPageKeysRef.current.add(cacheKey);
      void requestFacebookViaApi<FacebookPaginatedPagesResult>(FB_VIA_ROUTES.pagesPaginated(via.id, FB_VIA_PAGINATION.FIRST_PAGE, FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE))
        .then((data) => {
          pagesCacheRef.current.set(cacheKey, data);
        })
        .catch(() => {
          prefetchedPageKeysRef.current.delete(cacheKey);
        });
    });
  }, [bootstrapped, vias]);
  const selectedVia = vias.find((via) => via.id === selectedViaId) || activeSelectedVia || vias[0] || null;
  const selectedViaKey = selectedVia?.id || "";
  const selectedViaFolder = selectedVia?.parentFolder || "";
  const selectedViaAssigned = selectedVia?.assignedPageFolders ?? [];
  const activePagesKey = selectedViaKey && selectedViaFolder ? FB_VIA_UI.viaPaginatedPagesCacheKey(selectedViaKey, selectedViaFolder, selectedViaAssigned, pagesPage, pagesPageSize) : "";
  const loadPages = useCallback(
    async (viaId: string, folder?: string, assigned: readonly string[] = [], targetPage = pagesPage, targetPageSize = pagesPageSize, background = false) => {
      const requestedKey = folder ? FB_VIA_UI.viaPaginatedPagesCacheKey(viaId, folder, assigned, targetPage, targetPageSize) : viaId;
      const seq = ++pagesLoadSeqRef.current;
      if (!background) setPagesLoading(true);
      setPagesError("");
      try {
        const data = await requestFacebookViaApi<FacebookPaginatedPagesResult>(FB_VIA_ROUTES.pagesPaginated(viaId, targetPage, targetPageSize, selectedPageFolderRef.current));
        const resolvedKey = folder ? FB_VIA_UI.viaPaginatedPagesCacheKey(viaId, folder, assigned, data.page, data.pageSize) : viaId;
        pagesCacheRef.current.set(requestedKey, data);
        pagesCacheRef.current.set(resolvedKey, data);
        prefetchedPageKeysRef.current.add(requestedKey);
        prefetchedPageKeysRef.current.add(resolvedKey);
        if (mounted.current && seq === pagesLoadSeqRef.current) {
          applyPagesPayload(resolvedKey, data);
        }
      } catch (error) {
        if (mounted.current && seq === pagesLoadSeqRef.current && !background) {
          setPagesError(getErrorMessage(error, t.loadError));
          setLoadedPagesKey(requestedKey);
        }
      } finally {
        if (mounted.current && seq === pagesLoadSeqRef.current) setPagesLoading(false);
      }
    },
    [pagesPage, pagesPageSize, applyPagesPayload, t.loadError],
  );
  useEffect(() => {
    if (!bootstrapped) return;
    if (!selectedViaKey || !selectedViaFolder) {
      pagesLoadSeqRef.current++;
      setPages([]);
      setPagesTotal(0);
      setAllViaPages([]);
      setActiveSelectedPage(null);
      setPagesError("");
      setLoadedPagesKey("");
      setPagesLoading(false);
      return;
    }
    if (loadedPagesKey === activePagesKey) return;
    const cached = pagesCacheRef.current.get(activePagesKey);
    if (cached) {
      applyPagesPayload(activePagesKey, cached);
      setPagesError("");
      setPagesLoading(false);
      void loadPages(selectedViaKey, selectedViaFolder, selectedViaAssigned, pagesPage, pagesPageSize, true);
      return;
    }
    void loadPages(selectedViaKey, selectedViaFolder, selectedViaAssigned, pagesPage, pagesPageSize);
  }, [bootstrapped, selectedViaKey, selectedViaFolder, selectedViaAssigned, pagesPage, pagesPageSize, activePagesKey, loadedPagesKey, applyPagesPayload, loadPages]);
  useEffect(() => {
    if (!bootstrapped || !selectedViaKey || !selectedViaFolder || !selectedPageFolder) return;
    const existsInSlice = pages.some((page) => page.folderName === selectedPageFolder);
    if (existsInSlice || activeSelectedPage?.folderName === selectedPageFolder) return;
    void loadPages(selectedViaKey, selectedViaFolder, selectedViaAssigned, pagesPage, pagesPageSize, true);
  }, [bootstrapped, selectedViaKey, selectedViaFolder, selectedViaAssigned, selectedPageFolder, pages, activeSelectedPage, pagesPage, pagesPageSize, loadPages]);
  const editingViaId = editor?.id || null;
  useEffect(() => {
    if (!workspaceReady) return;
    if (!editingViaId) {
      setDetailLoading(false);
      if (editor !== null && form.via.includes(FB_VIA_PARSER.PIPE)) {
        const parsed = parseFacebookAccountVia(form.via);
        setCredentials({ uid: parsed.uid, password: parsed.password, twoFactor: parsed.twoFactor, email: parsed.email, emailPassword: parsed.emailPassword, secondaryMail: parsed.secondaryMail, cookie: parsed.cookie, userAgent: parsed.userAgent });
      }
      return;
    }
    const seq = ++detailSequence.current;
    setDetailLoading(true);
    void (async () => {
      try {
        const detail = await requestFacebookViaApi<FacebookViaDetail>(FB_VIA_ROUTES.item(editingViaId));
        if (!mounted.current || seq !== detailSequence.current) return;
        setCredentials({ uid: detail.uid, password: detail.password, twoFactor: detail.twoFactor, email: detail.email, emailPassword: detail.emailPassword, secondaryMail: detail.secondaryMail, cookie: detail.cookie, userAgent: detail.userAgent });
        setForm((current) => ({ ...current, label: current.label || detail.label, proxy: detail.proxy, parentFolder: current.parentFolder || detail.parentFolder, assignedPageFolders: detail.assignedPageFolders, notes: current.notes || detail.notes, via: "", clearAccount: false, clearProxy: false }));
        if (detail.warning) toast.warning(detail.warning);
      } catch (error) {
        if (mounted.current && seq === detailSequence.current) setFormError(getErrorMessage(error, t.loadError));
      } finally {
        if (mounted.current && seq === detailSequence.current) setDetailLoading(false);
      }
    })();
  }, [workspaceReady, editingViaId, t.loadError, setForm]);
  const openCreate = () => {
    detailSequence.current++;
    setDetailLoading(false);
    setCredentials(emptyFacebookViaCredentials());
    setForm(emptyFacebookViaForm());
    setFormError("");
    setEditor({});
  };
  const openEdit = (via: FacebookViaProfile) => {
    setCredentials({ ...emptyFacebookViaCredentials(), uid: via.uid, email: via.email, secondaryMail: via.secondaryMailLabel });
    setForm({ label: via.label, via: "", proxy: via.proxyLabel, parentFolder: via.parentFolder, assignedPageFolders: via.assignedPageFolders, notes: via.notes });
    setFormError("");
    setDetailLoading(true);
    setEditor({ id: via.id, hasAccount: via.hasAccount, hasProxy: via.hasProxy });
  };
  const closeForm = () => {
    if (saving) return;
    detailSequence.current++;
    setDetailLoading(false);
    setEditor(null);
    setCredentials(emptyFacebookViaCredentials());
    setForm(emptyFacebookViaForm());
    setFormError("");
  };
  const patchForm = useCallback((patch: Partial<FacebookViaInput>) => setForm((current) => ({ ...current, ...patch })), [setForm]);
  const patchCredentials = useCallback((patch: Partial<FacebookViaAccountFields>) => setCredentials((current) => ({ ...current, ...patch })), []);
  const pickFolder = async () => {
    setPickingFolder(true);
    try {
      const folderPath = await requestFacebookViaApi<string>(FB_VIA_ROUTES.PICK_FOLDER, FB_VIA_ROUTES.METHOD_POST, {});
      if (folderPath) patchForm({ parentFolder: folderPath });
    } catch (error) {
      toast.error(getErrorMessage(error, t.loadError));
    } finally {
      setPickingFolder(false);
    }
  };
  const openBulkImport = () => {
    setImportError("");
    if (!importParentFolder && selectedVia?.parentFolder) {
      setImportParentFolder(selectedVia.parentFolder);
    }
    setImportOpen(true);
  };
  const closeBulkImport = () => {
    if (importing) return;
    setImportOpen(false);
    setImportText("");
    setImportError("");
  };
  const pickBulkFolder = async () => {
    setPickingFolder(true);
    try {
      const folderPath = await requestFacebookViaApi<string>(FB_VIA_ROUTES.PICK_FOLDER, FB_VIA_ROUTES.METHOD_POST, {});
      if (folderPath) setImportParentFolder(folderPath);
    } catch (error) {
      toast.error(getErrorMessage(error, t.loadError));
    } finally {
      setPickingFolder(false);
    }
  };
  const syncViasAndActivePages = useCallback(
    async (preferredViaId: string | null) => {
      const sequence = ++refreshSequence.current;
      const nextViasData = await requestFacebookViaApi<FacebookPaginatedViasResult>(FB_VIA_ROUTES.viasPaginated(viaPage, viaPageSize, query, preferredViaId));
      const resolvedVia = nextViasData.selectedVia || nextViasData.items[0] || null;
      let nextPagesData: FacebookPaginatedPagesResult | null = null;
      let nextPagesKey = "";
      let nextPagesError = "";
      if (resolvedVia && resolvedVia.parentFolder) {
        try {
          nextPagesData = await requestFacebookViaApi<FacebookPaginatedPagesResult>(FB_VIA_ROUTES.pagesPaginated(resolvedVia.id, pagesPage, pagesPageSize, selectedPageFolderRef.current));
          nextPagesKey = FB_VIA_UI.viaPaginatedPagesCacheKey(resolvedVia.id, resolvedVia.parentFolder, resolvedVia.assignedPageFolders, nextPagesData.page, nextPagesData.pageSize);
        } catch (error) {
          nextPagesError = getErrorMessage(error, t.loadError);
        }
      }
      if (!mounted.current || sequence !== refreshSequence.current) return;
      pagesLoadSeqRef.current++;
      lastViasQueryKeyRef.current = `${nextViasData.page}-${nextViasData.pageSize}-${query}`;
      applyViasPayload(nextViasData);
      setSelectedViaId(resolvedVia?.id || null);
      if (nextPagesData && nextPagesKey) {
        applyPagesPayload(nextPagesKey, nextPagesData);
      } else {
        setPages([]);
        setPagesTotal(0);
        setAllViaPages([]);
        setActiveSelectedPage(null);
        setLoadedPagesKey(nextPagesKey);
      }
      setPagesError(nextPagesError);
      setPagesLoading(false);
      setLoadError("");
    },
    [viaPage, viaPageSize, query, pagesPage, pagesPageSize, applyViasPayload, applyPagesPayload, setSelectedViaId, t.loadError],
  );
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || detailLoading) return;
    setFormError("");
    if (!form.label.trim()) {
      setFormError(t.required);
      return;
    }
    const payload: FacebookViaInput = { ...form, uid: credentials.uid, password: credentials.password, twoFactor: credentials.twoFactor, email: credentials.email, emailPassword: credentials.emailPassword, secondaryMail: credentials.secondaryMail, cookie: credentials.cookie, userAgent: credentials.userAgent, clearAccount: false, clearProxy: false };
    setSaving(true);
    try {
      const saved = editor?.id ? await requestFacebookViaApi<FacebookViaProfile>(FB_VIA_ROUTES.item(editor.id), FB_VIA_ROUTES.METHOD_PUT, payload) : await requestFacebookViaApi<FacebookViaProfile>(FB_VIA_ROUTES.ROOT, FB_VIA_ROUTES.METHOD_POST, payload);
      await syncViasAndActivePages(saved.id);
      detailSequence.current++;
      setEditor(null);
      setCredentials(emptyFacebookViaCredentials());
      setForm(emptyFacebookViaForm());
      toast.success(t.saved);
    } catch (error) {
      setFormError(getErrorMessage(error, t.loadError));
    } finally {
      if (mounted.current) setSaving(false);
    }
  };
  const submitBulkImport = async (rows: FacebookViaImportRow[]) => {
    if (importing) return;
    const validInputs = rows.map((row) => row.input).filter((item): item is FacebookViaInput => Boolean(item));
    if (!validInputs.length) return;
    setImportError("");
    setImporting(true);
    try {
      const imported = await requestFacebookViaApi<FacebookViaProfile[]>(FB_VIA_ROUTES.IMPORT, FB_VIA_ROUTES.METHOD_POST, { vias: validInputs });
      await syncViasAndActivePages(imported[0]?.id || selectedViaId);
      if (mounted.current) {
        setImportOpen(false);
        setImportText("");
        toast.success(t.imported);
      }
    } catch (error) {
      if (mounted.current) setImportError(getErrorMessage(error, t.loadError));
    } finally {
      if (mounted.current) setImporting(false);
    }
  };
  const run = async (id: string, operation: string, task: () => Promise<void>) => {
    const lockKey = FB_VIA_UI.viaChipCopyKey(id, operation);
    if (locks.current.has(lockKey)) return;
    locks.current.add(lockKey);
    setPending((state) => ({ ...state, [id]: operation }));
    try {
      await task();
    } catch (error) {
      if (mounted.current) toast.error(getErrorMessage(error, t.loadError));
    } finally {
      await refresh().catch(() => undefined);
      locks.current.delete(lockKey);
      if (mounted.current) {
        setPending((state) => {
          if (state[id] !== operation) return state;
          const next = { ...state };
          delete next[id];
          return next;
        });
      }
    }
  };
  const openSession = (via: FacebookViaProfile, injectCookie = false) =>
    run(via.id, injectCookie ? FB_VIA_UI.OP_INJECT_COOKIE : FB_VIA_UI.OP_OPEN, async () => {
      const result = await requestFacebookViaApi<FacebookViaOpenResult>(FB_VIA_ROUTES.open(via.id), FB_VIA_ROUTES.METHOD_POST, { injectCookie });
      toast.success(result.cookieInjected ? t.cookieInjectedToast : t.opened);
      if (result.warning) toast.warning(result.warning);
    });
  const closeSession = (via: FacebookViaProfile) =>
    run(via.id, FB_VIA_UI.OP_CLOSE, async () => {
      await requestFacebookViaApi(FB_VIA_ROUTES.close(via.id), FB_VIA_ROUTES.METHOD_POST);
      toast.success(t.sessionClosed);
    });
  useEffect(() => {
    if (!bootstrapped || query.trim()) return;
    const validIds = new Set(allFilteredViaIds);
    setCheckedViaIds((current) => (current.every((id) => validIds.has(id)) ? current : current.filter((id) => validIds.has(id))));
  }, [bootstrapped, query, allFilteredViaIds]);
  useEffect(() => {
    setCheckedPageFolders([]);
    setDeletePageTargets([]);
  }, [selectedViaKey]);
  useEffect(() => {
    if (!allViaPages.length && pagesLoading) return;
    const validFolders = new Set(allViaPages.map((page) => page.folderName));
    setCheckedPageFolders((current) => (current.every((folder) => validFolders.has(folder)) ? current : current.filter((folder) => validFolders.has(folder))));
  }, [allViaPages, pagesLoading]);
  const checkedSet = useMemo(() => new Set(checkedViaIds), [checkedViaIds]);
  const checkedPageSet = useMemo(() => new Set(checkedPageFolders), [checkedPageFolders]);
  const checkedPages = useMemo(() => allViaPages.filter((page) => checkedPageSet.has(page.folderName)), [allViaPages, checkedPageSet]);
  const allPagesChecked = allViaPages.length > 0 && allViaPages.every((page) => checkedPageSet.has(page.folderName));
  const toggleCheckPage = (folderName: string) => {
    setCheckedPageFolders((current) => (current.includes(folderName) ? current.filter((item) => item !== folderName) : [...current, folderName]));
  };
  const toggleSelectAllPages = () => {
    if (!allViaPages.length) return;
    setCheckedPageFolders(allPagesChecked ? [] : allViaPages.map((page) => page.folderName));
  };
  const closeDeletePagesModal = () => {
    if (deletingPages) return;
    setDeletePageTargets([]);
  };
  const confirmDeletePages = async () => {
    if (!selectedVia || !deletePageTargets.length || deletingPages) return;
    const pageFolders = deletePageTargets.map((page) => page.folderName);
    const removedSet = new Set(pageFolders);
    setDeletingPages(true);
    try {
      await requestFacebookViaApi<FacebookPage[]>(FB_VIA_ROUTES.pagesBulkDelete(selectedVia.id), FB_VIA_ROUTES.METHOD_POST, { pageFolders });
      if (selectedPageFolder && removedSet.has(selectedPageFolder)) {
        setActiveView(FB_VIA_UI.VIEW_PAGES);
        setSelectedPageFolder(null);
      }
      await syncViasAndActivePages(selectedVia.id);
      if (mounted.current) {
        setCheckedPageFolders((current) => current.filter((folder) => !removedSet.has(folder)));
        setDeletePageTargets([]);
        toast.success(pageFolders.length > 1 ? t.pagesDeleted : t.pageDeleted);
      }
    } catch (error) {
      if (mounted.current) toast.error(getErrorMessage(error, t.loadError));
    } finally {
      if (mounted.current) setDeletingPages(false);
    }
  };
  const handleSaveAssignedPages = async (pageFolders: string[]) => {
    if (!selectedVia || assigningPages) return;
    setAssigningPages(true);
    try {
      await requestFacebookViaApi<FacebookPage[]>(FB_VIA_ROUTES.pagesAssign(selectedVia.id), FB_VIA_ROUTES.METHOD_PUT, { pageFolders, parentFolder: selectedVia.parentFolder });
      const keepSet = new Set(pageFolders);
      if (selectedPageFolder && !keepSet.has(selectedPageFolder)) {
        setActiveView(FB_VIA_UI.VIEW_PAGES);
        setSelectedPageFolder(null);
      }
      await syncViasAndActivePages(selectedVia.id);
      if (mounted.current) {
        setAssignModalOpen(false);
        toast.success(t.assignSavedToast);
      }
    } catch (error) {
      if (mounted.current) toast.error(getErrorMessage(error, t.loadError));
    } finally {
      if (mounted.current) setAssigningPages(false);
    }
  };
  const openSyncViaOverdueModal = () => {
    setSyncViaCutoffLabel(FB_VIA_UI.formatNowCutoff());
  };
  const closeSyncViaOverdueModal = () => {
    if (syncingViaOverdue) return;
    setSyncViaCutoffLabel("");
  };
  const handleSyncViaOverdue = async () => {
    if (!selectedVia || syncingViaOverdue || isPagesFetching) return;
    setSyncingViaOverdue(true);
    try {
      const result = await requestFacebookViaApi<FacebookSyncOverdueResult>(FB_VIA_ROUTES.syncOverdueViaPosts(selectedVia.id), FB_VIA_ROUTES.METHOD_POST, {});
      if (mounted.current) {
        setSyncViaCutoffLabel("");
        toast.success(result.updatedCount > 0 ? FB_VIA_UI.syncOverdueDoneLabel(result.updatedCount, t.syncOverdueDoneSuffix) : t.syncOverdueNone);
      }
    } catch (error) {
      if (mounted.current) toast.error(getErrorMessage(error, t.loadError));
    } finally {
      if (mounted.current) setSyncingViaOverdue(false);
    }
  };
  const openBulkDeleteVias = async () => {
    if (!checkedViaIds.length || deleting) return;
    const hasUnknown = checkedViaIds.some((id) => !knownViasMapRef.current.has(id));
    if (hasUnknown) {
      try {
        const allProfiles = await requestFacebookViaApi<FacebookViaProfile[]>();
        allProfiles.forEach((profile) => knownViasMapRef.current.set(profile.id, profile));
      } catch (error) {
        if (mounted.current) toast.error(getErrorMessage(error, t.loadError));
        return;
      }
    }
    const targets = checkedViaIds.map((id) => knownViasMapRef.current.get(id)).filter((item): item is FacebookViaProfile => Boolean(item));
    if (targets.length) setDeleteTargets(targets);
  };
  const toggleCheckVia = (viaId: string) => {
    setCheckedViaIds((current) => (current.includes(viaId) ? current.filter((id) => id !== viaId) : [...current, viaId]));
  };
  const closeDeleteModal = () => {
    if (deleting) return;
    setDeleteTargets([]);
  };
  const confirmDelete = async () => {
    if (!deleteTargets.length || deleting) return;
    const ids = deleteTargets.map((item) => item.id);
    const deletedSet = new Set(ids);
    setDeleting(true);
    setPending((state) => ({ ...state, ...Object.fromEntries(ids.map((id) => [id, FB_VIA_UI.OP_DELETE])) }));
    try {
      await requestFacebookViaApi(FB_VIA_ROUTES.BULK_DELETE, FB_VIA_ROUTES.METHOD_POST, { ids });
      const preferredNextId = selectedViaId && !deletedSet.has(selectedViaId) ? selectedViaId : null;
      if (selectedViaId && deletedSet.has(selectedViaId)) {
        setActiveView(FB_VIA_UI.VIEW_PAGES);
        setSelectedPageFolder(null);
      }
      await syncViasAndActivePages(preferredNextId);
      if (mounted.current) {
        setCheckedViaIds((current) => current.filter((id) => !deletedSet.has(id)));
        setDeleteTargets([]);
        toast.success(ids.length > 1 ? t.deletedMany : t.deleted);
      }
    } catch (error) {
      if (mounted.current) toast.error(getErrorMessage(error, t.loadError));
    } finally {
      if (mounted.current) {
        setDeleting(false);
        setPending((state) => {
          const next = { ...state };
          ids.forEach((id) => {
            if (next[id] === FB_VIA_UI.OP_DELETE) delete next[id];
          });
          return next;
        });
      }
    }
  };
  const copy = (text: string, key: string) => void copyText(text, key, t.copied);
  const copyPageInfo = (page: FacebookPage) => {
    const pageHandle = FB_VIA_UI.resolvePageHandle(page.username, page.name);
    const lines = [page.name, pageHandle, page.category, page.bio, page.websiteUrl, page.niche].filter(Boolean);
    copy(lines.join("\n"), FB_VIA_UI.pageInfoCopyKey(page.folderName));
  };
  const allFilteredChecked = allFilteredViaIds.length > 0 && allFilteredViaIds.every((id) => checkedSet.has(id));
  const toggleSelectAllFiltered = () => {
    if (!allFilteredViaIds.length) return;
    const filteredSet = new Set(allFilteredViaIds);
    if (allFilteredChecked) {
      setCheckedViaIds((current) => current.filter((id) => !filteredSet.has(id)));
      return;
    }
    setCheckedViaIds((current) => Array.from(new Set([...current, ...allFilteredViaIds])));
  };
  const navigateToPageDetailTab = useCallback(
    (viaId: string, targetFolder: string, targetTab: FacebookPageDetailTab, commit: () => void) => {
      warmFacebookPageAllTabs(viaId, targetFolder);
      if (isFacebookPageTabReady(viaId, targetFolder, targetTab)) {
        detailPrepareSeqRef.current++;
        setDetailPreparing(false);
        commit();
        return;
      }
      const seq = ++detailPrepareSeqRef.current;
      setDetailPreparing(true);
      void prefetchFacebookPageTab(viaId, targetFolder, targetTab).finally(() => {
        if (!mounted.current || seq !== detailPrepareSeqRef.current) return;
        commit();
        setDetailPreparing(false);
      });
    },
    [],
  );
  const openPosts = (page: FacebookPage) => {
    const applyOpen = () => {
      setBlogJumpRequest(null);
      setActiveSelectedPage(page);
      setSelectedPageFolder(page.folderName);
      setActivePageTab(FB_VIA_UI.TAB_POSTS);
      setActiveView(FB_VIA_UI.VIEW_POSTS);
    };
    if (!selectedVia) {
      applyOpen();
      return;
    }
    navigateToPageDetailTab(selectedVia.id, page.folderName, FB_VIA_UI.TAB_POSTS, applyOpen);
  };
  const backToPages = () => {
    detailPrepareSeqRef.current++;
    setDetailPreparing(false);
    setBlogJumpRequest(null);
    setActiveView(FB_VIA_UI.VIEW_PAGES);
    setSelectedPageFolder(null);
  };
  const handleOpenPostInWebTab = useCallback(
    (post: FacebookPost) => {
      const codeQuery = FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, post.order, post.folderName);
      const applyJump = () => {
        setBlogJumpRequest({ query: codeQuery, nonce: Date.now() });
        setActivePageTab(FB_VIA_UI.TAB_BLOGS);
      };
      navigateToPageDetailTab(post.viaId, post.pageFolder, FB_VIA_UI.TAB_BLOGS, applyJump);
    },
    [t.postUnitPrefix, setActivePageTab, navigateToPageDetailTab],
  );
  const handleSelectVia = useCallback(
    (via: FacebookViaProfile) => {
      knownViasMapRef.current.set(via.id, via);
      setActiveSelectedVia(via);
      setPagesPage(FB_VIA_PAGINATION.FIRST_PAGE);
      pagesScrollRef.current?.scrollTo({ top: 0 });
      const nextKey = via.parentFolder ? FB_VIA_UI.viaPaginatedPagesCacheKey(via.id, via.parentFolder, via.assignedPageFolders, FB_VIA_PAGINATION.FIRST_PAGE, pagesPageSize) : "";
      if (!via.parentFolder) {
        pagesLoadSeqRef.current++;
        setPages([]);
        setPagesTotal(0);
        setAllViaPages([]);
        setActiveSelectedPage(null);
        setPagesError("");
        setLoadedPagesKey("");
        setPagesLoading(false);
      } else {
        const cached = pagesCacheRef.current.get(nextKey);
        if (cached) {
          applyPagesPayload(nextKey, cached);
          setPagesError("");
          setPagesLoading(false);
          void loadPages(via.id, via.parentFolder, via.assignedPageFolders, FB_VIA_PAGINATION.FIRST_PAGE, pagesPageSize, true);
        } else if (loadedPagesKey !== nextKey) {
          setPages([]);
          setPagesTotal(via.pageCount);
          setAllViaPages([]);
          setActiveSelectedPage(null);
          setPagesError("");
          setPagesLoading(true);
        }
      }
      setSelectedViaId(via.id);
      setActiveView(FB_VIA_UI.VIEW_PAGES);
      setSelectedPageFolder(null);
    },
    [loadedPagesKey, pagesPageSize, applyPagesPayload, loadPages, setSelectedViaId, setActiveView, setSelectedPageFolder],
  );
  const selectedPage = pages.find((page) => page.folderName === selectedPageFolder) || (activeSelectedPage?.folderName === selectedPageFolder ? activeSelectedPage : null);
  const isDeletingVia = selectedVia ? pending[selectedVia.id] === FB_VIA_UI.OP_DELETE : false;
  const isPostsView = Boolean(selectedVia && activeView === FB_VIA_UI.VIEW_POSTS && selectedPageFolder);
  const { trackRef: pageTabsScrollRef, revealTabElement: revealPageTabElement } = useLocalTabBarScroll(
    `${selectedVia?.id ?? ""}:${selectedPageFolder ?? ""}:${activePageTab}`,
  );
  const isPagesFetching = pagesLoading || Boolean(activePagesKey && loadedPagesKey !== activePagesKey);
  const displayPageCount = activePagesKey && loadedPagesKey === activePagesKey ? pagesTotal : (selectedVia?.pageCount ?? 0);
  const handleManualRefresh = () => {
    if (refreshing) return;
    setRefreshing(true);
    refresh()
      .catch(() => {
        if (mounted.current) setLoadError(t.loadError);
      })
      .finally(() => {
        if (mounted.current) setRefreshing(false);
      });
  };
  if (!workspaceReady || !bootstrapped || detailPreparing) {
    if (recoveryError) {
      return (
        <StudioPage className={S.RECOVERING_PAGE}>
          <p role={FB_VIA_UI.ROLE_ALERT} className={S.RECOVERING_ERROR}>
            {t.recoveryError}
          </p>
          <Button variant={FB_VIA_UI.UNSTYLED} className={S.BTN} title={t.retry} onClick={() => void recover()}>
            <span className={S.TRUNCATE}>{t.retry}</span>
          </Button>
        </StudioPage>
      );
    }
    return <PageReadyGate pageId="fb-pages" ready={false}>{null}</PageReadyGate>;
  }
  const renderChromeButton = (via: FacebookViaProfile) => {
    const chromeBusy = Boolean(pending[via.id]) || via.session === FB_VIA_UI.SESSION_OPENING || via.session === FB_VIA_UI.SESSION_CLOSING;
    const injecting = pending[via.id] === FB_VIA_UI.OP_INJECT_COOKIE;
    return (
      <>
        {via.session === FB_VIA_UI.SESSION_OPEN ? (
          <Button variant={FB_VIA_UI.UNSTYLED} title={pending[via.id] === FB_VIA_UI.OP_CLOSE ? t.working : t.close} className={cn(S.BTN, S.BTN_DANGER, S.BTN_OPEN_TOP)} disabled={chromeBusy} onClick={() => void closeSession(via)}>
            {pending[via.id] === FB_VIA_UI.OP_CLOSE ? <LoadingIcon className={S.ICON_4_SPIN} /> : <Chrome className={S.ICON_4} />}
            <span className={S.TRUNCATE}>{pending[via.id] === FB_VIA_UI.OP_CLOSE ? t.working : t.close}</span>
          </Button>
        ) : (
          <Button variant={FB_VIA_UI.UNSTYLED} title={pending[via.id] === FB_VIA_UI.OP_OPEN ? t.working : t.open} className={cn(S.BTN, S.BTN_PRIMARY, S.BTN_OPEN_TOP)} disabled={chromeBusy} onClick={() => void openSession(via, false)}>
            {pending[via.id] === FB_VIA_UI.OP_OPEN ? <LoadingIcon className={S.ICON_4_SPIN_WHITE} /> : <Chrome className={S.ICON_4} />}
            <span className={S.TRUNCATE}>{pending[via.id] === FB_VIA_UI.OP_OPEN ? t.working : t.open}</span>
            {pending[via.id] !== FB_VIA_UI.OP_OPEN && <ArrowUpRight className={S.ICON_3_5_ML} />}
          </Button>
        )}
        {via.hasCookie && (
          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.openInjectCookieTitle} className={cn(S.BTN, S.BTN_COOKIE, S.BTN_OPEN_TOP)} disabled={chromeBusy} onClick={() => void openSession(via, true)}>
            {injecting ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <KeyRound className={S.ICON_3_5_AMBER} />}
            <span className={S.TRUNCATE}>{injecting ? t.working : t.openInjectCookie}</span>
          </Button>
        )}
      </>
    );
  };
  const stats = [
    { label: t.totalVia, value: viaSummary.totalVias, icon: Users, color: S.STAT_PURPLE_TEXT, bg: S.STAT_PURPLE_BG },
    { label: t.totalPage, value: viaSummary.totalUniquePages, icon: Globe2, color: S.STAT_PINK_TEXT, bg: S.STAT_PINK_BG },
    { label: t.sessions, value: viaSummary.openSessions, icon: Chrome, color: S.STAT_CYAN_TEXT, bg: S.STAT_CYAN_BG, pulse: true },
    { label: t.withProxy, value: viaSummary.withProxyCount, icon: Shield, color: S.STAT_EMERALD_TEXT, bg: S.STAT_EMERALD_BG },
  ];
  const metricItems: FacebookChipEntry[] = stats.map((item) => ({
    key: item.label,
    node: (
      <span className={cn(S.HEADER_METRIC_PILL, item.bg, item.color)}>
        <item.icon className={S.ICON_3_5} />
        <span>{FB_VIA_UI.withColon(item.label)}</span>
        <span className={S.HEADER_METRIC_VALUE}>{item.value}</span>
        {item.pulse && item.value > 0 && <span className={S.HEADER_METRIC_PULSE} />}
      </span>
    ),
  }));
  const selectedAvatarUrl = selectedVia && selectedPageFolder && selectedPage?.avatarFile ? facebookBrandingUrl(selectedVia.id, selectedPageFolder, selectedPage.avatarFile) : "";
  return (
    <StudioPage className={S.PAGE_ROOT}>
      <StudioCanvas className={S.CANVAS_ROOT}>
        <StudioHeader
          icon={Users}
          title={t.title}
          badge={t.badge}
          className={S.HEADER_COMPACT}
          actions={
            <div className={S.HEADER_ACTIONS}>
              <FacebookCollapsibleChips t={t} className={S.HEADER_METRICS_BAR} expandedClassName={S.HEADER_METRICS_BAR_EXPANDED} items={metricItems} />
              <Button variant={FB_VIA_UI.UNSTYLED} title={t.add} className={cn(S.BTN, S.BTN_PRIMARY, S.BTN_ADD_HEADER)} onClick={openCreate}>
                <Plus className={S.ICON_4} />
                <span className={S.TRUNCATE}>{t.add}</span>
              </Button>
              <Button variant={FB_VIA_UI.UNSTYLED} title={t.import} className={cn(S.BTN, S.BTN_ADD_HEADER, importOpen && S.BTN_ACTIVE)} onClick={openBulkImport}>
                <Download className={S.ICON_4_PURPLE} />
                <span className={S.TRUNCATE}>{t.import}</span>
              </Button>
              <Button variant={FB_VIA_UI.UNSTYLED} className={cn(S.BTN, S.BTN_HEADER_ICON)} aria-label={t.refresh} title={t.refresh} disabled={refreshing} onClick={handleManualRefresh}>
                {refreshing ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <RefreshCw className={S.ICON_3_5} />}
              </Button>
            </div>
          }
        />
        <FacebookCollapsibleChips t={t} className={S.HEADER_METRICS_STRIP} expandedClassName={S.HEADER_METRICS_STRIP_EXPANDED} items={metricItems} />
        {loadError && (
          <div role={FB_VIA_UI.ROLE_ALERT} className={S.ALERT_BOX}>
            <span>{loadError}</span>
            <Button variant={FB_VIA_UI.UNSTYLED} className={S.BTN} title={t.retry} onClick={() => refresh().catch(() => setLoadError(t.loadError))}>
              <span className={S.TRUNCATE}>{t.retry}</span>
            </Button>
          </div>
        )}
        {draftStatus === FB_VIA_UI.DRAFT_ERROR && (
          <div role={FB_VIA_UI.ROLE_ALERT} className={S.ALERT_BOX}>
            <span>{t.draftError}</span>
            <Button variant={FB_VIA_UI.UNSTYLED} className={S.BTN} title={t.retry} onClick={() => void retrySave()}>
              <span className={S.TRUNCATE}>{t.retry}</span>
            </Button>
          </div>
        )}
        {isPostsView && selectedVia && selectedPageFolder ? (
          <section className={cn(S.PANEL, S.POSTS_FULL_SECTION)}>
            <div className={S.POSTS_VIEW_WRAP}>
              <div className={S.POSTS_TOP_BAR}>
                <div className={S.POSTS_TOP_LEFT}>
                  <Button variant={FB_VIA_UI.UNSTYLED} className={cn(S.BTN, "shrink-0")} title={t.backToPages} onClick={backToPages}>
                    <span className="whitespace-nowrap">{t.backToPages}</span>
                  </Button>
                  <div className={cn(S.POSTS_PAGE_AVATAR, selectedAvatarUrl && S.ZOOMABLE)} title={selectedAvatarUrl ? t.zoomImage : undefined} onClick={selectedAvatarUrl ? () => openImagePreview(selectedAvatarUrl) : undefined}>
                    {selectedAvatarUrl ? (
                      <img src={selectedAvatarUrl} alt="" className={cn(S.AVATAR_IMG, S.ZOOMABLE)} loading={FB_VIA_UI.LAZY} />
                    ) : (
                      <div className={S.AVATAR_FALLBACK}>
                        <Newspaper className={S.ICON_4_PINK_SHRINK} />
                      </div>
                    )}
                  </div>
                  {allViaPages.length > 1 ? (
                    <StudioSelect
                      aria-label={t.switchPageAria}
                      value={selectedPageFolder}
                      onChange={(event) => {
                        const nextFolder = event.target.value;
                        navigateToPageDetailTab(selectedVia.id, nextFolder, activePageTab, () => {
                          setSelectedPageFolder(nextFolder);
                        });
                      }}
                      className={S.POSTS_PAGE_SELECT}
                    >
                      {allViaPages.map((page) => (
                        <option key={page.folderName} value={page.folderName}>
                          {page.name}
                        </option>
                      ))}
                    </StudioSelect>
                  ) : (
                    <span className={S.POSTS_PAGE_NAME}>{selectedPage?.name || selectedPageFolder}</span>
                  )}
                  <div className={TS.TAB_GROUP_SHELL}>
                    <div ref={pageTabsScrollRef} className={TS.TAB_GROUP}>
                      {(
                        [
                          { key: FB_VIA_UI.TAB_POSTS, label: t.tabPosts, icon: Newspaper, count: selectedPage?.postCount },
                          { key: FB_VIA_UI.TAB_BLOGS, label: t.tabBlogs, icon: BookOpen, count: selectedPage?.blogCount },
                          { key: FB_VIA_UI.TAB_STRATEGY, label: t.tabStrategy, icon: TrendingUp, count: undefined },
                          { key: FB_VIA_UI.TAB_RULES, label: t.tabWritingRules, icon: ShieldCheck, count: undefined },
                          { key: FB_VIA_UI.TAB_BRANDING, label: t.tabBranding, icon: Globe2, count: undefined },
                          { key: FB_VIA_UI.TAB_ADS, label: t.tabAds, icon: Megaphone, count: selectedPage?.adsCount },
                        ] as const
                      ).map((tab) => {
                        const active = activePageTab === tab.key;
                        const tabTitle = tab.count !== undefined ? FB_VIA_UI.filterCountLabel(tab.label, tab.count) : tab.label;
                        return (
                          <Button
                            key={tab.key}
                            variant={FB_VIA_UI.UNSTYLED}
                            type={FB_VIA_UI.TYPE_BUTTON}
                            aria-pressed={active}
                            title={tabTitle}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={(event) => {
                              revealPageTabElement(event.currentTarget);
                              navigateToPageDetailTab(selectedVia.id, selectedPageFolder, tab.key, () => {
                                if (tab.key !== FB_VIA_UI.TAB_BLOGS) setBlogJumpRequest(null);
                                setActivePageTab(tab.key);
                              });
                            }}
                            className={cn(TS.TAB_BTN, active ? TS.TAB_ACTIVE : TS.TAB_IDLE)}>
                            <tab.icon className={S.ICON_3_5_SHRINK} />
                            <span className={S.TRUNCATE}>{tab.label}</span>
                            {tab.count !== undefined && <span className={TS.TAB_COUNT}>{FB_VIA_UI.filterCount(tab.count)}</span>}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <div className={S.POSTS_TOP_RIGHT}>{renderChromeButton(selectedVia)}</div>
              </div>
              <div className={S.POSTS_BODY_WRAP}>
                {activePageTab === FB_VIA_UI.TAB_BLOGS ? (
                  <FacebookBlogsTab
                    viaId={selectedVia.id}
                    pageFolder={selectedPageFolder}
                    pageName={selectedPage?.name || selectedPageFolder}
                    schedule={selectedPage?.schedule}
                    jumpSearchRequest={blogJumpRequest}
                    currentLang={currentLang}
                    t={t}
                    onPreviewImage={openImagePreview}
                    onConsumeJumpSearch={clearBlogJumpRequest}
                    onCountsChanged={() => void loadPages(selectedVia.id, selectedVia.parentFolder, selectedVia.assignedPageFolders, pagesPage, pagesPageSize, true)}
                  />
                ) : activePageTab === FB_VIA_UI.TAB_STRATEGY && selectedPage ? (
                  <FacebookStrategyTab
                    key={JSON.stringify([selectedVia.id, selectedPage.folderName])}
                    viaId={selectedVia.id}
                    page={selectedPage}
                    currentLang={currentLang}
                    t={t}
                    onPageUpdated={(updatedPage) => {
                      setPages((prev) => prev.map((item) => (item.folderName === updatedPage.folderName ? updatedPage : item)));
                      setActiveSelectedPage((prev) => (prev?.folderName === updatedPage.folderName ? updatedPage : prev));
                      pagesCacheRef.current.forEach((cached, key) => {
                        const belongsToVia =
                          cached.selectedPage?.viaId === updatedPage.viaId ||
                          cached.items.some((item) => item.viaId === updatedPage.viaId);
                        if (!belongsToVia) return;
                        pagesCacheRef.current.set(key, {
                          ...cached,
                          items: cached.items.map((item) => (item.folderName === updatedPage.folderName ? updatedPage : item)),
                          selectedPage: cached.selectedPage?.folderName === updatedPage.folderName ? updatedPage : cached.selectedPage,
                        });
                      });
                    }}
                  />
                ) : activePageTab === FB_VIA_UI.TAB_RULES ? (
                  <FacebookWritingRulesTab currentLang={currentLang} t={t} />
                ) : activePageTab === FB_VIA_UI.TAB_BRANDING && selectedPage ? (
                  <FacebookBrandingTab viaId={selectedVia.id} page={selectedPage} currentLang={currentLang} t={t} onPreviewImage={openImagePreview} />
                ) : activePageTab === FB_VIA_UI.TAB_ADS ? (
                  <FacebookAdsTab key={JSON.stringify([selectedVia.id, selectedPageFolder])} viaId={selectedVia.id} pageFolder={selectedPageFolder} pageName={selectedPage?.name || selectedPageFolder} currentLang={currentLang} t={t} onPreviewImage={openImagePreview} onCountChange={syncAdsCount} />
                ) : (
                  <FacebookPostPanel
                    viaId={selectedVia.id}
                    pageFolder={selectedPageFolder}
                    pageName={selectedPage?.name || selectedPageFolder}
                    pageUsername={selectedPage?.username}
                    selectedPage={selectedPage ?? undefined}
                    pageNiche={selectedPage?.niche}
                    pageBio={selectedPage?.bio}
                    avatarUrl={selectedAvatarUrl}
                    schedule={selectedPage?.schedule}
                    currentLang={currentLang}
                    onPreviewImage={openImagePreview}
                    onOpenInWebTab={handleOpenPostInWebTab}
                    onCountsChanged={() => void loadPages(selectedVia.id, selectedVia.parentFolder, selectedVia.assignedPageFolders, pagesPage, pagesPageSize, true)}
                  />
                )}
              </div>
            </div>
          </section>
        ) : (
          <div className={S.MAIN_GRID}>
            <section className={cn(S.PANEL, S.SIDEBAR_SECTION)}>
              <div className={S.SIDEBAR_HEAD}>
                <div className={S.SIDEBAR_HEAD_LEFT}>
                  <h2 className={S.SIDEBAR_TITLE}>
                    <Users className={S.ICON_3_5_PURPLE} />
                    <span>{t.viaList}</span>
                  </h2>
                  <span className={S.COUNT_PILL}>{viaFilteredTotal}</span>
                </div>
                {allFilteredViaIds.length > 0 && (
                  <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} aria-pressed={allFilteredChecked} title={allFilteredChecked ? t.clearSelection : t.selectAll} className={cn(S.SIDEBAR_SELECT_ALL_BTN, allFilteredChecked && S.BTN_ACTIVE)} onMouseDown={(event) => event.preventDefault()} onClick={toggleSelectAllFiltered}>
                    <span className={S.TRUNCATE}>{allFilteredChecked ? t.clearSelection : t.selectAll}</span>
                  </Button>
                )}
              </div>
              <div className={S.RELATIVE}>
                <StudioInput aria-label={t.search} placeholder={t.search} value={query} onChange={(event) => setQuery(event.target.value)} className={S.CONTROL} deferred />
              </div>
              {checkedViaIds.length > 0 && (
                <div className={S.BULK_SELECT_BAR}>
                  <span className={S.BULK_SELECT_COUNT}>{FB_VIA_UI.selectedCountLabel(t.selectedCount, checkedViaIds.length)}</span>
                  <div className={S.BULK_SELECT_ACTIONS}>
                    <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.clearSelection} className={S.BULK_CLEAR_BTN} disabled={deleting} onMouseDown={(event) => event.preventDefault()} onClick={() => setCheckedViaIds([])}>
                      <span className={S.TRUNCATE}>{t.clearSelection}</span>
                    </Button>
                    <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={FB_VIA_UI.deleteCountLabel(t.remove, checkedViaIds.length)} className={S.BULK_DELETE_BTN} disabled={deleting} onMouseDown={(event) => event.preventDefault()} onClick={() => void openBulkDeleteVias()}>
                      <Trash2 className={S.ICON_3} />
                      <span className={S.TRUNCATE}>{FB_VIA_UI.deleteCountLabel(t.remove, checkedViaIds.length)}</span>
                    </Button>
                  </div>
                </div>
              )}
              <div ref={viaListScrollRef} className={cn(S.VIA_LIST_SCROLL, !vias.length && "!flex !flex-col")}>
                {vias.map((via) => {
                  const isSelected = via.id === selectedViaId;
                  const isChecked = checkedSet.has(via.id);
                  const viaDeleting = pending[via.id] === FB_VIA_UI.OP_DELETE;
                  const createdShort = FB_VIA_UI.formatViaTimestamp(via.createdAt, false);
                  const createdFull = FB_VIA_UI.formatViaTimestamp(via.createdAt, true);
                  const viaMetaItems = (
                    [
                      {
                        key: FB_VIA_UI.CHIP_KEY_PAGES,
                        node: (
                          <span className={S.INLINE_META}>
                            <Globe2 className={S.ICON_3_PINK} />
                            <span>
                              {via.pageCount} {t.pageCount}
                            </span>
                          </span>
                        ),
                      },
                      via.hasCookie
                        ? {
                            key: FB_VIA_UI.CHIP_KEY_COOKIE,
                            node: (
                              <span className={S.INLINE_COOKIE}>
                                <KeyRound className={S.ICON_3} />
                                <span>{FB_VIA_UI.COOKIE_TAG}</span>
                              </span>
                            ),
                          }
                        : null,
                      via.hasTwoFactor
                        ? {
                            key: FB_VIA_UI.CHIP_KEY_2FA,
                            node: (
                              <span className={S.INLINE_2FA}>
                                <ShieldCheck className={S.ICON_3} />
                                <span>{FB_VIA_UI.TWO_FA_TAG}</span>
                              </span>
                            ),
                          }
                        : null,
                      via.hasSecondaryMail
                        ? {
                            key: FB_VIA_UI.CHIP_KEY_SUBMAIL,
                            node: (
                              <span className={S.INLINE_SUBMAIL}>
                                <Mail className={S.ICON_3} />
                                <span>{FB_VIA_UI.SUB_MAIL_TAG}</span>
                              </span>
                            ),
                          }
                        : null,
                      via.hasProxy
                        ? {
                            key: FB_VIA_UI.CHIP_KEY_PROXY,
                            node: (
                              <span className={S.INLINE_PROXY}>
                                <Shield className={S.ICON_3} />
                                <span>{FB_VIA_UI.PROXY_TAG}</span>
                              </span>
                            ),
                          }
                        : null,
                      createdShort
                        ? {
                            key: FB_VIA_UI.CHIP_KEY_CREATED,
                            node: (
                              <span className={S.INLINE_CREATED_AT} title={FB_VIA_UI.specChip(t.createdAtLabel, createdFull)}>
                                <Clock className={S.ICON_3_SLATE} />
                                <span className={S.TRUNCATE}>{createdShort}</span>
                              </span>
                            ),
                          }
                        : null,
                    ] as Array<FacebookChipEntry | null>
                  ).filter((entry): entry is FacebookChipEntry => Boolean(entry));
                  return (
                    <div key={via.id} onClick={() => handleSelectVia(via)} className={cn(S.VIA_ITEM_BASE, isSelected ? S.VIA_ITEM_ACTIVE : isChecked ? S.VIA_ITEM_CHECKED : S.VIA_ITEM_IDLE)}>
                      <div className={S.VIA_ITEM_ROW}>
                        <div className={S.VIA_ITEM_TITLE_LEFT}>
                          <Button
                            variant={FB_VIA_UI.UNSTYLED}
                            type={FB_VIA_UI.TYPE_BUTTON}
                            role={FB_VIA_UI.ROLE_CHECKBOX}
                            aria-checked={isChecked}
                            aria-label={t.selectViaAria}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleCheckVia(via.id);
                            }}
                            className={cn(S.VIA_CHECKBOX_BASE, isChecked ? S.VIA_CHECKBOX_ON : S.VIA_CHECKBOX_OFF)}>
                            {isChecked ? <Check className={S.ICON_3} /> : null}
                          </Button>
                          <span className={cn(S.VIA_ITEM_NAME, isSelected ? S.VIA_ITEM_NAME_ACTIVE : S.VIA_ITEM_NAME_IDLE)}>{via.label}</span>
                        </div>
                        <SessionPill session={via.session} t={t} />
                      </div>
                      <span className={S.VIA_ITEM_SUB} title={via.email || via.uidMasked || via.parentFolder || undefined}>
                        {via.email || via.uidMasked || via.parentFolder || FB_VIA_UI.DASH}
                      </span>
                      <FacebookCollapsibleChips
                        items={viaMetaItems}
                        t={t}
                        compact
                        stopPropagation
                        wrapperClassName={S.VIA_ITEM_META_WRAP}
                        className={S.VIA_ITEM_META_LINE}
                        primaryGroupClassName={S.VIA_ITEM_META_PRIMARY}
                        overflowRowClassName={S.VIA_ITEM_META_OVERFLOW}
                        trailing={
                          <Button
                            variant={FB_VIA_UI.UNSTYLED}
                            type={FB_VIA_UI.TYPE_BUTTON}
                            title={t.remove}
                            aria-label={t.remove}
                            disabled={viaDeleting || deleting}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={(event) => {
                              event.stopPropagation();
                              setDeleteTargets([via]);
                            }}
                            className={S.VIA_ITEM_DELETE_BTN}>
                            {viaDeleting ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <Trash2 className={S.ICON_3} />}
                          </Button>
                        }
                      />
                    </div>
                  );
                })}
                {!vias.length && (
                  <div className={S.EMPTY_SIDEBAR}>
                    <Users className={S.ICON_9_EMPTY} />
                    <p className={S.TEXT_EMPTY_TITLE}>{viaSummary.totalVias > 0 ? t.noMatch : t.empty}</p>
                    <p className={S.TEXT_EMPTY_HINT}>{viaSummary.totalVias > 0 ? "" : t.emptyHint}</p>
                    {viaSummary.totalVias === 0 && (
                      <div className={S.EMPTY_ACTIONS_ROW}>
                        <Button variant={FB_VIA_UI.UNSTYLED} title={t.quickAdd} className={cn(S.BTN, S.BTN_PRIMARY)} onClick={openCreate}>
                          <Plus className={S.ICON_3_5} />
                          <span className={S.TRUNCATE}>{t.quickAdd}</span>
                        </Button>
                        <Button variant={FB_VIA_UI.UNSTYLED} title={t.import} className={S.BTN} onClick={openBulkImport}>
                          <Download className={S.ICON_3_5_PURPLE} />
                          <span className={S.TRUNCATE}>{t.import}</span>
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <FacebookPaginationBar
                page={viaPage}
                pageSize={viaPageSize}
                totalCount={viaFilteredTotal}
                t={t}
                compact
                onPageChange={(nextPage) => {
                  setViaPage(nextPage);
                  viaListScrollRef.current?.scrollTo({ top: 0 });
                }}
              />
            </section>
            <section className={cn(S.PANEL, S.DETAIL_SECTION)}>
              {!selectedVia ? (
                <div className={S.HUB_WRAP}>
                  <div className={S.HUB_GLOW} />
                  <div className={S.SPACE_Y_5}>
                    <div className={S.HUB_HEADER_ROW}>
                      <div className={S.HUB_ICON}>
                        <Users className={S.ICON_5} />
                      </div>
                      <div>
                        <h2 className={S.HUB_TITLE}>{t.hubTitle}</h2>
                        <p className={S.HUB_DESC}>{t.hubDesc}</p>
                      </div>
                    </div>
                    <div className={S.HUB_STEPS}>
                      {[
                        { icon: Plus, color: S.STAT_PURPLE_TEXT, title: t.step1Title, desc: t.step1Desc },
                        { icon: Chrome, color: S.STAT_CYAN_TEXT, title: t.step2Title, desc: t.step2Desc },
                        { icon: Newspaper, color: S.STAT_PINK_TEXT, title: t.step3Title, desc: t.step3Desc },
                      ].map((step) => (
                        <div key={step.title} className={S.HUB_STEP_CARD}>
                          <div className={cn(S.HUB_STEP_HEAD, step.color)}>
                            <step.icon className={S.ICON_3_5} />
                            <span>{step.title}</span>
                          </div>
                          <p className={S.HUB_STEP_DESC}>{step.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className={cn(S.HUB_FOOTER, S.FLEX_ITEMS_CENTER_GAP_2_MIN_W_0)}>
                    <Button variant={FB_VIA_UI.UNSTYLED} title={t.quickAdd} className={cn(S.BTN, S.BTN_PRIMARY, S.BTN_PX_4_PY_2)} onClick={openCreate}>
                      <Plus className={S.ICON_4} />
                      <span className={S.TRUNCATE}>{t.quickAdd}</span>
                    </Button>
                    <Button variant={FB_VIA_UI.UNSTYLED} title={t.import} className={cn(S.BTN, S.BTN_PX_4_PY_2)} onClick={openBulkImport}>
                      <Download className={S.ICON_4_PURPLE} />
                      <span className={S.TRUNCATE}>{t.import}</span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className={S.VIA_DETAIL_WRAP}>
                  <div className={S.VIA_FIXED_TOP}>
                    <div className={S.VIA_TOP_HEAD}>
                      <div className={S.MIN_W_0_FLEX_1}>
                        <div className={S.VIA_TOP_BADGE_ROW}>
                          <h2 className={S.VIA_TOP_TITLE} title={selectedVia.label}>
                            {selectedVia.label}
                          </h2>
                          <SessionPill session={selectedVia.session} t={t} />
                        </div>
                      </div>
                      <div className={S.VIA_TOP_ACTIONS}>
                        {renderChromeButton(selectedVia)}
                        <Button variant={FB_VIA_UI.UNSTYLED} className={cn(S.BTN, editor?.id === selectedVia.id && S.BTN_ACTIVE)} disabled={isDeletingVia} onClick={() => openEdit(selectedVia)} title={t.edit}>
                          <Pencil className={S.ICON_3_5} />
                          <span>{t.edit}</span>
                        </Button>
                        <Button variant={FB_VIA_UI.UNSTYLED} className={cn(S.BTN, S.BTN_DANGER)} disabled={isDeletingVia || deleting} onClick={() => setDeleteTargets([selectedVia])} title={t.remove}>
                          {isDeletingVia ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <Trash2 className={S.ICON_3_5} />}
                          <span>{t.remove}</span>
                        </Button>
                      </div>
                    </div>
                    <div className={S.VIA_CHIPS_ROW}>
                      <FacebookCollapsibleChips
                        t={t}
                        resetKey={selectedVia.id}
                        className={S.VIA_CHIPS_LIST}
                        expandedClassName={S.VIA_CHIPS_LIST_EXPANDED}
                        toggleButtonClassName={S.CHIP_TOGGLE_BTN_INLINE}
                        items={(
                          [
                            selectedVia.uid
                              ? {
                                  key: FB_VIA_UI.CHIP_KEY_UID,
                                  node: (
                                    <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={FB_VIA_UI.specChip(t.uid, selectedVia.uidMasked)} onClick={() => copy(selectedVia.uid, FB_VIA_UI.viaChipCopyKey(selectedVia.id, t.uid))} className={cn(S.VIA_CHIP_COPYABLE, copiedKey === FB_VIA_UI.viaChipCopyKey(selectedVia.id, t.uid) && S.BTN_ACTIVE)}>
                                      {copiedKey === FB_VIA_UI.viaChipCopyKey(selectedVia.id, t.uid) ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_5_SLATE} />}
                                      <span className={S.VIA_CHIP_MONO}>{FB_VIA_UI.specChip(t.uid, selectedVia.uidMasked)}</span>
                                    </Button>
                                  ),
                                }
                              : null,
                            selectedVia.email
                              ? {
                                  key: FB_VIA_UI.CHIP_KEY_EMAIL,
                                  node: (
                                    <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={selectedVia.email} onClick={() => copy(selectedVia.email, FB_VIA_UI.viaChipCopyKey(selectedVia.id, t.email))} className={cn(S.VIA_CHIP_COPYABLE, copiedKey === FB_VIA_UI.viaChipCopyKey(selectedVia.id, t.email) && S.BTN_ACTIVE)}>
                                      {copiedKey === FB_VIA_UI.viaChipCopyKey(selectedVia.id, t.email) ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_5_SLATE} />}
                                      <span className={S.VIA_CHIP_MONO}>{selectedVia.email}</span>
                                    </Button>
                                  ),
                                }
                              : null,
                            selectedVia.secondaryMailLabel
                              ? {
                                  key: FB_VIA_UI.CHIP_KEY_SUBMAIL,
                                  node: (
                                    <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={selectedVia.secondaryMailLabel} onClick={() => copy(selectedVia.secondaryMailLabel, FB_VIA_UI.viaChipCopyKey(selectedVia.id, FB_VIA_UI.SUB_MAIL_TAG))} className={cn(S.VIA_CHIP_COPYABLE, copiedKey === FB_VIA_UI.viaChipCopyKey(selectedVia.id, FB_VIA_UI.SUB_MAIL_TAG) && S.BTN_ACTIVE)}>
                                      {copiedKey === FB_VIA_UI.viaChipCopyKey(selectedVia.id, FB_VIA_UI.SUB_MAIL_TAG) ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Mail className={S.ICON_3_5_FILE} />}
                                      <span className={S.VIA_CHIP_MONO}>{FB_VIA_UI.specChip(FB_VIA_UI.SUB_MAIL_TAG, selectedVia.secondaryMailLabel)}</span>
                                    </Button>
                                  ),
                                }
                              : null,
                            selectedVia.hasTwoFactor
                              ? {
                                  key: FB_VIA_UI.CHIP_KEY_2FA,
                                  node: (
                                    <span className={S.VIA_CHIP}>
                                      <ShieldCheck className={S.ICON_3_5_AMBER} />
                                      <span className={S.TRUNCATE}>{FB_VIA_UI.TWO_FA_TAG}</span>
                                    </span>
                                  ),
                                }
                              : null,
                            {
                              key: FB_VIA_UI.CHIP_KEY_PROXY,
                              node: (
                                <span className={S.VIA_CHIP} title={selectedVia.hasProxy ? selectedVia.proxyLabel : t.noProxy}>
                                  <Shield className={S.ICON_3_5_INDIGO} />
                                  <span className={S.TRUNCATE}>{selectedVia.hasProxy ? selectedVia.proxyLabel : t.noProxy}</span>
                                </span>
                              ),
                            },
                            selectedVia.createdAt
                              ? {
                                  key: FB_VIA_UI.CHIP_KEY_CREATED,
                                  node: (
                                    <span className={S.VIA_CHIP} title={FB_VIA_UI.specChip(t.createdAtLabel, FB_VIA_UI.formatViaTimestamp(selectedVia.createdAt, true))}>
                                      <Clock className={S.ICON_3_5_SLATE} />
                                      <span className={S.TRUNCATE}>{FB_VIA_UI.specChip(t.createdAtLabel, FB_VIA_UI.formatViaTimestamp(selectedVia.createdAt, false))}</span>
                                    </span>
                                  ),
                                }
                              : null,
                            selectedVia.lastOpenedAt
                              ? {
                                  key: FB_VIA_UI.CHIP_KEY_OPENED,
                                  node: (
                                    <span className={S.VIA_CHIP} title={FB_VIA_UI.specChip(t.lastOpened, FB_VIA_UI.formatViaTimestamp(selectedVia.lastOpenedAt, true))}>
                                      <span className={S.TRUNCATE}>{FB_VIA_UI.specChip(t.lastOpened, FB_VIA_UI.formatViaTimestamp(selectedVia.lastOpenedAt, false))}</span>
                                    </span>
                                  ),
                                }
                              : null,
                            selectedVia.parentFolder
                              ? {
                                  key: FB_VIA_UI.CHIP_KEY_FOLDER,
                                  node: (
                                    <span className={S.VIA_CHIP} title={selectedVia.parentFolder}>
                                      <FolderOpen className={S.ICON_3_5_PURPLE_SHRINK} />
                                      <span className={S.VIA_CHIP_MONO}>{selectedVia.parentFolder}</span>
                                    </span>
                                  ),
                                }
                              : null,
                          ] as Array<FacebookChipEntry | null>
                        ).filter((entry): entry is FacebookChipEntry => Boolean(entry))}
                      />
                      <div className={S.PAGES_HEAD_BAR}>
                        <h3 className={S.PAGES_HEAD_TITLE}>
                          <Globe2 className={S.ICON_3_5_PINK} />
                          <span>{t.pagesTitle}</span>
                          <span className={S.COUNT_PILL}>{displayPageCount}</span>
                        </h3>
                        <div className={S.PAGES_TOOLBAR}>
                          {checkedPages.length > 0 && (
                            <>
                              <span className={S.BULK_SELECT_COUNT}>{FB_VIA_UI.selectedCountLabel(t.selectedCount, checkedPages.length)}</span>
                              <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={FB_VIA_UI.deleteCountLabel(t.remove, checkedPages.length)} className={cn(S.BULK_DELETE_BTN, "!h-10 !min-h-[40px] !max-h-[40px] px-3.5 rounded-xl text-xs")} disabled={deletingPages} onMouseDown={(event) => event.preventDefault()} onClick={() => setDeletePageTargets(checkedPages)}>
                                <Trash2 className={S.ICON_3} />
                                <span className={S.TRUNCATE}>{FB_VIA_UI.deleteCountLabel(t.remove, checkedPages.length)}</span>
                              </Button>
                            </>
                          )}
                          {allViaPages.length > 0 && !isPagesFetching && (
                            <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} aria-pressed={allPagesChecked} title={allPagesChecked ? t.clearSelection : t.selectAll} className={cn(S.RESTORE_PAGES_BTN, allPagesChecked && S.BTN_ACTIVE)} disabled={deletingPages} onMouseDown={(event) => event.preventDefault()} onClick={toggleSelectAllPages}>
                              <span className={S.TRUNCATE}>{allPagesChecked ? t.clearSelection : t.selectAll}</span>
                            </Button>
                          )}
                          {allViaPages.length > 0 && !isPagesFetching && (
                            <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.syncOverdueBtn} className={cn(S.SYNC_OVERDUE_PAGES_BTN, Boolean(syncViaCutoffLabel) && S.BTN_ACTIVE)} disabled={syncingViaOverdue || deletingPages} onMouseDown={(event) => event.preventDefault()} onClick={openSyncViaOverdueModal}>
                              {syncingViaOverdue ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <CheckCircle2 className={S.ICON_3_EMERALD} />}
                              <span className={S.TRUNCATE}>{t.syncOverdueBtn}</span>
                            </Button>
                          )}
                          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.assignPagesBtn} className={cn(S.RESTORE_PAGES_BTN, assignModalOpen && S.BTN_ACTIVE)} disabled={assigningPages || deletingPages} onMouseDown={(event) => event.preventDefault()} onClick={() => setAssignModalOpen(true)}>
                            <Plus className={S.ICON_3} />
                            <span className={S.TRUNCATE}>{t.assignPagesBtn}</span>
                          </Button>
                          {selectedVia.parentFolder && (
                            <Button variant={FB_VIA_UI.UNSTYLED} className={S.PAGES_REFRESH_BTN} aria-label={t.refresh} title={t.refresh} disabled={isPagesFetching} onClick={() => void loadPages(selectedVia.id, selectedVia.parentFolder, selectedVia.assignedPageFolders, pagesPage, pagesPageSize)}>
                              {isPagesFetching ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <RefreshCw className={S.ICON_3_5} />}
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div ref={pagesScrollRef} className={S.PAGES_SCROLL_AREA}>
                    {!selectedVia.parentFolder ? (
                      <div className={S.PAGES_EMPTY_BOX}>
                        <FileText className={S.ICON_8_EMPTY} />
                        <p className={S.TEXT_EMPTY_TITLE}>{t.pagesEmpty}</p>
                        <p className={S.TEXT_EMPTY_SUB}>{t.pagesEmptyHint}</p>
                      </div>
                    ) : isPagesFetching ? (
                      <div className={S.PAGES_LOADING_BOX}>
                        <LoadingIcon className={S.ICON_6_SPIN_PURPLE} />
                      </div>
                    ) : pagesError ? (
                      <div className={S.PAGES_ERROR_BOX}>
                        <span>{pagesError}</span>
                        <Button variant={FB_VIA_UI.UNSTYLED} className={S.BTN} title={t.retry} onClick={() => void loadPages(selectedVia.id, selectedVia.parentFolder, selectedVia.assignedPageFolders, pagesPage, pagesPageSize)}>
                          <span className={S.TRUNCATE}>{t.retry}</span>
                        </Button>
                      </div>
                    ) : !pages.length ? (
                      <div className={S.PAGES_EMPTY_BOX}>
                        <Globe2 className={S.ICON_8_EMPTY} />
                        <p className={S.TEXT_EMPTY_TITLE}>{t.pagesEmpty}</p>
                        <p className={S.TEXT_EMPTY_SUB}>{t.pagesEmptyHint}</p>
                        <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.assignPagesBtn} className={cn(S.BTN, S.BTN_PRIMARY, S.BTN_MT_4)} onClick={() => setAssignModalOpen(true)}>
                          <Plus className={S.ICON_3_5} />
                          <span className={S.TRUNCATE}>{t.assignPagesBtn}</span>
                        </Button>
                      </div>
                    ) : (
                      <div className={S.PAGES_GRID}>
                        {pages.map((page) => {
                          const infoKey = FB_VIA_UI.pageInfoCopyKey(page.folderName);
                          const coverUrl = page.coverFile ? facebookBrandingUrl(selectedVia.id, page.folderName, page.coverFile) : "";
                          const pageAvatarUrl = page.avatarFile ? facebookBrandingUrl(selectedVia.id, page.folderName, page.avatarFile) : "";
                          const isPageChecked = checkedPageSet.has(page.folderName);
                          return (
                            <div key={page.folderName} className={cn(S.PAGE_CARD, isPageChecked && S.PAGE_CARD_CHECKED)}>
                              <div className={S.PAGE_COVER_STAGE}>
                                <div className={cn(S.PAGE_COVER_WRAP, coverUrl && S.ZOOMABLE)} title={coverUrl ? t.zoomImage : undefined} onClick={coverUrl ? () => openImagePreview(coverUrl) : undefined}>
                                  {coverUrl ? (
                                    <>
                                      <img src={coverUrl} alt={t.coverAlt} className={cn(S.PAGE_COVER_IMG, S.ZOOMABLE)} loading={FB_VIA_UI.LAZY} />
                                      <div className={S.PAGE_COVER_VIGNETTE} />
                                    </>
                                  ) : (
                                    <div className={S.PAGE_COVER_FALLBACK}>
                                      <ImageIcon className={S.ICON_6_SLATE} />
                                    </div>
                                  )}
                                </div>
                                <Button
                                  variant={FB_VIA_UI.UNSTYLED}
                                  type={FB_VIA_UI.TYPE_BUTTON}
                                  role={FB_VIA_UI.ROLE_CHECKBOX}
                                  aria-checked={isPageChecked}
                                  aria-label={t.selectPageAria}
                                  title={t.selectPageAria}
                                  onMouseDown={(event) => event.preventDefault()}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    toggleCheckPage(page.folderName);
                                  }}
                                  className={cn(S.PAGE_CHECKBOX_BTN, isPageChecked ? S.PAGE_CHECKBOX_ON : S.PAGE_CHECKBOX_OFF)}>
                                  {isPageChecked ? <Check className={S.ICON_3_5} /> : null}
                                </Button>
                              </div>
                              <div className={S.PAGE_BODY}>
                                <div className={cn(S.PAGE_AVATAR, pageAvatarUrl && S.ZOOMABLE)} title={pageAvatarUrl ? t.zoomImage : undefined} onClick={pageAvatarUrl ? () => openImagePreview(pageAvatarUrl) : undefined}>
                                  {pageAvatarUrl ? (
                                    <img src={pageAvatarUrl} alt={t.avatarAlt} className={cn(S.AVATAR_IMG, S.ZOOMABLE)} loading={FB_VIA_UI.LAZY} />
                                  ) : (
                                    <div className={S.AVATAR_FALLBACK}>
                                      <Users className={S.ICON_5_SLATE} />
                                    </div>
                                  )}
                                </div>
                                <div className={S.PAGE_TITLE_ROW}>
                                  <div className={S.MIN_W_0}>
                                    <p className={S.PAGE_NAME} title={page.name}>
                                      {page.name}
                                    </p>
                                    {(() => {
                                      const pageHandle = FB_VIA_UI.resolvePageHandle(page.username, page.name);
                                      return pageHandle ? <p className={S.PAGE_USERNAME}>{pageHandle}</p> : null;
                                    })()}
                                  </div>
                                  <div className={S.PAGE_TITLE_ACTIONS}>
                                    <Button variant={FB_VIA_UI.UNSTYLED} className={cn(S.BTN, S.BTN_ICON_SM, copiedKey === infoKey && S.BTN_ACTIVE)} title={t.copyPageInfo} onClick={() => copyPageInfo(page)}>
                                      {copiedKey === infoKey ? <CheckCircle2 className={S.ICON_3_5_COPIED} /> : <Copy className={S.ICON_3_5} />}
                                    </Button>
                                    <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} className={cn(S.BTN, S.BTN_ICON_SM, S.PAGE_DELETE_BTN)} title={t.remove} aria-label={t.remove} disabled={deletingPages} onClick={() => setDeletePageTargets([{ folderName: page.folderName, name: page.name, username: page.username, postCount: page.postCount, blogCount: page.blogCount }])}>
                                      <Trash2 className={S.ICON_3_5} />
                                    </Button>
                                  </div>
                                </div>
                                {page.category && <p className={S.PAGE_CATEGORY}>{page.category}</p>}
                                <div className={S.PAGE_FOOTER}>
                                  <span className={S.PAGE_POST_COUNT}>
                                    <Newspaper className={S.ICON_3_5_PINK} />
                                    {page.postCount} {t.postCount}
                                  </span>
                                  <Button variant={FB_VIA_UI.UNSTYLED} title={t.viewPosts} className={cn(S.BTN, S.BTN_VIEW_POSTS, S.BTN_PRIMARY)} onClick={() => openPosts(page)}>
                                    <span className={S.TRUNCATE}>{t.viewPosts}</span>
                                  </Button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  {!isPagesFetching && !pagesError && Boolean(selectedVia.parentFolder) && (
                    <FacebookPaginationBar
                      page={pagesPage}
                      pageSize={pagesPageSize}
                      totalCount={pagesTotal}
                      t={t}
                      onPageChange={(nextPage) => {
                        setPagesPage(nextPage);
                        pagesScrollRef.current?.scrollTo({ top: 0 });
                      }}
                      onPageSizeChange={setPagesPageSize}
                    />
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </StudioCanvas>
      <FacebookViaFormModal
        isOpen={editor !== null}
        isEdit={Boolean(editor?.id)}
        editingViaId={editingViaId}
        detailLoading={detailLoading}
        saving={saving}
        pickingFolder={pickingFolder}
        formError={formError}
        form={form}
        credentials={credentials}
        copiedKey={copiedKey}
        t={t}
        onChangeForm={patchForm}
        onChangeCredentials={patchCredentials}
        onCopy={copy}
        onPickFolder={() => void pickFolder()}
        onClose={closeForm}
        onSubmit={submit}
      />
      {selectedVia && <FacebookAssignPagesModal isOpen={assignModalOpen} viaId={selectedVia.id} viaLabel={selectedVia.label} parentFolder={selectedVia.parentFolder} initialAssigned={selectedVia.assignedPageFolders} saving={assigningPages} t={t} onClose={() => !assigningPages && setAssignModalOpen(false)} onSave={(pageFolders) => void handleSaveAssignedPages(pageFolders)} />}
      <FacebookViaBulkImportModal
        isOpen={importOpen}
        saving={importing}
        pickingFolder={pickingFolder}
        importText={importText}
        parentFolder={importParentFolder}
        importError={importError}
        t={t}
        onChangeText={(value) => {
          setImportText(value);
          setImportError("");
        }}
        onChangeFolder={setImportParentFolder}
        onPickFolder={() => void pickBulkFolder()}
        onClose={closeBulkImport}
        onSubmit={(rows) => void submitBulkImport(rows)}
      />
      <Modal
        isOpen={deleteTargets.length > 0}
        onClose={closeDeleteModal}
        title={deleteTargets.length > 1 ? FB_VIA_UI.deleteBulkModalTitle(t.deleteBulkPrefix, deleteTargets.length, t.deleteBulkSuffix) : t.deleteTitle}
        maxWidth={FB_VIA_UI.MODAL_MD}
        footer={
          <>
            <Button variant={FB_VIA_UI.UNSTYLED} title={t.cancel} className={S.BTN} disabled={deleting} onClick={closeDeleteModal}>
              <span className={S.TRUNCATE}>{t.cancel}</span>
            </Button>
            <Button variant={FB_VIA_UI.UNSTYLED} title={deleting ? t.working : deleteTargets.length > 1 ? FB_VIA_UI.deleteCountLabel(t.remove, deleteTargets.length) : t.remove} className={cn(S.BTN, S.BTN_DANGER, S.BTN_PX_4)} disabled={deleting} onClick={() => void confirmDelete()}>
              {deleting ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <Trash2 className={S.ICON_3_5} />}
              <span className={S.TRUNCATE}>{deleting ? t.working : deleteTargets.length > 1 ? FB_VIA_UI.deleteCountLabel(t.remove, deleteTargets.length) : t.remove}</span>
            </Button>
          </>
        }
      >
        <div className={S.SPACE_Y_4}>
          <div className={S.DELETE_LIST_SCROLL}>
            {deleteTargets.map((target) => (
              <div key={target.id} className={S.DELETE_INFO_BOX}>
                <div className={S.DELETE_ROW_TOP}>
                  <p className={S.DELETE_NAME}>{target.label}</p>
                  <SessionPill session={target.session} t={t} />
                </div>
                <p className={S.DELETE_EMAIL}>{target.email || target.uidMasked || FB_VIA_UI.DASH}</p>
              </div>
            ))}
          </div>
          <p className={S.DELETE_HINT}>{deleteTargets.length > 1 ? t.deleteBulkHint : t.deleteHint}</p>
        </div>
      </Modal>
      <Modal
        isOpen={deletePageTargets.length > 0}
        onClose={closeDeletePagesModal}
        title={deletePageTargets.length > 1 ? FB_VIA_UI.deleteBulkModalTitle(t.deleteBulkPrefix, deletePageTargets.length, t.deletePageBulkSuffix) : t.deletePageTitle}
        maxWidth={FB_VIA_UI.MODAL_MD}
        footer={
          <>
            <Button variant={FB_VIA_UI.UNSTYLED} title={t.cancel} className={S.BTN} disabled={deletingPages} onClick={closeDeletePagesModal}>
              <span className={S.TRUNCATE}>{t.cancel}</span>
            </Button>
            <Button variant={FB_VIA_UI.UNSTYLED} title={deletingPages ? t.working : deletePageTargets.length > 1 ? FB_VIA_UI.deleteCountLabel(t.remove, deletePageTargets.length) : t.remove} className={cn(S.BTN, S.BTN_DANGER, S.BTN_PX_4)} disabled={deletingPages} onClick={() => void confirmDeletePages()}>
              {deletingPages ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <Trash2 className={S.ICON_3_5} />}
              <span className={S.TRUNCATE}>{deletingPages ? t.working : deletePageTargets.length > 1 ? FB_VIA_UI.deleteCountLabel(t.remove, deletePageTargets.length) : t.remove}</span>
            </Button>
          </>
        }
      >
        <div className={S.SPACE_Y_4}>
          <div className={S.DELETE_LIST_SCROLL}>
            {deletePageTargets.map((targetPage) => {
              const subText =
                FB_VIA_UI.resolvePageHandle(targetPage.username, targetPage.name || targetPage.folderName) ||
                (targetPage.folderName !== targetPage.name ? targetPage.folderName : "");
              return (
                <div key={targetPage.folderName} className={S.DELETE_INFO_BOX}>
                  <div className={S.DELETE_ROW_TOP}>
                    <p className={S.DELETE_NAME}>{targetPage.name}</p>
                    <span className={S.COUNT_PILL}>{FB_VIA_UI.countLabel(targetPage.postCount, t.postCount)}</span>
                  </div>
                  {subText && <p className={S.DELETE_EMAIL}>{subText}</p>}
                </div>
              );
            })}
          </div>
          <p className={S.DELETE_HINT}>{deletePageTargets.length > 1 ? t.deletePageBulkHint : t.deletePageHint}</p>
        </div>
      </Modal>
      <Modal
        isOpen={Boolean(syncViaCutoffLabel && selectedVia)}
        onClose={closeSyncViaOverdueModal}
        title={t.syncOverdueModalTitle}
        maxWidth={FB_VIA_UI.MODAL_MD}
        footer={
          <>
            <Button variant={FB_VIA_UI.UNSTYLED} title={t.cancel} className={S.BTN} disabled={syncingViaOverdue} onClick={closeSyncViaOverdueModal}>
              <span className={S.TRUNCATE}>{t.cancel}</span>
            </Button>
            <Button variant={FB_VIA_UI.UNSTYLED} title={syncingViaOverdue ? t.working : t.syncOverdueConfirmBtn} className={cn(S.BTN, S.BTN_PRIMARY, S.BTN_PX_4)} disabled={syncingViaOverdue} onClick={() => void handleSyncViaOverdue()}>
              {syncingViaOverdue ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <Check className={S.ICON_3_5} />}
              <span className={S.TRUNCATE}>{syncingViaOverdue ? t.working : t.syncOverdueConfirmBtn}</span>
            </Button>
          </>
        }
      >
        <div className={S.SPACE_Y_4}>
          {selectedVia && (
            <div className={S.DELETE_LIST_SCROLL}>
              {allViaPages.map((page) => {
                const subText =
                  FB_VIA_UI.resolvePageHandle(page.username, page.name || page.folderName) ||
                  (page.folderName !== page.name ? page.folderName : "");
                return (
                  <div key={page.folderName} className={S.DELETE_INFO_BOX}>
                    <div className={S.DELETE_ROW_TOP}>
                      <p className={S.DELETE_NAME}>{page.name}</p>
                      <span className={S.COUNT_PILL}>{FB_VIA_UI.countLabel(page.postCount, t.postCount)}</span>
                    </div>
                    {subText && <p className={S.DELETE_EMAIL}>{subText}</p>}
                  </div>
                );
              })}
            </div>
          )}
          <p className={S.DELETE_HINT}>{FB_VIA_UI.withTimeToken(t.syncOverdueViaHint, syncViaCutoffLabel)}</p>
        </div>
      </Modal>
      <ImagePreviewModal imageUrl={previewImage?.url ?? null} images={previewImage?.urls} currentLang={currentLang} onClose={() => setPreviewImage(null)} />
    </StudioPage>
  );
}
