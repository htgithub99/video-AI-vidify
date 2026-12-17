import { FC, ReactNode } from "react";
import _ from "lodash";
import {
  ArrowUpRight,
  Film,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  type LucideIcon,
  Mic,
  Music2,
  Repeat,
  Scissors,
  Settings,
  Shuffle,
  Sparkles,
  Users,
  Video,
  Zap,
} from "lucide-react";
import { Badge, StudioCanvas, StudioCard, StudioHeader, StudioPage } from "../../../components/ui/Studio.js";
import { Button } from "../../../components/ui/Button";
import { LoadingIcon } from "../../../components/common/LoadingIcon";
import { AppLanguage, AppTab } from "../../../constants/enums";
import { PlanType, SecurityConstants, UIConstants } from "../../../constants/security";
import { QUOTA_TEXTS, SIDEBAR_TEXTS, UI_COMMON_TEXTS } from "../../../constants/texts";
import { useLicense } from "../../../contexts/LicenseContext";
import { Lang, translations } from "../../../lib/lang";

interface DashboardViewProps {
  currentLang: Lang;
  onNavigateTab: (tab: AppTab) => void;
}

interface QuotaRowProps {
  icon: ReactNode;
  label: string;
  usage: number;
  limit: number;
  isUnlimited: boolean;
  unlimitedLabel: string;
  formatNumber?: boolean;
}

const QuotaStatRow: FC<QuotaRowProps> = ({
  icon,
  label,
  usage,
  limit,
  isUnlimited,
  unlimitedLabel,
  formatNumber = false,
}) => {
  const formattedUsage = formatNumber ? usage.toLocaleString() : usage;
  const formattedLimit = isUnlimited ? UIConstants.INFINITY : formatNumber ? limit.toLocaleString() : limit;
  const percent = isUnlimited ? 0 : _.clamp((usage / (_.max([limit, 1]) as number)) * 100, 0, 100);

  return (
    <div className="space-y-2 border-t border-[var(--studio-border)] pt-3.5 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-2 text-xs font-bold text-[var(--studio-text-secondary)]" title={label}>
          {icon}
          <span className="truncate">{label}</span>
        </span>
        {isUnlimited && (
          <Badge tone="accent" className="px-2 py-0.5 text-[10px]">
            {unlimitedLabel}
          </Badge>
        )}
      </div>
      <div className="flex items-baseline gap-1.5 font-sans">
        <span className="text-xl font-extrabold tracking-tight text-[var(--studio-text)]">{formattedUsage}</span>
        <span className="text-xs font-bold text-[var(--studio-text-muted)]">/ {formattedLimit}</span>
      </div>
      {!isUnlimited && limit > 0 && (
        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--studio-surface-raised)]">
          <div className="h-full rounded-full bg-[var(--studio-primary)]" style={{ width: `${percent}%` }} />
        </div>
      )}
    </div>
  );
};

interface QuickToolItem {
  id: AppTab;
  label: string;
  description: string;
  icon: LucideIcon;
  hide?: boolean;
}

export default function DashboardView({ currentLang, onNavigateTab }: DashboardViewProps) {
  const { licenseInfo } = useLicense();
  if (!licenseInfo) {
    return (
      <div className="flex h-full min-h-[280px] w-full items-center justify-center">
        <LoadingIcon className="h-6 w-6 text-[var(--studio-accent)]" />
      </div>
    );
  }

  const t = translations[currentLang];
  const isVietnamese = _.isEqual(currentLang, AppLanguage.VI);
  const langKey = isVietnamese ? UIConstants.LANG_VI : UIConstants.LANG_EN;
  const quotaText = _.get(QUOTA_TEXTS, langKey, QUOTA_TEXTS.VN);
  const commonTexts = _.get(UI_COMMON_TEXTS, currentLang, UI_COMMON_TEXTS.vi);
  const navTexts = _.get(SIDEBAR_TEXTS, currentLang, SIDEBAR_TEXTS.vi);

  const limitVideo = _.get(licenseInfo, SecurityConstants.LIMITS_VIDEO, SecurityConstants.ZERO);
  const limitImage = _.get(licenseInfo, SecurityConstants.LIMITS_IMAGE, SecurityConstants.ZERO);
  const limitVoice = _.get(licenseInfo, SecurityConstants.LIMITS_VOICE, SecurityConstants.ZERO);
  const isUnlimited = Boolean(_.get(licenseInfo, SecurityConstants.LIMITS_UNLIMITED, false));
  const usageVideo = _.get(licenseInfo, SecurityConstants.USAGE_VIDEO, SecurityConstants.ZERO);
  const usageImage = _.get(licenseInfo, SecurityConstants.USAGE_IMAGE, SecurityConstants.ZERO);
  const usageVoice = _.get(licenseInfo, SecurityConstants.USAGE_VOICE, SecurityConstants.ZERO);

  const quickTools: QuickToolItem[] = _.filter(
    [
      { id: AppTab.FB_PAGES, label: navTexts.FB_PAGES, description: navTexts.DESC_FB_PAGES, icon: Users },
      { id: AppTab.VIDEO_CREATOR, label: navTexts.VIDEO_CREATOR, description: navTexts.DESC_VIDEO_CREATOR, icon: Video },
      { id: AppTab.SHORTS_EXTRACTOR, label: navTexts.SHORTS_EXTRACTOR, description: navTexts.DESC_SHORTS_EXTRACTOR, icon: Scissors },
      { id: AppTab.REUP_VIDEO, label: navTexts.REUP_VIDEO, description: navTexts.DESC_REUP_VIDEO, icon: Repeat },
      { id: AppTab.MUSIC_CREATOR, label: navTexts.MUSIC_CREATOR, description: navTexts.DESC_MUSIC_CREATOR, icon: Music2 },
      { id: AppTab.MUSIC_MIXER, label: navTexts.MUSIC_MIXER, description: navTexts.DESC_MUSIC_MIXER, icon: Shuffle },
      { id: AppTab.VIDEO_EXPORT, label: navTexts.VIDEO_EXPORT, description: navTexts.DESC_VIDEO_EXPORT, icon: Film },
      { id: AppTab.PROXY, label: navTexts.PROXY, description: navTexts.DESC_PROXY, icon: Globe },
      {
        id: AppTab.SETTINGS,
        label: navTexts.SETTINGS,
        description: navTexts.DESC_SETTINGS,
        icon: Settings,
        hide: _.isEqual(licenseInfo?.plan_type, PlanType.FREE),
      },
    ],
    (item) => !item.hide,
  );

  return (
    <StudioPage className="studio-dashboard">
      <StudioCanvas>
        <StudioHeader
          icon={LayoutDashboard}
          title={navTexts.DASHBOARD}
          badge={commonTexts.PRO_STUDIO}
          actions={
            <Button variant="primary" size="md" onClick={() => onNavigateTab(AppTab.FB_PAGES)}>
              <Users className="h-4 w-4 shrink-0" />
              <span>{navTexts.FB_PAGES}</span>
            </Button>
          }
        />

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px] items-start">
          <div className="space-y-3">
            <h2 className="text-sm font-extrabold tracking-tight text-[var(--studio-text)]">{navTexts.QUICK_TOOLS}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {_.map(quickTools, (tool) => {
                const Icon = tool.icon;
                return (
                  <Button
                    key={tool.id}
                    variant="unstyled"
                    type="button"
                    onClick={() => onNavigateTab(tool.id)}
                    className="studio-media-tile flex min-h-[82px] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-4 text-left"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)]">
                        <Icon className="h-5 w-5 shrink-0" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="truncate text-sm font-extrabold text-[var(--studio-text)]">{tool.label}</p>
                        <p className="truncate text-xs font-medium text-[var(--studio-text-secondary)]">{tool.description}</p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--studio-accent)]" />
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-extrabold tracking-tight text-[var(--studio-text)]">{quotaText.MEDIA_QUOTA}</h2>
            <StudioCard className="space-y-4 p-5">
              <div className="flex items-center justify-between gap-2.5 border-b border-[var(--studio-border)] pb-4">
                <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)]">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <p className="truncate text-sm font-extrabold text-[var(--studio-text)]">{navTexts.AI_CREATOR}</p>
                    <p className="mt-0.5 flex min-w-0 items-center gap-1 text-xs font-semibold text-[var(--studio-accent)]">
                      <Zap className="h-3 w-3 shrink-0" />
                      <span className="truncate">{t.dashboardMemberPro}</span>
                    </p>
                  </div>
                </div>
                <Badge tone="success" className="shrink-0">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span>{quotaText.SYNC_MSG}</span>
                </Badge>
              </div>

              <div className="space-y-3.5">
                <QuotaStatRow
                  icon={<Video className="h-4 w-4 shrink-0 text-[var(--studio-accent)]" />}
                  label={quotaText.VIDEO}
                  usage={usageVideo}
                  limit={limitVideo}
                  isUnlimited={isUnlimited}
                  unlimitedLabel={quotaText.UNLIMITED_BADGE}
                />
                <QuotaStatRow
                  icon={<ImageIcon className="h-4 w-4 shrink-0 text-[var(--studio-accent)]" />}
                  label={quotaText.IMAGE}
                  usage={usageImage}
                  limit={limitImage}
                  isUnlimited={isUnlimited}
                  unlimitedLabel={quotaText.UNLIMITED_BADGE}
                />
                <QuotaStatRow
                  icon={<Mic className="h-4 w-4 shrink-0 text-[var(--studio-accent)]" />}
                  label={quotaText.CHARS}
                  usage={usageVoice}
                  limit={limitVoice}
                  isUnlimited={isUnlimited}
                  unlimitedLabel={quotaText.UNLIMITED_BADGE}
                  formatNumber
                />
              </div>
            </StudioCard>
          </div>
        </div>
      </StudioCanvas>
    </StudioPage>
  );
}
