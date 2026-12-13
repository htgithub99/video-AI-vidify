import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, Check, CheckCircle2, ClipboardPaste, Copy, Eye, EyeOff, FileText, FolderOpen, Globe2, KeyRound, Mail, Pencil, Plus, Shield, ShieldCheck, Users } from "lucide-react";
import { LoadingIcon } from "../../../components/common/LoadingIcon.js";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import { StudioInput, StudioTextarea } from "../../../components/ui/Studio.js";
import { FB_VIA_PARSER, FB_VIA_SAMPLE, FB_VIA_STYLES as S, FB_VIA_UI, type FbViaTextSet } from "../../../constants/facebookVia.js";
import { SOURCE_BROWSER_TEXT_SYMBOL } from "../../../constants/sourceText.js";
import { cn } from "../../../lib/utils.js";
import type { FacebookViaAccountFields, FacebookViaInput } from "../../../types/facebookVia";
import { formatFacebookAccountVia, parseFacebookAccountVia } from "../lib/facebookViaParser";
import { FacebookPageCatalogChecklist } from "./FacebookAssignPagesModal.js";
const CopyIconButton = ({ value, copyKey, copiedKey, label, onCopy }: { value: string; copyKey: string; copiedKey: string | null; label: string; onCopy: (text: string, key: string) => void }) => (
  <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={label} aria-label={label} disabled={!value.trim()} onMouseDown={(event) => event.preventDefault()} onClick={() => onCopy(value, copyKey)} className={S.INPUT_ICON_BTN}>
    {copiedKey === copyKey ? <CheckCircle2 className={S.ICON_3_5_EMERALD} /> : <Copy className={S.ICON_3_5} />}
  </Button>
);
const RevealPasswordButton = ({ visible, showLabel, hideLabel, onToggle }: { visible: boolean; showLabel: string; hideLabel: string; onToggle: () => void }) => {
  const title = visible ? hideLabel : showLabel;
  return (
    <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={title} aria-label={title} onMouseDown={(event) => event.preventDefault()} onClick={onToggle} className={S.INPUT_ICON_BTN}>
      {visible ? <EyeOff className={S.ICON_3_5} /> : <Eye className={S.ICON_3_5} />}
    </Button>
  );
};
export function FacebookViaFormModal({
  isOpen,
  isEdit,
  editingViaId,
  detailLoading,
  saving,
  pickingFolder,
  formError,
  form,
  credentials,
  copiedKey,
  t,
  onChangeForm,
  onChangeCredentials,
  onCopy,
  onPickFolder,
  onClose,
  onSubmit,
}: {
  isOpen: boolean;
  isEdit: boolean;
  editingViaId?: string | null;
  detailLoading: boolean;
  saving: boolean;
  pickingFolder: boolean;
  formError: string;
  form: FacebookViaInput;
  credentials: FacebookViaAccountFields;
  copiedKey: string | null;
  t: FbViaTextSet;
  onChangeForm: (patch: Partial<FacebookViaInput>) => void;
  onChangeCredentials: (patch: Partial<FacebookViaAccountFields>) => void;
  onCopy: (text: string, key: string) => void;
  onPickFolder: () => void;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
}) {
  const [showFbPassword, setShowFbPassword] = useState(false);
  const [showEmailPassword, setShowEmailPassword] = useState(false);
  useEffect(() => {
    if (!isOpen) {
      setShowFbPassword(false);
      setShowEmailPassword(false);
    }
  }, [isOpen]);
  const assembledViaString = useMemo(() => formatFacebookAccountVia(credentials) || form.via.trim(), [credentials, form.via]);
  const applyRawViaString = (raw: string) => {
    const hasPipe = raw.includes(FB_VIA_PARSER.PIPE);
    const parsed = hasPipe ? parseFacebookAccountVia(raw) : null;
    const autoLabel = !isEdit && !form.label.trim() && parsed?.uid ? FB_VIA_UI.autoViaLabel(parsed.uid) : form.label;
    onChangeForm({ via: raw, label: autoLabel, clearAccount: false });
    if (!parsed) return;
    onChangeCredentials({ uid: parsed.uid, password: parsed.password, twoFactor: parsed.twoFactor, email: parsed.email, emailPassword: parsed.emailPassword, secondaryMail: parsed.secondaryMail || credentials.secondaryMail, cookie: parsed.cookie, userAgent: parsed.userAgent });
  };
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className={S.MODAL_TITLE_WRAP}>
          <div className={S.MODAL_TITLE_ICON}>{isEdit ? <Pencil className={S.ICON_4} /> : <Plus className={S.ICON_4} />}</div>
          <div className={S.MIN_W_0_LEFT}>
            <span className={S.MODAL_TITLE_TEXT}>{isEdit ? t.editTitle : t.add}</span>
            <p className={S.MODAL_TITLE_SUB}>{isEdit ? t.editSubtitle : t.addSubtitle}</p>
          </div>
        </div>
      }
      maxWidth={FB_VIA_UI.MODAL_3XL}>
      <form onSubmit={onSubmit} className={S.MODAL_FORM_SHELL}>
        {isEdit && detailLoading ? (
          <div role={FB_VIA_UI.ROLE_STATUS} className={S.MODAL_DETAIL_LOADING_BOX}>
            <div className={S.MODAL_LOADING_ICON_WRAP}>
              <LoadingIcon className={S.ICON_6_SPIN_PURPLE} />
            </div>
            <p className={S.MODAL_LOADING_TITLE}>{t.loadingViaDetail}</p>
            <p className={S.MODAL_LOADING_SUB}>{t.working}</p>
          </div>
        ) : (
          <div className={S.MODAL_SCROLL_BODY}>
            <div className={S.FIELD}>
              <label htmlFor={FB_VIA_UI.FIELD_ID_LABEL} className={S.FIELD_HEAD}>
                <Users className={S.ICON_3_5_PURPLE} />
                <span>{t.label}</span>
                <span className={S.REQUIRED_STAR}>{SOURCE_BROWSER_TEXT_SYMBOL}</span>
              </label>
              <StudioInput id={FB_VIA_UI.FIELD_ID_LABEL} autoFocus maxLength={120} value={form.label} placeholder={t.labelPlaceholder} onChange={(event) => onChangeForm({ label: event.target.value })} className={S.CONTROL} />
            </div>
            <div className={S.FIELD}>
              <div className={S.FIELD_ROW_BETWEEN}>
                <label htmlFor={FB_VIA_UI.FIELD_ID_VIA} className={S.FIELD_HEAD}>
                  <KeyRound className={S.ICON_3_5_AMBER} />
                  <span>{t.quickPasteLabel}</span>
                </label>
                <div className={S.QUICK_PASTE_ACTIONS}>
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    title={t.copyViaString}
                    disabled={!assembledViaString}
                    className={cn(S.INLINE_COPY_BTN, copiedKey === FB_VIA_UI.COPY_KEY_RAW_VIA && S.BTN_ACTIVE)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      onCopy(assembledViaString, FB_VIA_UI.COPY_KEY_RAW_VIA);
                    }}>
                    {copiedKey === FB_VIA_UI.COPY_KEY_RAW_VIA ? <CheckCircle2 className={S.ICON_3_5_EMERALD} /> : <Copy className={S.ICON_3_5} />}
                    <span className={S.TRUNCATE}>{t.copyViaString}</span>
                  </Button>
                  <Button
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    title={t.viaSample}
                    className={S.SAMPLE_BTN}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      applyRawViaString(FB_VIA_SAMPLE);
                    }}>
                    <ClipboardPaste className={S.ICON_3_5} />
                    <span className={S.TRUNCATE}>{t.viaSample}</span>
                  </Button>
                </div>
              </div>
              <StudioTextarea id={FB_VIA_UI.FIELD_ID_VIA} rows={2} placeholder={t.quickPastePlaceholder} value={form.via} onChange={(event) => applyRawViaString(event.target.value)} className={cn(S.CONTROL, S.CONTROL_MONO)} />
              <span className={S.FIELD_HINT}>{t.viaHint}</span>
            </div>
            <div className={S.CRED_SECTION}>
              <div className={S.CRED_SECTION_HEAD}>
                <span className={S.CRED_SECTION_TITLE}>
                  <ShieldCheck className={S.ICON_3_5_PURPLE} />
                  <span>{t.credSectionTitle}</span>
                </span>
              </div>
              <div className={S.CRED_GRID}>
                <div className={S.FIELD}>
                  <label htmlFor={FB_VIA_UI.FIELD_ID_UID} className={S.FIELD_HEAD}>
                    <Users className={S.ICON_3_5_PURPLE} />
                    <span>{t.uidLabel}</span>
                  </label>
                  <div className={S.INPUT_WRAP}>
                    <StudioInput id={FB_VIA_UI.FIELD_ID_UID} value={credentials.uid} placeholder={t.uidPlaceholder} onChange={(event) => onChangeCredentials({ uid: event.target.value })} className={cn(S.CONTROL, S.CONTROL_MONO, S.CONTROL_PR_1)} />
                    <div className={S.INPUT_ACTIONS}>
                      <CopyIconButton value={credentials.uid} copyKey={FB_VIA_UI.COPY_KEY_UID} copiedKey={copiedKey} label={t.copy} onCopy={onCopy} />
                    </div>
                  </div>
                </div>
                <div className={S.FIELD}>
                  <label htmlFor={FB_VIA_UI.FIELD_ID_FB_PASS} className={S.FIELD_HEAD}>
                    <KeyRound className={S.ICON_3_5_AMBER} />
                    <span>{t.fbPasswordLabel}</span>
                  </label>
                  <div className={S.INPUT_WRAP}>
                    <StudioInput id={FB_VIA_UI.FIELD_ID_FB_PASS} type={showFbPassword ? FB_VIA_UI.TYPE_TEXT : FB_VIA_UI.TYPE_PASSWORD} value={credentials.password} placeholder={t.fbPasswordPlaceholder} onChange={(event) => onChangeCredentials({ password: event.target.value })} className={cn(S.CONTROL, S.CONTROL_MONO, S.CONTROL_PR_2)} />
                    <div className={S.INPUT_ACTIONS}>
                      <RevealPasswordButton visible={showFbPassword} showLabel={t.showPassword} hideLabel={t.hidePassword} onToggle={() => setShowFbPassword((value) => !value)} />
                      <CopyIconButton value={credentials.password} copyKey={FB_VIA_UI.COPY_KEY_FB_PASS} copiedKey={copiedKey} label={t.copy} onCopy={onCopy} />
                    </div>
                  </div>
                </div>
                <div className={S.FIELD}>
                  <label htmlFor={FB_VIA_UI.FIELD_ID_2FA} className={S.FIELD_HEAD}>
                    <ShieldCheck className={S.ICON_3_5_AMBER} />
                    <span>{t.twoFactorLabel}</span>
                  </label>
                  <div className={S.INPUT_WRAP}>
                    <StudioInput id={FB_VIA_UI.FIELD_ID_2FA} value={credentials.twoFactor} placeholder={t.twoFactorPlaceholder} onChange={(event) => onChangeCredentials({ twoFactor: event.target.value })} className={cn(S.CONTROL, S.CONTROL_MONO, S.CONTROL_PR_1)} />
                    <div className={S.INPUT_ACTIONS}>
                      <CopyIconButton value={credentials.twoFactor} copyKey={FB_VIA_UI.COPY_KEY_2FA} copiedKey={copiedKey} label={t.copy} onCopy={onCopy} />
                    </div>
                  </div>
                </div>
                <div className={S.FIELD}>
                  <label htmlFor={FB_VIA_UI.FIELD_ID_SUB_MAIL} className={S.FIELD_HEAD}>
                    <Mail className={S.ICON_3_5_FILE} />
                    <span>{t.secondaryMailLabel}</span>
                  </label>
                  <div className={S.INPUT_WRAP}>
                    <StudioInput id={FB_VIA_UI.FIELD_ID_SUB_MAIL} value={credentials.secondaryMail} placeholder={t.secondaryMailPlaceholder} onChange={(event) => onChangeCredentials({ secondaryMail: event.target.value })} className={cn(S.CONTROL, S.CONTROL_MONO, S.CONTROL_PR_1)} />
                    <div className={S.INPUT_ACTIONS}>
                      <CopyIconButton value={credentials.secondaryMail} copyKey={FB_VIA_UI.COPY_KEY_SUB_MAIL} copiedKey={copiedKey} label={t.copy} onCopy={onCopy} />
                    </div>
                  </div>
                </div>
                <div className={S.FIELD}>
                  <label htmlFor={FB_VIA_UI.FIELD_ID_EMAIL} className={S.FIELD_HEAD}>
                    <Mail className={S.ICON_3_5_PINK} />
                    <span>{t.emailDetailLabel}</span>
                  </label>
                  <div className={S.INPUT_WRAP}>
                    <StudioInput id={FB_VIA_UI.FIELD_ID_EMAIL} value={credentials.email} placeholder={t.emailPlaceholder} onChange={(event) => onChangeCredentials({ email: event.target.value })} className={cn(S.CONTROL, S.CONTROL_MONO, S.CONTROL_PR_1)} />
                    <div className={S.INPUT_ACTIONS}>
                      <CopyIconButton value={credentials.email} copyKey={FB_VIA_UI.COPY_KEY_EMAIL} copiedKey={copiedKey} label={t.copy} onCopy={onCopy} />
                    </div>
                  </div>
                </div>
                <div className={S.FIELD}>
                  <label htmlFor={FB_VIA_UI.FIELD_ID_EMAIL_PASS} className={S.FIELD_HEAD}>
                    <KeyRound className={S.ICON_3_5_PINK} />
                    <span>{t.emailPasswordLabel}</span>
                  </label>
                  <div className={S.INPUT_WRAP}>
                    <StudioInput id={FB_VIA_UI.FIELD_ID_EMAIL_PASS} type={showEmailPassword ? FB_VIA_UI.TYPE_TEXT : FB_VIA_UI.TYPE_PASSWORD} value={credentials.emailPassword} placeholder={t.emailPasswordPlaceholder} onChange={(event) => onChangeCredentials({ emailPassword: event.target.value })} className={cn(S.CONTROL, S.CONTROL_MONO, S.CONTROL_PR_2)} />
                    <div className={S.INPUT_ACTIONS}>
                      <RevealPasswordButton visible={showEmailPassword} showLabel={t.showPassword} hideLabel={t.hidePassword} onToggle={() => setShowEmailPassword((value) => !value)} />
                      <CopyIconButton value={credentials.emailPassword} copyKey={FB_VIA_UI.COPY_KEY_EMAIL_PASS} copiedKey={copiedKey} label={t.copy} onCopy={onCopy} />
                    </div>
                  </div>
                </div>
                <div className={S.FIELD}>
                  <div className={S.FIELD_ROW_BETWEEN}>
                    <label htmlFor={FB_VIA_UI.FIELD_ID_PROXY} className={S.FIELD_HEAD}>
                      <Shield className={S.ICON_3_5_INDIGO} />
                      <span>{t.proxyLabel}</span>
                    </label>
                    <span className={S.OPTIONAL_TAG}>{t.optional}</span>
                  </div>
                  <div className={S.INPUT_WRAP}>
                    <StudioInput id={FB_VIA_UI.FIELD_ID_PROXY} placeholder={t.proxyPlaceholder} value={form.proxy} onChange={(event) => onChangeForm({ proxy: event.target.value, clearProxy: false })} className={cn(S.CONTROL, S.CONTROL_MONO, S.CONTROL_PR_1)} />
                    <div className={S.INPUT_ACTIONS}>
                      <CopyIconButton value={form.proxy} copyKey={FB_VIA_UI.COPY_KEY_PROXY} copiedKey={copiedKey} label={t.copy} onCopy={onCopy} />
                    </div>
                  </div>
                </div>
                <div className={S.FIELD}>
                  <label htmlFor={FB_VIA_UI.FIELD_ID_UA} className={S.FIELD_HEAD}>
                    <Globe2 className={S.ICON_3_5_EMERALD} />
                    <span>{t.userAgentLabel}</span>
                  </label>
                  <div className={S.INPUT_WRAP}>
                    <StudioInput id={FB_VIA_UI.FIELD_ID_UA} placeholder={t.userAgentPlaceholder} value={credentials.userAgent} onChange={(event) => onChangeCredentials({ userAgent: event.target.value })} className={cn(S.CONTROL, S.CONTROL_MONO, S.CONTROL_PR_1)} />
                    <div className={S.INPUT_ACTIONS}>
                      <CopyIconButton value={credentials.userAgent} copyKey={FB_VIA_UI.COPY_KEY_UA} copiedKey={copiedKey} label={t.copy} onCopy={onCopy} />
                    </div>
                  </div>
                </div>
              </div>
              <div className={S.FIELD}>
                <div className={S.FIELD_ROW_BETWEEN}>
                  <label htmlFor={FB_VIA_UI.FIELD_ID_COOKIE} className={S.FIELD_HEAD}>
                    <KeyRound className={S.ICON_3_5_EMERALD} />
                    <span>{t.cookieLabel}</span>
                  </label>
                  <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.copy} disabled={!credentials.cookie.trim()} className={cn(S.INLINE_COPY_BTN, copiedKey === FB_VIA_UI.COPY_KEY_COOKIE && S.BTN_ACTIVE)} onMouseDown={(event) => event.preventDefault()} onClick={() => onCopy(credentials.cookie, FB_VIA_UI.COPY_KEY_COOKIE)}>
                    {copiedKey === FB_VIA_UI.COPY_KEY_COOKIE ? <CheckCircle2 className={S.ICON_3_5_EMERALD} /> : <Copy className={S.ICON_3_5} />}
                    <span className={S.TRUNCATE}>{t.copy}</span>
                  </Button>
                </div>
                <StudioTextarea id={FB_VIA_UI.FIELD_ID_COOKIE} rows={2} placeholder={t.cookiePlaceholder} value={credentials.cookie} onChange={(event) => onChangeCredentials({ cookie: event.target.value })} className={cn(S.CONTROL, S.CONTROL_MONO)} />
              </div>
            </div>
            <div className={S.FIELD}>
              <label htmlFor={FB_VIA_UI.FIELD_ID_FOLDER} className={S.FIELD_HEAD}>
                <FolderOpen className={S.ICON_3_5_PURPLE} />
                <span>{t.parentFolder}</span>
              </label>
              <div className={S.FLEX_GAP_2}>
                <div className={cn(S.INPUT_WRAP, S.CONTROL_FLEX)}>
                  <StudioInput id={FB_VIA_UI.FIELD_ID_FOLDER} value={form.parentFolder} onChange={(event) => onChangeForm({ parentFolder: event.target.value })} className={cn(S.CONTROL, S.CONTROL_PR_1)} placeholder={FB_VIA_UI.PLACEHOLDER_PARENT_FOLDER} />
                  <div className={S.INPUT_ACTIONS}>
                    <CopyIconButton value={form.parentFolder} copyKey={FB_VIA_UI.COPY_KEY_FOLDER} copiedKey={copiedKey} label={t.copy} onCopy={onCopy} />
                  </div>
                </div>
                <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.pickFolder} className={cn(S.BTN, S.BTN_PICK_FOLDER)} onClick={onPickFolder} disabled={pickingFolder}>
                  {pickingFolder ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <FolderOpen className={S.ICON_3_5} />}
                  <span className={S.TRUNCATE}>{t.pickFolder}</span>
                </Button>
              </div>
              <span className={S.FIELD_HINT}>{t.parentFolderHint}</span>
            </div>
            <FacebookPageCatalogChecklist folder={form.parentFolder} currentViaId={editingViaId} selectedFolders={form.assignedPageFolders || []} t={t} onChangeSelected={(nextFolders) => onChangeForm({ assignedPageFolders: nextFolders })} />
            <div className={S.FIELD}>
              <div className={S.FIELD_ROW_BETWEEN}>
                <label htmlFor={FB_VIA_UI.FIELD_ID_NOTES} className={S.FIELD_HEAD}>
                  <FileText className={S.ICON_3_5_FILE} />
                  <span>{t.notes}</span>
                </label>
                <span className={S.OPTIONAL_TAG}>{t.optional}</span>
              </div>
              <StudioTextarea id={FB_VIA_UI.FIELD_ID_NOTES} rows={2} value={form.notes} onChange={(event) => onChangeForm({ notes: event.target.value })} className={S.CONTROL} />
            </div>
            {formError && (
              <div role={FB_VIA_UI.ROLE_ALERT} className={S.FORM_ERROR_BOX}>
                <AlertTriangle className={S.ICON_4_ROSE} />
                <span>{formError}</span>
              </div>
            )}
          </div>
        )}
        <div className={S.MODAL_PINNED_FOOTER}>
          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_BUTTON} title={t.cancel} className={S.BTN} disabled={saving} onClick={onClose}>
            <span className={S.TRUNCATE}>{t.cancel}</span>
          </Button>
          <Button variant={FB_VIA_UI.UNSTYLED} type={FB_VIA_UI.TYPE_SUBMIT} title={saving ? t.working : t.save} className={cn(S.BTN, S.BTN_PRIMARY, S.BTN_SAVE_MODAL)} disabled={saving || detailLoading}>
            {saving ? <LoadingIcon className={S.ICON_3_5_SPIN} /> : <Check className={S.ICON_3_5_SHRINK} />}
            <span className={S.TRUNCATE}>{saving ? t.working : t.save}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}
