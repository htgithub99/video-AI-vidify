import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, FolderArchive, Trash2 } from "lucide-react";
import { LoadingIcon } from "../../../components/common/LoadingIcon.js";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import { FB_POST_STYLES as PS, FB_VIA_SCAN, FB_VIA_STYLES as S, FB_VIA_UI, type FbViaTextSet } from "../../../constants/facebookVia.js";
import { cn } from "../../../lib/utils.js";
import type { FacebookAssetScope, FacebookOldBlogCleanupMode, FacebookOldPostCleanupMode, FacebookPostSummaryOption } from "../../../types/facebookVia";

const toLocalDateKeyFromIso = (iso: string | null): string => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return FB_VIA_UI.dateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());
};

export const filterOldPostCandidates = (items: FacebookPostSummaryOption[], mode: FacebookOldPostCleanupMode, todayKey: string): FacebookPostSummaryOption[] =>
  items.filter((item) => {
    const isPosted = item.status === FB_VIA_UI.STATUS_POSTED;
    const dateKey = toLocalDateKeyFromIso(item.scheduledAt);
    const isBeforeToday = Boolean(dateKey && dateKey < todayKey);
    if (mode === FB_VIA_UI.OLD_POST_MODE_POSTED_ONLY) return isPosted;
    if (mode === FB_VIA_UI.OLD_POST_MODE_BEFORE_TODAY) return isBeforeToday;
    return isPosted || isBeforeToday;
  });

export const filterOldBlogCandidates = (items: FacebookPostSummaryOption[], mode: FacebookOldBlogCleanupMode, todayKey: string): FacebookPostSummaryOption[] =>
  items.filter((item) => {
    const isUploaded = item.blogStatus === FB_VIA_SCAN.BLOG_UPLOADED;
    const dateKey = toLocalDateKeyFromIso(item.scheduledAt);
    const isBeforeToday = Boolean(dateKey && dateKey < todayKey);
    if (mode === FB_VIA_UI.OLD_BLOG_MODE_BEFORE_TODAY) return isBeforeToday;
    if (mode === FB_VIA_UI.OLD_BLOG_MODE_UPLOADED_OR_BEFORE_TODAY) return isUploaded || isBeforeToday;
    return isUploaded;
  });

function FacebookDeleteModePicker({ hardDelete, disabled, t, onChange }: { hardDelete: boolean; disabled: boolean; t: FbViaTextSet; onChange: (nextHard: boolean) => void }) {
  return (
    <div className={S.FIELD}>
      <span className={S.FIELD_HEAD}>{t.deleteModeLabel}</span>
      <div className={PS.DELETE_MODE_GRID}>
        <Button
          variant={FB_VIA_UI.UNSTYLED}
          type={FB_VIA_UI.TYPE_BUTTON}
          aria-pressed={!hardDelete}
          disabled={disabled}
          title={t.deleteModeSoftTitle}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onChange(false)}
          className={cn(PS.DELETE_MODE_CARD, !hardDelete ? PS.DELETE_MODE_SOFT_ACTIVE : PS.DELETE_MODE_IDLE)}>
          <div className={PS.DELETE_MODE_HEAD}>
            <span className={PS.DELETE_MODE_TITLE}>
              <FolderArchive className={S.ICON_3_5_PURPLE_SHRINK} />
              <span className={S.TRUNCATE}>{t.deleteModeSoftTitle}</span>
            </span>
            {!hardDelete && <CheckCircle2 className={S.ICON_3_5_EMERALD} />}
          </div>
          <span className={PS.DELETE_MODE_DESC}>{t.deleteModeSoftDesc}</span>
        </Button>
        <Button
          variant={FB_VIA_UI.UNSTYLED}
          type={FB_VIA_UI.TYPE_BUTTON}
          aria-pressed={hardDelete}
          disabled={disabled}
          title={t.deleteModeHardTitle}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onChange(true)}
          className={cn(PS.DELETE_MODE_CARD, hardDelete ? PS.DELETE_MODE_HARD_ACTIVE : PS.DELETE_MODE_IDLE)}>
          <div className={PS.DELETE_MODE_HEAD}>
            <span className={PS.DELETE_MODE_TITLE}>
              <AlertTriangle className={S.ICON_3_5_ROSE_SHRINK} />
              <span className={S.TRUNCATE}>{t.deleteModeHardTitle}</span>
            </span>
            {hardDelete && <CheckCircle2 className={S.ICON_3_5_ROSE_SHRINK} />}
          </div>
          <span className={hardDelete ? PS.DELETE_MODE_DESC_HARD : PS.DELETE_MODE_DESC}>{t.deleteModeHardDesc}</span>
        </Button>
      </div>
    </div>
  );
}

export function FacebookSelectedPostsDeleteModal({
  targets,
  scope,
  deleting,
  t,
  onClose,
  onConfirm,
}: {
  targets: FacebookPostSummaryOption[];
  scope: FacebookAssetScope;
  deleting: boolean;
  t: FbViaTextSet;
  onClose: () => void;
  onConfirm: (folderNames: string[], hardDelete: boolean) => void;
}) {
  const [hardDelete, setHardDelete] = useState(false);
  const isOpen = targets.length > 0;
  useEffect(() => {
    if (isOpen) setHardDelete(false);
  }, [isOpen]);
  const isBlog = scope === FB_VIA_SCAN.SCOPE_BLOG;
  const modalTitle =
    targets.length > 1
      ? FB_VIA_UI.deleteBulkModalTitle(t.deleteBulkPrefix, targets.length, isBlog ? t.deleteBlogBulkSuffix : t.deletePostBulkSuffix)
      : isBlog
        ? t.deleteBlogSingleTitle
        : t.deletePostSingleTitle;
  const hintText = hardDelete ? (isBlog ? t.deleteBlogHardHint : t.deletePostHardHint) : isBlog ? t.deleteBlogTrashHint : t.deletePostTrashHint;
  const actionBase = hardDelete ? t.deleteHardConfirmPrefix : t.remove;
  const confirmLabel = deleting ? t.working : targets.length > 1 ? FB_VIA_UI.deleteCountLabel(actionBase, targets.length) : actionBase;
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      maxWidth={FB_VIA_UI.MODAL_XL}
      footer={
        <>
          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.cancel} className={S.BTN} disabled={deleting} onClick={onClose}>
            <span className={S.TRUNCATE}>{t.cancel}</span>
          </Button>
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={confirmLabel}
            className={cn(S.BTN, S.BTN_DANGER, S.BTN_PX_4)}
            disabled={deleting || !targets.length}
            onClick={() => onConfirm(targets.map((item) => item.folderName), hardDelete)}>
            {deleting ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <Trash2 className={S.ICON_3_5} />}
            <span className={S.TRUNCATE}>{confirmLabel}</span>
          </Button>
        </>
      }>
      <div className={S.SPACE_Y_4}>
        <FacebookDeleteModePicker hardDelete={hardDelete} disabled={deleting} t={t} onChange={setHardDelete} />
        <div className={S.DELETE_LIST_SCROLL}>
          {targets.map((target) => {
            const codeLabel = FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, target.order, target.folderName);
            const statusText = isBlog ? (target.blogStatus === FB_VIA_SCAN.BLOG_UPLOADED ? t.blogToggleUploaded : t.blogToggleNotUploaded) : target.status === FB_VIA_UI.STATUS_POSTED ? t.statusPosted : t.statusUnposted;
            return (
              <div key={target.folderName} className={S.DELETE_INFO_BOX}>
                <div className={S.DELETE_ROW_TOP}>
                  <p className={S.DELETE_NAME}>{codeLabel}</p>
                  <span className={S.COUNT_PILL}>{statusText}</span>
                </div>
                <p className={cn(S.DELETE_EMAIL, S.TRUNCATE)} title={target.title}>
                  {target.title}
                </p>
              </div>
            );
          })}
        </div>
        <p className={S.DELETE_HINT}>{hintText} {t.deleteLocalHint}</p>
      </div>
    </Modal>
  );
}

export function FacebookOldItemsCleanupModal({
  isOpen,
  scope,
  allItems,
  todayKey,
  deleting,
  t,
  onClose,
  onConfirm,
}: {
  isOpen: boolean;
  scope: FacebookAssetScope;
  allItems: FacebookPostSummaryOption[];
  todayKey: string;
  deleting: boolean;
  t: FbViaTextSet;
  onClose: () => void;
  onConfirm: (folderNames: string[], hardDelete: boolean) => void;
}) {
  const isBlog = scope === FB_VIA_SCAN.SCOPE_BLOG;
  const [postMode, setPostMode] = useState<FacebookOldPostCleanupMode>(FB_VIA_UI.OLD_POST_MODE_POSTED_OR_BEFORE_TODAY);
  const [blogMode, setBlogMode] = useState<FacebookOldBlogCleanupMode>(FB_VIA_UI.OLD_BLOG_MODE_UPLOADED_ONLY);
  const [hardDelete, setHardDelete] = useState(false);
  const [selectedFolders, setSelectedFolders] = useState<string[]>([]);
  const candidates = useMemo(
    () => (isBlog ? filterOldBlogCandidates(allItems, blogMode, todayKey) : filterOldPostCandidates(allItems, postMode, todayKey)),
    [isBlog, allItems, blogMode, postMode, todayKey],
  );
  useEffect(() => {
    if (!isOpen) return;
    setHardDelete(false);
    setPostMode(FB_VIA_UI.OLD_POST_MODE_POSTED_OR_BEFORE_TODAY);
    setBlogMode(FB_VIA_UI.OLD_BLOG_MODE_UPLOADED_ONLY);
  }, [isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    setSelectedFolders(candidates.map((item) => item.folderName));
  }, [isOpen, candidates]);
  const selectedSet = useMemo(() => new Set(selectedFolders), [selectedFolders]);
  const allCandidatesSelected = candidates.length > 0 && candidates.every((item) => selectedSet.has(item.folderName));
  const toggleFolder = (folderName: string) => {
    setSelectedFolders((current) => (current.includes(folderName) ? current.filter((item) => item !== folderName) : [...current, folderName]));
  };
  const toggleAllCandidates = () => {
    setSelectedFolders(allCandidatesSelected ? [] : candidates.map((item) => item.folderName));
  };
  const modeOptions = useMemo(
    () =>
      isBlog
        ? [
            { key: FB_VIA_UI.OLD_BLOG_MODE_UPLOADED_ONLY, label: t.oldBlogsModeUploadedOnly, count: filterOldBlogCandidates(allItems, FB_VIA_UI.OLD_BLOG_MODE_UPLOADED_ONLY, todayKey).length },
            { key: FB_VIA_UI.OLD_BLOG_MODE_BEFORE_TODAY, label: t.oldBlogsModeBeforeToday, count: filterOldBlogCandidates(allItems, FB_VIA_UI.OLD_BLOG_MODE_BEFORE_TODAY, todayKey).length },
            { key: FB_VIA_UI.OLD_BLOG_MODE_UPLOADED_OR_BEFORE_TODAY, label: t.oldBlogsModeUploadedOrBefore, count: filterOldBlogCandidates(allItems, FB_VIA_UI.OLD_BLOG_MODE_UPLOADED_OR_BEFORE_TODAY, todayKey).length },
          ]
        : [
            { key: FB_VIA_UI.OLD_POST_MODE_POSTED_OR_BEFORE_TODAY, label: t.oldPostsModePostedOrBefore, count: filterOldPostCandidates(allItems, FB_VIA_UI.OLD_POST_MODE_POSTED_OR_BEFORE_TODAY, todayKey).length },
            { key: FB_VIA_UI.OLD_POST_MODE_POSTED_ONLY, label: t.oldPostsModePostedOnly, count: filterOldPostCandidates(allItems, FB_VIA_UI.OLD_POST_MODE_POSTED_ONLY, todayKey).length },
            { key: FB_VIA_UI.OLD_POST_MODE_BEFORE_TODAY, label: t.oldPostsModeBeforeToday, count: filterOldPostCandidates(allItems, FB_VIA_UI.OLD_POST_MODE_BEFORE_TODAY, todayKey).length },
          ],
    [isBlog, allItems, todayKey, t],
  );
  const activeModeKey = isBlog ? blogMode : postMode;
  const hintText = hardDelete ? (isBlog ? t.deleteBlogHardHint : t.deletePostHardHint) : isBlog ? t.deleteBlogTrashHint : t.deletePostTrashHint;
  const actionBase = hardDelete ? t.deleteHardConfirmPrefix : t.remove;
  const confirmLabel = deleting ? t.working : FB_VIA_UI.deleteCountLabel(actionBase, selectedFolders.length);
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isBlog ? t.deleteOldBlogsModalTitle : t.deleteOldPostsModalTitle}
      maxWidth={FB_VIA_UI.MODAL_XL}
      footer={
        <>
          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.cancel} className={S.BTN} disabled={deleting} onClick={onClose}>
            <span className={S.TRUNCATE}>{t.cancel}</span>
          </Button>
          <Button
            variant={FB_VIA_UI.UNSTYLED}
            type={FB_VIA_UI.TYPE_BUTTON}
            title={confirmLabel}
            className={cn(S.BTN, S.BTN_DANGER, S.BTN_PX_4)}
            disabled={deleting || !selectedFolders.length}
            onClick={() => onConfirm(selectedFolders, hardDelete)}>
            {deleting ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <Trash2 className={S.ICON_3_5} />}
            <span className={S.TRUNCATE}>{confirmLabel}</span>
          </Button>
        </>
      }>
      <div className={S.SPACE_Y_4}>
        <div className={PS.OLD_CLEANUP_MODES_ROW}>
          {modeOptions.map((opt) => {
            const active = activeModeKey === opt.key;
            return (
              <Button
                key={opt.key}
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                aria-pressed={active}
                disabled={deleting}
                title={FB_VIA_UI.filterCountLabel(opt.label, opt.count)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => (isBlog ? setBlogMode(opt.key as FacebookOldBlogCleanupMode) : setPostMode(opt.key as FacebookOldPostCleanupMode))}
                className={cn(PS.OLD_CLEANUP_MODE_BTN, active ? PS.OLD_CLEANUP_MODE_ACTIVE : PS.OLD_CLEANUP_MODE_IDLE)}>
                <span className={S.TRUNCATE}>{opt.label}</span>
                <span className={S.COUNT_PILL}>{opt.count}</span>
              </Button>
            );
          })}
        </div>
        <FacebookDeleteModePicker hardDelete={hardDelete} disabled={deleting} t={t} onChange={setHardDelete} />
        {candidates.length > 0 && (
          <div className={S.FIELD_ROW_BETWEEN}>
            <span className={S.BULK_SELECT_COUNT}>{FB_VIA_UI.selectedCountLabel(t.selectedCount, selectedFolders.length)}</span>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              aria-pressed={allCandidatesSelected}
              disabled={deleting}
              title={allCandidatesSelected ? t.clearSelection : t.selectAll}
              onMouseDown={(event) => event.preventDefault()}
              onClick={toggleAllCandidates}
              className={cn(S.SIDEBAR_SELECT_ALL_BTN, allCandidatesSelected && S.BTN_ACTIVE)}>
              <span className={S.TRUNCATE}>{allCandidatesSelected ? t.clearSelection : t.selectAll}</span>
            </Button>
          </div>
        )}
        {!candidates.length ? (
          <div className={PS.OLD_CLEANUP_EMPTY}>{isBlog ? t.oldBlogsEmptyHint : t.oldPostsEmptyHint}</div>
        ) : (
          <div className={S.DELETE_LIST_SCROLL}>
            {candidates.map((item) => {
              const checked = selectedSet.has(item.folderName);
              const codeLabel = FB_VIA_UI.postDisplayTitle(t.postUnitPrefix, item.order, item.folderName);
              const statusText = isBlog ? (item.blogStatus === FB_VIA_SCAN.BLOG_UPLOADED ? t.blogToggleUploaded : t.blogToggleNotUploaded) : item.status === FB_VIA_UI.STATUS_POSTED ? t.statusPosted : t.statusUnposted;
              return (
                <div
                  key={item.folderName}
                  role={FB_VIA_UI.ROLE_CHECKBOX}
                  aria-checked={checked}
                  tabIndex={0}
                  onClick={() => !deleting && toggleFolder(item.folderName)}
                  onKeyDown={(event) => (!deleting && (event.key === FB_VIA_UI.KEY_ENTER || event.key === FB_VIA_UI.KEY_SPACE) ? (event.preventDefault(), toggleFolder(item.folderName)) : undefined)}
                  className={cn(PS.OLD_CLEANUP_ITEM_ROW, checked ? PS.OLD_CLEANUP_ITEM_ON : PS.OLD_CLEANUP_ITEM_OFF)}>
                  <div className={S.FLEX_ITEMS_CENTER_GAP_2_5_MIN_W_0}>
                    <span className={cn(S.VIA_CHECKBOX_BASE, checked ? S.VIA_CHECKBOX_ON : S.VIA_CHECKBOX_OFF)}>{checked ? <Check className={S.ICON_3} /> : null}</span>
                    <div className={S.MIN_W_0}>
                      <p className={S.DELETE_NAME}>{codeLabel}</p>
                      <p className={cn(S.DELETE_EMAIL, S.TRUNCATE)} title={item.title}>
                        {item.title}
                      </p>
                    </div>
                  </div>
                  <span className={S.COUNT_PILL}>{statusText}</span>
                </div>
              );
            })}
          </div>
        )}
        <p className={S.DELETE_HINT}>{hintText} {t.deleteLocalHint}</p>
      </div>
    </Modal>
  );
}
