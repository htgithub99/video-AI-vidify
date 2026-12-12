import { useMemo, type FormEvent } from "react";
import { AlertTriangle, Check, CheckCircle2, ClipboardPaste, Download, FolderOpen, KeyRound, Mail, ShieldCheck, Users, XCircle } from "lucide-react";
import { LoadingIcon } from "../../../components/common/LoadingIcon.js";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import { StudioInput, StudioTextarea } from "../../../components/ui/Studio.js";
import { FB_VIA_BULK_SAMPLE, FB_VIA_STYLES as S, FB_VIA_UI, type FbViaTextSet } from "../../../constants/facebookVia.js";
import { cn } from "../../../lib/utils.js";
import { parseFacebookViaImport, type FacebookViaImportRow } from "../lib/facebookViaParser";
import { FacebookCollapsibleChips, type FacebookChipEntry } from "./FacebookCollapsibleChips.js";
export function FacebookViaBulkImportModal({
  isOpen,
  saving,
  pickingFolder,
  importText,
  parentFolder,
  importError,
  t,
  onChangeText,
  onChangeFolder,
  onPickFolder,
  onClose,
  onSubmit,
}: {
  isOpen: boolean;
  saving: boolean;
  pickingFolder: boolean;
  importText: string;
  parentFolder: string;
  importError: string;
  t: FbViaTextSet;
  onChangeText: (value: string) => void;
  onChangeFolder: (value: string) => void;
  onPickFolder: () => void;
  onClose: () => void;
  onSubmit: (rows: FacebookViaImportRow[]) => void;
}) {
  const rows = useMemo(() => parseFacebookViaImport(importText, parentFolder), [importText, parentFolder]);
  const validCount = useMemo(() => rows.filter((row) => Boolean(row.input && !row.error)).length, [rows]);
  const invalidCount = rows.length - validCount;
  const tooMany = rows.length > FB_VIA_UI.IMPORT_MAX_ROWS;
  const canSubmit = !saving && validCount > 0 && invalidCount === 0 && !tooMany;
  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    onSubmit(rows);
  };
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className={S.MODAL_TITLE_WRAP}>
          <div className={S.MODAL_TITLE_ICON}>
            <Download className={S.ICON_4} />
          </div>
          <div className={S.MIN_W_0_LEFT}>
            <span className={S.MODAL_TITLE_TEXT}>{t.import}</span>
            <p className={S.MODAL_TITLE_SUB}>{t.importSubtitle}</p>
          </div>
        </div>
      }
      maxWidth={FB_VIA_UI.MODAL_3XL}>
      <form onSubmit={handleFormSubmit} className={S.MODAL_FORM_SHELL}>
        <div className={S.MODAL_SCROLL_BODY}>
          <div className={S.FIELD}>
            <div className={S.FIELD_ROW_BETWEEN}>
              <label htmlFor={FB_VIA_UI.FIELD_ID_BULK_TEXT} className={S.FIELD_HEAD}>
                <Users className={S.ICON_3_5_PURPLE} />
                <span>{t.viaLabel}</span>
              </label>
              <Button
                variant={FB_VIA_UI.UNSTYLED}
                type={FB_VIA_UI.TYPE_BUTTON}
                title={t.viaSample}
                className={S.SAMPLE_BTN}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onChangeText(FB_VIA_BULK_SAMPLE);
                }}>
                <ClipboardPaste className={S.ICON_3_5} />
                <span className={S.TRUNCATE}>{t.viaSample}</span>
              </Button>
            </div>
            <StudioTextarea id={FB_VIA_UI.FIELD_ID_BULK_TEXT} autoFocus rows={6} spellCheck={false} autoComplete={FB_VIA_UI.AUTO_COMPLETE_OFF} value={importText} placeholder={t.importPlaceholder} onChange={(event) => onChangeText(event.target.value)} className={cn(S.CONTROL, S.CONTROL_MONO)} />
            <span className={S.FIELD_HINT}>{t.importHint}</span>
          </div>
          <div className={S.FIELD}>
            <div className={S.FIELD_ROW_BETWEEN}>
              <label htmlFor={FB_VIA_UI.FIELD_ID_BULK_FOLDER} className={S.FIELD_HEAD}>
                <FolderOpen className={S.ICON_3_5_PURPLE} />
                <span>{t.importFolderLabel}</span>
              </label>
              <span className={S.OPTIONAL_TAG}>{t.optional}</span>
            </div>
            <div className={S.FLEX_GAP_2}>
              <StudioInput id={FB_VIA_UI.FIELD_ID_BULK_FOLDER} value={parentFolder} onChange={(event) => onChangeFolder(event.target.value)} className={cn(S.CONTROL, S.CONTROL_FLEX)} placeholder={FB_VIA_UI.PLACEHOLDER_PARENT_FOLDER} />
              <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.pickFolder} className={cn(S.BTN, S.BTN_PICK_FOLDER)} onClick={onPickFolder} disabled={pickingFolder || saving}>
                {pickingFolder ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <FolderOpen className={S.ICON_3_5} />}
                <span className={S.TRUNCATE}>{t.pickFolder}</span>
              </Button>
            </div>
          </div>
          <div className={S.BULK_PREVIEW_BOX}>
            <div className={S.BULK_PREVIEW_HEAD}>
              <span>{t.preview}</span>
              <span className={S.BULK_PREVIEW_COUNTS}>
                <span className={S.BULK_COUNT_VALID}>{FB_VIA_UI.countLabel(validCount, t.valid)}</span>
                <span className={S.BULK_COUNT_SEP}>{FB_VIA_UI.BULK_COUNT_DOT}</span>
                <span className={S.BULK_COUNT_INVALID}>{FB_VIA_UI.countLabel(invalidCount, t.invalid)}</span>
              </span>
            </div>
            <div className={S.BULK_PREVIEW_LIST}>
              {!rows.length && <p className={S.BULK_PREVIEW_EMPTY}>{t.importEmpty}</p>}
              {rows.map((row) => {
                if (row.error) {
                  return (
                    <div key={row.line} className={S.BULK_ROW_ERROR_LINE}>
                      <span className={S.BULK_LINE_NUM}>{FB_VIA_UI.lineLabel(t.line, row.line)}</span>
                      <span className={S.BULK_ROW_ERROR} title={row.error}>
                        {row.error}
                      </span>
                      <XCircle className={S.ICON_3_5_ROSE_SHRINK} />
                    </div>
                  );
                }
                const rowTagItems = (
                  [
                    row.email
                      ? {
                          key: FB_VIA_UI.CHIP_KEY_EMAIL,
                          node: (
                            <span className={S.BULK_ROW_UID} title={row.email}>
                              {row.email}
                            </span>
                          ),
                        }
                      : null,
                    row.hasCookie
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
                    row.hasTwoFactor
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
                    row.hasSecondaryMail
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
                  ] as Array<FacebookChipEntry | null>
                ).filter((entry): entry is FacebookChipEntry => Boolean(entry));
                return (
                  <FacebookCollapsibleChips
                    key={row.line}
                    t={t}
                    compact
                    items={rowTagItems}
                    wrapperClassName={S.BULK_PREVIEW_ROW}
                    className={S.BULK_ROW_HEAD}
                    primaryGroupClassName={S.BULK_ROW_HEAD_LEFT}
                    overflowRowClassName={S.BULK_ROW_SUB}
                    leading={
                      <>
                        <span className={S.BULK_LINE_NUM}>{FB_VIA_UI.lineLabel(t.line, row.line)}</span>
                        <span className={S.BULK_ROW_LABEL} title={row.label}>
                          {row.label}
                        </span>
                      </>
                    }
                    trailing={<CheckCircle2 className={S.ICON_3_5_EMERALD_SHRINK} />}
                  />
                );
              })}
            </div>
          </div>
          {tooMany && (
            <div role={FB_VIA_UI.ROLE_ALERT} className={S.FORM_ERROR_BOX}>
              <AlertTriangle className={S.ICON_4_ROSE} />
              <span>{t.importTooMany}</span>
            </div>
          )}
          {importError && (
            <div role={FB_VIA_UI.ROLE_ALERT} className={S.FORM_ERROR_BOX}>
              <AlertTriangle className={S.ICON_4_ROSE} />
              <span>{importError}</span>
            </div>
          )}
        </div>
        <div className={S.MODAL_PINNED_FOOTER}>
          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.cancel} className={S.BTN} disabled={saving} onClick={onClose}>
            <span className={S.TRUNCATE}>{t.cancel}</span>
          </Button>
          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_SUBMIT} title={saving ? t.working : t.importConfirm} className={cn(S.BTN, S.BTN_PRIMARY, S.BTN_SAVE_MODAL)} disabled={!canSubmit}>
            {saving ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <Check className={S.ICON_3_5_SHRINK} />}
            <span className={S.TRUNCATE}>{saving ? t.working : t.importConfirm}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}
