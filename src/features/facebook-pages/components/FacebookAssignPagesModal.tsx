import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Globe2, Newspaper } from "lucide-react";
import { LoadingIcon } from "../../../components/common/LoadingIcon.js";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import { StudioInput } from "../../../components/ui/Studio.js";
import {
  FB_PAGE_TAB_STYLES as TS,
  FB_VIA_DEFAULT_PAGES_ROOT,
  FB_VIA_PAGINATION,
  FB_VIA_ROUTES,
  FB_VIA_STYLES as S,
  FB_VIA_UI,
  type FbViaTextSet,
} from "../../../constants/facebookVia.js";
import { cn } from "../../../lib/utils.js";
import type { FacebookCatalogPage, FacebookPaginatedCatalogResult } from "../../../types/facebookVia";
import { getErrorMessage } from "../../../utils/errorUtils.js";
import { facebookCatalogBrandingUrl, requestFacebookViaApi } from "../services/facebookViaApi";
import { FacebookPaginationBar } from "./FacebookPaginationBar.js";

export function FacebookPageCatalogChecklist({
  folder,
  currentViaId,
  selectedFolders,
  t,
  inModalList = false,
  onChangeSelected,
  onInitialLoadChange,
}: {
  folder: string;
  currentViaId?: string | null;
  selectedFolders: string[];
  t: FbViaTextSet;
  inModalList?: boolean;
  onChangeSelected: (nextFolders: string[]) => void;
  onInitialLoadChange?: (isInitialLoading: boolean) => void;
}) {
  const [items, setItems] = useState<FacebookCatalogPage[]>([]);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [filteredTotal, setFilteredTotal] = useState(0);
  const [allFilteredNames, setAllFilteredNames] = useState<string[]>([]);
  const [page, setPage] = useState<number>(FB_VIA_PAGINATION.FIRST_PAGE);
  const [pageSize, setPageSize] = useState<number>(FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});
  const listRef = useRef<HTMLDivElement | null>(null);
  const seqRef = useRef(0);
  const effectiveFolder = folder.trim() || FB_VIA_DEFAULT_PAGES_ROOT;

  useEffect(() => {
    setHasLoadedOnce(false);
    setBrokenAvatars({});
  }, [effectiveFolder]);

  useEffect(() => {
    onInitialLoadChange?.(loading && !hasLoadedOnce);
  }, [loading, hasLoadedOnce, onInitialLoadChange]);

  useEffect(() => {
    setPage(FB_VIA_PAGINATION.FIRST_PAGE);
  }, [effectiveFolder, search]);

  useEffect(() => {
    const seq = ++seqRef.current;
    setLoading(true);
    setLoadError("");
    void requestFacebookViaApi<FacebookPaginatedCatalogResult>(
      FB_VIA_ROUTES.catalogPagesPaginated(effectiveFolder, page, pageSize, search),
    )
      .then((data) => {
        if (seq !== seqRef.current) return;
        setItems(data.items);
        setCatalogTotal(data.catalogTotalCount);
        setFilteredTotal(data.totalCount);
        setAllFilteredNames(data.allFilteredFolderNames);
        if (data.page !== page) setPage(data.page);
        setHasLoadedOnce(true);
      })
      .catch((error) => {
        if (seq !== seqRef.current) return;
        setItems([]);
        setFilteredTotal(0);
        setAllFilteredNames([]);
        setLoadError(getErrorMessage(error, t.loadError));
        setHasLoadedOnce(true);
      })
      .finally(() => {
        if (seq === seqRef.current) setLoading(false);
      });
  }, [effectiveFolder, page, pageSize, search, t.loadError]);

  const selectedSet = useMemo(() => new Set(selectedFolders), [selectedFolders]);
  const allFilteredSelected = allFilteredNames.length > 0 && allFilteredNames.every((name) => selectedSet.has(name));

  const toggleOne = (folderName: string) => {
    const next = selectedSet.has(folderName)
      ? selectedFolders.filter((item) => item !== folderName)
      : [...selectedFolders, folderName];
    onChangeSelected(next);
  };

  const toggleAllFiltered = () => {
    if (!allFilteredNames.length) return;
    if (allFilteredSelected) {
      const removeSet = new Set(allFilteredNames);
      onChangeSelected(selectedFolders.filter((item) => !removeSet.has(item)));
      return;
    }
    onChangeSelected(Array.from(new Set([...selectedFolders, ...allFilteredNames])));
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    listRef.current?.scrollTo({ top: 0 });
  };

  // Single unified centered spinner in the middle of the modal body during initial fetch.
  if (loading && !hasLoadedOnce && inModalList) {
    return (
      <div
        role={FB_VIA_UI.ROLE_STATUS}
        aria-live="polite"
        className="flex min-h-[296px] w-full flex-1 items-center justify-center">
        <LoadingIcon className="h-7 w-7 text-[var(--studio-accent)]" />
      </div>
    );
  }

  return (
    <div className={cn(TS.ASSIGN_SECTION, inModalList && !items.length && "flex-1 h-full flex flex-col")}>
      <div className={TS.ASSIGN_HEAD}>
        <div className={TS.ASSIGN_HEAD_LEFT}>
          <Globe2 className={S.ICON_3_5_PINK} />
          <span className={S.CRED_SECTION_TITLE}>{t.assignPagesFormLabel}</span>
          {hasLoadedOnce && (
            <span className={S.COUNT_PILL}>
              {FB_VIA_UI.shownPostsSummary(selectedFolders.length, catalogTotal, t.pageCount)}
            </span>
          )}
        </div>
        {allFilteredNames.length > 0 && (
          <div className={TS.ASSIGN_HEAD_ACTIONS}>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              aria-pressed={allFilteredSelected}
              title={allFilteredSelected ? t.clearSelection : t.selectAll}
              className={cn(S.SIDEBAR_SELECT_ALL_BTN, allFilteredSelected && S.BTN_ACTIVE)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={toggleAllFiltered}>
              <span className={S.TRUNCATE}>{allFilteredSelected ? t.clearSelection : t.selectAll}</span>
            </Button>
          </div>
        )}
      </div>

      {(catalogTotal > 3 || Boolean(search.trim())) && (
        <div className={TS.ASSIGN_SEARCH_WRAP}>
          <StudioInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t.assignSearchPlaceholder}
            className={S.CONTROL}
            deferred
          />
        </div>
      )}

      {loading && !hasLoadedOnce ? (
        <div role={FB_VIA_UI.ROLE_STATUS} aria-live="polite" className={TS.ASSIGN_EMPTY}>
          <LoadingIcon className="h-6 w-6 text-[var(--studio-accent)]" />
        </div>
      ) : loadError ? (
        <div className={S.FORM_ERROR_BOX}>
          <AlertTriangle className={S.ICON_4_ROSE} />
          <span>{loadError}</span>
        </div>
      ) : !items.length && !loading ? (
        <div className={TS.ASSIGN_EMPTY}>{t.assignNoCatalogPages}</div>
      ) : (
        <div className="relative space-y-2.5">
          {loading && (
            <div
              role={FB_VIA_UI.ROLE_STATUS}
              aria-live="polite"
              className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-[var(--studio-surface)]/55">
              <LoadingIcon className="h-6 w-6 text-[var(--studio-accent)]" />
            </div>
          )}

          <div
            ref={listRef}
            className={cn(
              inModalList ? TS.ASSIGN_MODAL_LIST : TS.ASSIGN_LIST,
              loading && !items.length && "min-h-[220px]",
              loading && "pointer-events-none opacity-45 transition-opacity",
            )}>
            {items.map((catalogPage) => {
              const isChecked = selectedSet.has(catalogPage.folderName);
              const avatarUrl =
                catalogPage.avatarFile && !brokenAvatars[catalogPage.folderName]
                  ? facebookCatalogBrandingUrl(effectiveFolder, catalogPage.folderName, catalogPage.avatarFile)
                  : "";
              const otherOwners = catalogPage.assignedViaLabels.filter(
                (_, idx) => catalogPage.assignedViaIds[idx] !== currentViaId,
              );
              const ownerText =
                otherOwners.length > 0 ? otherOwners.join(", ") : !isChecked ? t.assignUnassignedTag : "";
              return (
                <div
                  key={catalogPage.folderName}
                  role={FB_VIA_UI.ROLE_CHECKBOX}
                  aria-checked={isChecked}
                  tabIndex={0}
                  onClick={() => toggleOne(catalogPage.folderName)}
                  onKeyDown={(event) =>
                    event.key === FB_VIA_UI.KEY_ENTER || event.key === FB_VIA_UI.KEY_SPACE
                      ? (event.preventDefault(), toggleOne(catalogPage.folderName))
                      : undefined
                  }
                  className={cn(TS.ASSIGN_ITEM, isChecked ? TS.ASSIGN_ITEM_ACTIVE : TS.ASSIGN_ITEM_IDLE)}>
                  <div className={TS.ASSIGN_ITEM_LEFT}>
                    <span className={cn(S.VIA_CHECKBOX_BASE, isChecked ? S.VIA_CHECKBOX_ON : S.VIA_CHECKBOX_OFF)}>
                      {isChecked ? <Check className={S.ICON_3} /> : null}
                    </span>
                    <div className={TS.ASSIGN_AVATAR}>
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt=""
                          className={S.AVATAR_IMG}
                          onError={() =>
                            setBrokenAvatars((prev) => ({ ...prev, [catalogPage.folderName]: true }))
                          }
                        />
                      ) : (
                        <Newspaper className="h-4 w-4 text-[var(--studio-accent)] shrink-0" />
                      )}
                    </div>
                    <div className={TS.ASSIGN_INFO}>
                      <p className={TS.ASSIGN_NAME} title={catalogPage.name}>
                        {catalogPage.name}
                      </p>
                      {(() => {
                        const subText =
                          FB_VIA_UI.resolvePageHandle(catalogPage.username, catalogPage.name || catalogPage.folderName) ||
                          (catalogPage.folderName !== catalogPage.name ? catalogPage.folderName : "");
                        return subText ? (
                          <p className={TS.ASSIGN_SUB} title={subText}>
                            {subText}
                          </p>
                        ) : null;
                      })()}
                    </div>
                  </div>
                  <div className={TS.ASSIGN_RIGHT}>
                    {ownerText && (
                      <span className={TS.ASSIGN_OWNER_PILL} title={ownerText}>
                        {ownerText}
                      </span>
                    )}
                    <span className={S.COUNT_PILL}>
                      {FB_VIA_UI.countLabel(catalogPage.postCount, t.postCount)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <FacebookPaginationBar
            page={page}
            pageSize={pageSize}
            totalCount={filteredTotal}
            t={t}
            compact={!inModalList}
            onPageChange={handlePageChange}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}
    </div>
  );
}

export function FacebookAssignPagesModal({
  isOpen,
  viaId,
  viaLabel,
  parentFolder,
  initialAssigned,
  saving,
  t,
  onClose,
  onSave,
}: {
  isOpen: boolean;
  viaId: string;
  viaLabel: string;
  parentFolder: string;
  initialAssigned: string[];
  saving: boolean;
  t: FbViaTextSet;
  onClose: () => void;
  onSave: (pageFolders: string[]) => void;
}) {
  const [draftSelected, setDraftSelected] = useState<string[]>(initialAssigned);
  const [initialCatalogLoading, setInitialCatalogLoading] = useState(true);

  useEffect(() => {
    if (isOpen) {
      setDraftSelected(initialAssigned);
      setInitialCatalogLoading(true);
    }
  }, [isOpen, initialAssigned]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth={FB_VIA_UI.MODAL_XL}
      bodyClassName="flex flex-col"
      title={
        <div className={S.MODAL_TITLE_WRAP}>
          <div className={S.MODAL_TITLE_ICON}>
            <Globe2 className={S.ICON_4} />
          </div>
          <div className={S.MIN_W_0_LEFT}>
            <span className={S.MODAL_TITLE_TEXT}>{FB_VIA_UI.specChip(t.assignPagesTitle, viaLabel)}</span>
            <p className={S.MODAL_TITLE_SUB}>{t.assignPagesSubtitle}</p>
          </div>
        </div>
      }
      footer={
        <>
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={t.cancel}
            className={S.BTN}
            disabled={saving}
            onClick={onClose}>
            <span className={S.TRUNCATE}>{t.cancel}</span>
          </Button>
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={saving ? t.working : t.assignSaveBtn}
            className={cn(S.BTN, S.BTN_PRIMARY, S.BTN_SAVE_MODAL)}
            disabled={saving || initialCatalogLoading}
            onClick={() => onSave(draftSelected)}>
            {saving ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <Check className={S.ICON_3_5_SHRINK} />}
            <span className={S.TRUNCATE}>{saving ? t.working : t.assignSaveBtn}</span>
          </Button>
        </>
      }>
      <FacebookPageCatalogChecklist
        folder={parentFolder}
        currentViaId={viaId}
        selectedFolders={draftSelected}
        t={t}
        inModalList
        onChangeSelected={setDraftSelected}
        onInitialLoadChange={setInitialCatalogLoading}
      />
    </Modal>
  );
}
