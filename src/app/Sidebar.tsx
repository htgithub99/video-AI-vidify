import _ from "lodash";
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Globe,
  LayoutDashboard,
  type LucideIcon,
  Music2,
  Repeat,
  Scissors,
  Settings,
  Shuffle,
  Sparkles,
  Users,
  Video,
  X,
} from "lucide-react";
import { type FC, useState } from "react";
import { AppTab } from "../constants/enums.js";
import { PlanType } from "../constants/security.js";
import { SIDEBAR_TEXTS } from "../constants/texts.js";
import { useLicense } from "../contexts/LicenseContext.js";
import type { Lang } from "../lib/lang.js";
import { cn } from "../lib/utils.js";
import { Button, IconButton } from "../shared/ui/index.js";

export interface SidebarProps {
  currentLang: Lang;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

interface MenuItemConfig {
  id: AppTab;
  label: string;
  icon: LucideIcon;
  hide?: boolean;
}

interface MenuGroupConfig {
  title: string;
  items: MenuItemConfig[];
}

const SidebarItem: FC<{
  item: MenuItemConfig;
  isSelected: boolean;
  isCollapsed: boolean;
  onSelect: (id: AppTab) => void;
}> = ({ item, isSelected, isCollapsed, onSelect }) => {
  const Icon = item.icon;
  return (
    <Button
      variant="unstyled"
      onClick={() => onSelect(item.id)}
      data-active={isSelected}
      className={cn(
        "app-nav-item group box-border flex h-11 w-full items-center gap-2.5 rounded-xl border px-3 text-[15px] font-bold transition-colors",
        isSelected
          ? "border-[var(--studio-border)] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)]"
          : "border-transparent text-[var(--studio-text-secondary)] hover:border-[var(--studio-border)] hover:bg-[var(--studio-surface-raised)] hover:text-[var(--studio-text)]",
        isCollapsed ? "justify-center px-0" : "justify-start text-left",
      )}
      title={isCollapsed ? item.label : undefined}
    >
      <span
        className={cn(
          "app-nav-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors",
          isSelected
            ? "bg-[var(--studio-primary)] text-[var(--studio-on-primary)]"
            : "text-[var(--studio-text-muted)] group-hover:text-[var(--studio-accent)]",
        )}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" />
      </span>
      {!isCollapsed && <span className="truncate">{item.label}</span>}
    </Button>
  );
};

export default function Sidebar({ currentLang, activeTab, setActiveTab, isMobileOpen = false, onCloseMobile }: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { licenseInfo } = useLicense();
  const texts = _.get(SIDEBAR_TEXTS, currentLang, SIDEBAR_TEXTS.vi);

  const groups: MenuGroupConfig[] = [
    {
      title: texts.GROUP_SOCIAL,
      items: [
        { id: AppTab.DASHBOARD, label: texts.DASHBOARD, icon: LayoutDashboard },
        { id: AppTab.FB_PAGES, label: texts.FB_PAGES, icon: Users },
      ],
    },
    {
      title: texts.GROUP_MEDIA,
      items: [
        { id: AppTab.VIDEO_CREATOR, label: texts.VIDEO_CREATOR, icon: Video },
        { id: AppTab.REUP_VIDEO, label: texts.REUP_VIDEO, icon: Repeat },
        { id: AppTab.SHORTS_EXTRACTOR, label: texts.SHORTS_EXTRACTOR, icon: Scissors },
        { id: AppTab.VIDEO_EXPORT, label: texts.VIDEO_EXPORT, icon: Film },
        { id: AppTab.MUSIC_CREATOR, label: texts.MUSIC_CREATOR, icon: Music2 },
        { id: AppTab.MUSIC_MIXER, label: texts.MUSIC_MIXER, icon: Shuffle },
      ],
    },
    {
      title: texts.GROUP_SYSTEM,
      items: [
        { id: AppTab.PROXY, label: texts.PROXY, icon: Globe },
        { id: AppTab.SETTINGS, label: texts.SETTINGS, icon: Settings, hide: _.isEqual(licenseInfo?.plan_type, PlanType.FREE) },
      ],
    },
  ];

  const handleItemSelect = (id: AppTab) => {
    setActiveTab(id);
    if (onCloseMobile) onCloseMobile();
  };

  const sidebarContent = (
    <aside
      className={cn(
        "app-sidebar flex h-full flex-col border-r border-slate-800 bg-slate-955 text-slate-100 transition-all duration-200",
        isCollapsed ? "w-[68px]" : "w-60",
      )}
    >
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-800 px-3">
        {!isCollapsed ? (
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xs font-extrabold tracking-wide text-slate-100">{texts.AI_CREATOR}</h2>
              <span className="block truncate text-[11px] font-medium text-slate-400">{texts.STUDIO_SUBTITLE}</span>
            </div>
          </div>
        ) : (
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)]">
            <Sparkles className="h-4 w-4" />
          </div>
        )}
        {onCloseMobile && (
          <IconButton variant="ghost" onClick={onCloseMobile} className="lg:hidden" title={texts.CLOSE_MENU}>
            <X className="h-4 w-4" />
          </IconButton>
        )}
      </div>

      <nav className="custom-scrollbar flex-1 space-y-5 overflow-y-auto px-3 py-3.5">
        {_.map(groups, (group) => {
          const visibleItems = _.filter(group.items, (item) => !item.hide);
          if (!visibleItems.length) return null;
          return (
            <div key={group.title} className="space-y-1.5">
              {!isCollapsed && (
                <div className="px-3 pb-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--studio-text-muted)]">
                  {group.title}
                </div>
              )}
              <div className="flex flex-col gap-2">
                {_.map(visibleItems, (item) => (
                  <SidebarItem
                    key={item.id}
                    item={item}
                    isSelected={_.isEqual(activeTab, item.id)}
                    isCollapsed={isCollapsed}
                    onSelect={handleItemSelect}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="app-sidebar-footer hidden shrink-0 border-t border-slate-800 p-2.5 lg:block">
        <Button
          variant="ghost"
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={cn("h-10 w-full gap-2", isCollapsed ? "justify-center px-0" : "justify-start px-3")}
          title={isCollapsed ? texts.EXPAND : texts.COLLAPSE}
        >
          {isCollapsed ? <ChevronRight className="h-4 w-4 shrink-0" /> : <ChevronLeft className="h-4 w-4 shrink-0" />}
          {!isCollapsed && <span className="truncate text-xs font-semibold">{texts.COLLAPSE}</span>}
        </Button>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden h-full min-h-0 lg:flex">{sidebarContent}</div>
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative z-50 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
