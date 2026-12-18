import { type FC, type ReactNode, useEffect, useRef, useState } from "react";
import _ from "lodash";
import {
  AlertTriangle,
  Bot,
  ChevronDown,
  ClipboardList,
  Image as ImageIcon,
  LogOut,
  Menu,
  Mic,
  Moon,
  Sparkles,
  Sun,
  Trash2,
  Video,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import WorkflowActivityDialog from "../components/WorkflowActivityDialog.js";
import { API_ROUTES } from "../constants/apiRoutes.js";
import { AppLanguage, AppTheme } from "../constants/enums.js";
import { REFACTOR_CONSTANTS } from "../constants/index.js";
import { SecurityConstants, UIConstants } from "../constants/security.js";
import { STUDIO_TEXTS } from "../constants/studioTheme.js";
import { CINEMATIC_SETUP_TEXTS, COMMON_ACTION_TEXTS, QUOTA_TEXTS } from "../constants/texts.js";
import { WORKFLOW_ACTIVITY_CONFIG, WORKFLOW_ACTIVITY_TEXT } from "../constants/workflowActivity.js";
import { useLicense } from "../contexts/LicenseContext.js";
import { type Lang, translations } from "../lib/lang.js";
import { safeSystemFetch } from "../lib/shared-utils.js";
import { cn } from "../lib/utils.js";
import { Badge, Button, IconButton, Modal, SegmentedTabs, TabButton } from "../shared/ui/index.js";
import { AiPlanningFallbackProvider } from "../types.js";

export interface TopbarProps {
  currentLang: AppLanguage | Lang;
  setLang: (lang: Lang) => void;
  theme: AppTheme | string;
  toggleTheme: () => void;
  isMobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
}

const QuotaPill: FC<{
  icon: ReactNode;
  usage: number;
  limit: number;
  isUnlimited: boolean;
  tooltip: string;
  formatNumber?: boolean;
}> = ({ icon, usage, limit, isUnlimited, tooltip, formatNumber = false }) => {
  const formattedUsage = formatNumber ? usage.toLocaleString() : usage;
  const formattedLimit = isUnlimited ? UIConstants.INFINITY : formatNumber ? limit.toLocaleString() : limit;
  return (
    <Badge size="row" tone="neutral" className="hidden gap-2 xl:inline-flex" title={tooltip}>
      {icon}
      <span className="inline-flex items-center font-mono text-xs font-bold leading-none text-slate-300">
        <span className="text-[var(--studio-accent)]">{formattedUsage}</span>
        <span className="mx-1 text-slate-500">/</span>
        <span className={cn(isUnlimited && "inline-flex items-center text-base leading-none translate-y-[0.5px]")}>{formattedLimit}</span>
      </span>
    </Badge>
  );
};

export default function Topbar({
  currentLang,
  setLang,
  theme,
  toggleTheme,
  isMobileMenuOpen,
  onToggleMobileMenu,
}: TopbarProps) {
  const t = translations[currentLang as Lang];
  const isVietnamese = _.isEqual(currentLang, AppLanguage.VI);
  const langKey = isVietnamese ? UIConstants.LANG_VI : UIConstants.LANG_EN;
  const quotaText = _.get(QUOTA_TEXTS, langKey, QUOTA_TEXTS.VN);
  const { licenseInfo, logoutLicense } = useLicense();

  const [clearingProvider, setClearingProvider] = useState<AiPlanningFallbackProvider | null>(null);
  const [isClearing, setIsClearing] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{ provider: AiPlanningFallbackProvider; name: string; label: string } | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isActivityOpen, setIsActivityOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener(UIConstants.MOUSE_DOWN_EVENT, handleClickOutside);
    }
    return () => document.removeEventListener(UIConstants.MOUSE_DOWN_EVENT, handleClickOutside);
  }, [isDropdownOpen]);

  const planningTexts = CINEMATIC_SETUP_TEXTS[currentLang as Lang] || CINEMATIC_SETUP_TEXTS.vi;
  const roomActions = [
    { provider: AiPlanningFallbackProvider.GeminiChat, name: planningTexts.GEMINI_CHAT_OPTION, label: planningTexts.CLEAR_GEMINI_ROOMS, icon: <Sparkles className="h-4 w-4 text-violet-400" /> },
    { provider: AiPlanningFallbackProvider.GrokChat, name: planningTexts.GROK_CHAT_OPTION, label: planningTexts.CLEAR_GROK_ROOMS, icon: <Zap className="h-4 w-4 text-amber-500" /> },
    { provider: AiPlanningFallbackProvider.ChatGptUi, name: planningTexts.CHATGPT_UI_OPTION, label: planningTexts.CLEAR_CHATGPT_ROOMS, icon: <Bot className="h-4 w-4 text-emerald-500" /> },
    { provider: AiPlanningFallbackProvider.MetaAi, name: planningTexts.META_AI_OPTION, label: planningTexts.CLEAR_META_AI_ROOMS, icon: <Sparkles className="h-4 w-4 text-sky-500" /> },
  ];

  const handleExecuteClearRooms = async () => {
    if (!confirmAction) return;
    const { provider, name } = confirmAction;
    setIsClearing(true);
    setClearingProvider(provider);
    try {
      const response = await safeSystemFetch(API_ROUTES.PIPELINE_CLEAR_CHAT_ROOMS, { provider });
      const successTemplate = response.data?.deletedAll ? planningTexts.CLEAR_ROOM_ALL_SUCCESS : planningTexts.CLEAR_ROOM_SUCCESS;
      const message = (response.success ? successTemplate : planningTexts.CLEAR_ROOM_ERROR)
        .replace(SecurityConstants.PLACEHOLDER_0, name)
        .replace(
          SecurityConstants.PLACEHOLDER_1,
          response.success
            ? _.toString(response.data?.deletedConversationCount || SecurityConstants.ZERO)
            : _.toString(response.error || planningTexts.CLEAR_ROOM_ERROR),
        );
      if (response.success) toast.success(message);
      else toast.error(message);
    } catch (error) {
      toast.error(
        planningTexts.CLEAR_ROOM_ERROR
          .replace(SecurityConstants.PLACEHOLDER_0, name)
          .replace(SecurityConstants.PLACEHOLDER_1, _.toString(_.get(error, "message", SecurityConstants.ZERO))),
      );
    } finally {
      setIsClearing(false);
      setClearingProvider(null);
      setConfirmAction(null);
    }
  };

  const limitVideo = _.get(licenseInfo, SecurityConstants.LIMITS_VIDEO, SecurityConstants.ZERO);
  const limitImage = _.get(licenseInfo, SecurityConstants.LIMITS_IMAGE, SecurityConstants.ZERO);
  const limitVoice = _.get(licenseInfo, SecurityConstants.LIMITS_VOICE, SecurityConstants.ZERO);
  const isUnlimited = Boolean(_.get(licenseInfo, SecurityConstants.LIMITS_UNLIMITED, false));
  const usageVideo = _.get(licenseInfo, SecurityConstants.USAGE_VIDEO, SecurityConstants.ZERO);
  const usageImage = _.get(licenseInfo, SecurityConstants.USAGE_IMAGE, SecurityConstants.ZERO);
  const usageVoice = _.get(licenseInfo, SecurityConstants.USAGE_VOICE, SecurityConstants.ZERO);

  const actionTexts = COMMON_ACTION_TEXTS[isVietnamese ? "vi" : "en"];
  const themeTooltip = _.isEqual(theme, AppTheme.DARK) ? actionTexts.THEME_LIGHT_TOOLTIP : actionTexts.THEME_DARK_TOOLTIP;
  const logoutTooltip = isVietnamese ? SecurityConstants.LOGOUT_KEY_TOOLTIP_VI : SecurityConstants.LOGOUT_KEY_TOOLTIP_EN;
  const activityTitle = WORKFLOW_ACTIVITY_TEXT[isVietnamese ? WORKFLOW_ACTIVITY_CONFIG.LANGUAGES.vi : WORKFLOW_ACTIVITY_CONFIG.LANGUAGES.en].title;

  return (
    <header className="app-header flex h-16 shrink-0 items-center border-b border-slate-800 bg-slate-950 px-3 sm:px-5">
      <div className="flex w-full items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {onToggleMobileMenu && (
            <IconButton
              variant="outline"
              className="studio-menu-button lg:hidden"
              onClick={onToggleMobileMenu}
              aria-expanded={Boolean(isMobileMenuOpen)}
              aria-label={isMobileMenuOpen ? STUDIO_TEXTS[currentLang as Lang].CLOSE_MENU : STUDIO_TEXTS[currentLang as Lang].OPEN_MENU}
            >
              <Menu className="h-4 w-4" />
            </IconButton>
          )}
          <h1 className="flex min-w-0 items-center gap-2 text-sm font-extrabold text-slate-100 sm:text-base">
            <span className="truncate">{t.appTitle}</span>
            <Badge size="row" tone="accent" className="hidden sm:inline-flex">
              <Sparkles className="h-3.5 w-3.5" />
              {t.v2_4_PRO}
            </Badge>
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <QuotaPill icon={<Video className="h-4 w-4 shrink-0 text-[var(--studio-accent)]" />} usage={usageVideo} limit={limitVideo} isUnlimited={isUnlimited} tooltip={quotaText.VIDEO_TOOLTIP} />
          <QuotaPill icon={<ImageIcon className="h-4 w-4 shrink-0 text-emerald-500" />} usage={usageImage} limit={limitImage} isUnlimited={isUnlimited} tooltip={quotaText.IMAGE_TOOLTIP} />
          <QuotaPill icon={<Mic className="h-4 w-4 shrink-0 text-[var(--studio-accent)]" />} usage={usageVoice} limit={limitVoice} isUnlimited={isUnlimited} tooltip={quotaText.VOICE_TOOLTIP} formatNumber />

          <IconButton variant="outline" onClick={() => setIsActivityOpen(true)} title={activityTitle} aria-label={activityTitle}>
            <ClipboardList className="h-4 w-4" />
          </IconButton>

          <div className="relative shrink-0" ref={dropdownRef}>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              title={planningTexts.CLEAR_AI_SESSIONS}
              aria-label={planningTexts.CLEAR_AI_SESSIONS}
              aria-expanded={isDropdownOpen}
            >
              <Trash2 className="h-4 w-4 shrink-0 text-rose-500" />
              <span className="hidden sm:inline">{planningTexts.CLEAR_AI_SHORT}</span>
              <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform", isDropdownOpen && "rotate-180")} />
            </Button>

            {isDropdownOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-2.5 shadow-none"
              >
                <div className="mb-2 flex h-10 items-center gap-1.5 border-b border-[var(--studio-border)] px-2 text-xs font-bold text-[var(--studio-text)]">
                  <Trash2 className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                  <span className="truncate">{planningTexts.CLEAR_AI_MENU}</span>
                </div>
                <div className="space-y-1.5">
                  {_.map(roomActions, (action) => (
                    <div
                      key={action.provider}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-2.5 py-1.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {action.icon}
                        <span className="truncate text-xs font-bold text-[var(--studio-text)]">{action.name}</span>
                      </div>
                      <IconButton
                        variant="danger"
                        disabled={!_.isNull(clearingProvider)}
                        onClick={() => {
                          setIsDropdownOpen(false);
                          setConfirmAction(action);
                        }}
                        title={planningTexts.CLEAR_ROOM_TOOLTIP.replace(SecurityConstants.PLACEHOLDER_0, action.name)}
                        aria-label={action.label}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <IconButton variant="outline" onClick={toggleTheme} title={themeTooltip} aria-label={themeTooltip}>
            {_.isEqual(theme, AppTheme.DARK) ? <Sun className="h-4 w-4 text-[var(--studio-accent)]" /> : <Moon className="h-4 w-4 text-[var(--studio-accent)]" />}
          </IconButton>

          <SegmentedTabs>
            {_.map(_.values(AppLanguage), (langCode) => (
              <TabButton key={langCode} selected={_.isEqual(currentLang, langCode)} onClick={() => setLang(langCode as Lang)}>
                {langCode.toUpperCase()}
              </TabButton>
            ))}
          </SegmentedTabs>

          <IconButton variant="outline" onClick={logoutLicense} title={logoutTooltip} aria-label={logoutTooltip}>
            <LogOut className="h-4 w-4 text-rose-500" />
          </IconButton>
        </div>
      </div>

      <WorkflowActivityDialog
        isOpen={isActivityOpen}
        onClose={() => setIsActivityOpen(false)}
        language={isVietnamese ? WORKFLOW_ACTIVITY_CONFIG.LANGUAGES.vi : WORKFLOW_ACTIVITY_CONFIG.LANGUAGES.en}
      />

      <Modal
        isOpen={!_.isNull(confirmAction)}
        onClose={() => {
          if (!isClearing && _.isNull(clearingProvider)) setConfirmAction(null);
        }}
        maxWidth="md"
        title={
          <span className="inline-flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            <Trash2 className="h-4 w-4 shrink-0 text-rose-500" />
            <span className="truncate">{planningTexts.CONFIRM_ROOM_CLEANUP}</span>
          </span>
        }
        footer={
          <>
            <Button variant="secondary" disabled={isClearing || !_.isNull(clearingProvider)} onClick={() => setConfirmAction(null)}>
              {t.cancel || planningTexts.CANCEL_FALLBACK}
            </Button>
            <Button variant="danger" isLoading={isClearing || !_.isNull(clearingProvider)} onClick={handleExecuteClearRooms}>
              {t.delete || planningTexts.DELETE_NOW_FALLBACK}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-xs font-medium leading-relaxed text-slate-200 sm:text-sm">
            {planningTexts.CLEAR_ROOM_CONFIRM.replace(SecurityConstants.PLACEHOLDER_0, confirmAction?.name || REFACTOR_CONSTANTS.VD_EMPTY_STRING)}
          </p>
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs font-medium text-slate-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <span>{planningTexts.CLEAR_ROOM_RESOURCE_NOTICE}</span>
          </div>
        </div>
      </Modal>
    </header>
  );
}
