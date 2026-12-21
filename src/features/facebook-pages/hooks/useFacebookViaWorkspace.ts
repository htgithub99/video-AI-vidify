import { useCallback, useEffect, useRef, useState } from "react";
import { FB_VIA_ROUTES, FB_VIA_UI } from "../../../constants/facebookVia.js";
import { LOADING_CONFIG } from "../../../constants/loading.js";
import { delayAsync } from "../../../lib/asyncUtils";
import { stringifyJson } from "../../../lib/jsonStringify.js";
import type { FacebookViaWorkspaceSnapshot, FacebookViaWorkspaceState } from "../../../types/facebookVia";
import { emptyFacebookViaWorkspace, facebookViaWorkspaceNeedsRecovery, FB_VIA_TYPE_FUNCTION, FB_VIA_WORKSPACE_MARKER_KEY, nextFacebookViaRevision, restoreFacebookViaWorkspace } from "../lib/facebookViaWorkspace";
import { requestFacebookViaApi } from "../services/facebookViaApi";
const readSnapshot = () =>
  requestFacebookViaApi<FacebookViaWorkspaceSnapshot | null>(
    FB_VIA_ROUTES.WORKSPACE,
    FB_VIA_ROUTES.METHOD_GET,
    undefined,
    false,
    AbortSignal.timeout(LOADING_CONFIG.API_BOOT_TIMEOUT_MS),
  );
function readRevision(): number {
  try {
    const value = Number(localStorage.getItem(FB_VIA_WORKSPACE_MARKER_KEY));
    return Number.isSafeInteger(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}
function writeRevision(value: number): void {
  try {
    localStorage.setItem(FB_VIA_WORKSPACE_MARKER_KEY, String(value));
  } catch {}
}
export function useFacebookViaWorkspace() {
  const [workspace, setWorkspace] = useState<FacebookViaWorkspaceState>(emptyFacebookViaWorkspace);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<"saved" | "saving" | "error">(FB_VIA_UI.DRAFT_SAVED);
  const [recoveryError, setRecoveryError] = useState(false);
  const latest = useRef<FacebookViaWorkspaceSnapshot | null>(null);
  const revision = useRef(readRevision());
  const savedRevision = useRef(0);
  const lastJson = useRef("");
  const alive = useRef(false);
  const recoveryGeneration = useRef(0);
  const persist = useCallback(async (keepalive = false) => {
    const snapshot = latest.current;
    if (!snapshot || snapshot.revision <= savedRevision.current) return;
    try {
      const body = stringifyJson(snapshot);
      if (keepalive && new TextEncoder().encode(body).length > 60000) return;
      writeRevision(snapshot.revision);
      await requestFacebookViaApi<number>(FB_VIA_ROUTES.WORKSPACE, FB_VIA_ROUTES.METHOD_PUT, snapshot, keepalive);
      savedRevision.current = Math.max(savedRevision.current, snapshot.revision);
      writeRevision(savedRevision.current);
      if (alive.current && latest.current?.revision === snapshot.revision) setStatus(FB_VIA_UI.DRAFT_SAVED);
    } catch {
      writeRevision(savedRevision.current);
      if (alive.current) setStatus(FB_VIA_UI.DRAFT_ERROR);
    }
  }, []);
  const recover = useCallback(async () => {
    const generation = ++recoveryGeneration.current;
    setRecoveryError(false);
    try {
      const expected = readRevision();
      let snapshot = await readSnapshot();
      for (let attempt = 0; facebookViaWorkspaceNeedsRecovery(snapshot, expected) && attempt < 2 && alive.current; attempt++) {
        await delayAsync(120);
        snapshot = await readSnapshot();
      }
      if (!alive.current || generation !== recoveryGeneration.current) return;
      const serverRevision = snapshot?.revision || 0;
      const restored = restoreFacebookViaWorkspace(snapshot?.state);
      lastJson.current = stringifyJson(restored);
      revision.current = serverRevision;
      savedRevision.current = serverRevision;
      writeRevision(serverRevision);
      setWorkspace(restored);
      setReady(true);
    } catch {
      if (alive.current && generation === recoveryGeneration.current) setRecoveryError(true);
    }
  }, []);
  useEffect(() => {
    alive.current = true;
    void recover();
    const protectPendingDraft = (event: BeforeUnloadEvent) => {
      if (latest.current && latest.current.revision > savedRevision.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const flush = () => {
      void persist(true);
    };
    window.addEventListener(FB_VIA_UI.BEFOREUNLOAD, protectPendingDraft);
    window.addEventListener(FB_VIA_UI.PAGEHIDE, flush);
    return () => {
      alive.current = false;
      recoveryGeneration.current++;
      window.removeEventListener(FB_VIA_UI.BEFOREUNLOAD, protectPendingDraft);
      window.removeEventListener(FB_VIA_UI.PAGEHIDE, flush);
      void persist();
    };
  }, [persist, recover]);
  useEffect(() => {
    if (!ready) return;
    const json = stringifyJson(workspace);
    if (json === lastJson.current) return;
    lastJson.current = json;
    revision.current = nextFacebookViaRevision(Math.max(revision.current, readRevision()));
    latest.current = { revision: revision.current, state: workspace };
    setStatus(FB_VIA_UI.DRAFT_SAVING);
    const timer = setTimeout(() => {
      void persist();
    }, 600);
    return () => clearTimeout(timer);
  }, [workspace, ready, persist]);
  const update = useCallback(<K extends keyof FacebookViaWorkspaceState>(key: K, value: FacebookViaWorkspaceState[K] | ((current: FacebookViaWorkspaceState[K]) => FacebookViaWorkspaceState[K])) => {
    setWorkspace((current) => {
      const next = typeof value === FB_VIA_TYPE_FUNCTION ? (value as (previous: FacebookViaWorkspaceState[K]) => FacebookViaWorkspaceState[K])(current[key]) : value;
      return next === current[key] ? current : { ...current, [key]: next };
    });
  }, []);
  return { workspace, update, ready, status, recoveryError, recover, retrySave: () => persist() };
}
