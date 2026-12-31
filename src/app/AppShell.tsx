import _ from "lodash";
import { useCallback, useEffect, useState } from "react";
import { Toaster } from "sonner";
import { FeatureWorkspace } from "../components/common/FeatureWorkspace.js";
import { COMMON_STRINGS, LOADING_CONFIG, STORAGE_KEYS, THEME_VALUES } from "../constants/index.js";
import { LOW_SPEC_CLIENT } from "../constants/lowSpecClient.js";
import { AppTab } from "../constants/enums.js";
import {
  SOURCE_TEXT_APP_MAIN_FLEX_1_MIN_H_0,
  SOURCE_TEXT_APP_SHELL_H_SCREEN_W_SCREEN_MAX,
  SOURCE_TEXT_FLEX_1_MIN_W_0_H_FULL,
  SOURCE_TEXT_TOP_RIGHT,
} from "../constants/sourceText.js";
import { useCaptchaAlert } from "../hooks/useCaptchaAlert.js";
import { useHorizontalScrollEnhancer } from "../hooks/useHorizontalScrollEnhancer.js";
import type { Lang } from "../lib/lang.js";
import { setLogLanguage } from "../lib/logger.js";
import { isLowSpecEnabled, loadLowSpec } from "../lib/lowSpecClient.js";
import { holdInitialAppLoading, isInitialAppLoadingActive, releaseInitialAppLoading, waitForInitialAppReady } from "../lib/appStartupGate.js";
import { delayAsync } from "../lib/shared-utils.js";
import { storageUtils } from "../lib/storage.js";
import { cn } from "../lib/utils.js";
import {
  DashboardView,
  FacebookPageManager,
  FlowVideoCreator,
  MusicCreator,
  MusicMixer,
  preloadScreen,
  ProxyManager,
  ReupVideoCreator,
  SettingsView,
  ShortsExtractor,
  VideoExporter,
} from "./screens.js";
import Sidebar from "./Sidebar.js";
import Topbar from "./Topbar.js";

const ALL_APP_TABS: readonly AppTab[] = [
  AppTab.DASHBOARD,
  AppTab.FB_PAGES,
  AppTab.VIDEO_CREATOR,
  AppTab.REUP_VIDEO,
  AppTab.SHORTS_EXTRACTOR,
  AppTab.VIDEO_EXPORT,
  AppTab.MUSIC_CREATOR,
  AppTab.MUSIC_MIXER,
  AppTab.PROXY,
  AppTab.SETTINGS,
];

const VALID_APP_TABS = new Set<string>(Object.values(AppTab));

const resolveInitialTab = (): AppTab => {
  const savedTab = storageUtils.get(STORAGE_KEYS.ACTIVE_TAB);
  if (savedTab && VALID_APP_TABS.has(savedTab)) {
    return savedTab as AppTab;
  }
  return AppTab.DASHBOARD;
};

export default function AppShell() {
  useCaptchaAlert();
  useHorizontalScrollEnhancer();

  const [currentLang, setLang] = useState<Lang>(() => {
    const savedLang = storageUtils.get(STORAGE_KEYS.APP_LANG);
    return savedLang === COMMON_STRINGS.EN ? COMMON_STRINGS.EN : COMMON_STRINGS.VI;
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>(resolveInitialTab);
  const [warmedTabs, setWarmedTabs] = useState<ReadonlySet<AppTab>>(() => new Set());
  const [theme, setTheme] = useState<"dark" | "light">(
    () => (storageUtils.get(STORAGE_KEYS.APP_THEME) as "dark" | "light") || THEME_VALUES.LIGHT,
  );

  useEffect(() => {
    storageUtils.set(STORAGE_KEYS.APP_LANG, currentLang);
    document.documentElement.lang = currentLang;
    setLogLanguage(currentLang);
  }, [currentLang]);

  useEffect(() => {
    storageUtils.set(STORAGE_KEYS.ACTIVE_TAB, activeTab);
  }, [activeTab]);

  const hasCachedLowSpec = storageUtils.get(LOW_SPEC_CLIENT.STORAGE_KEY) !== null;
  if (!hasCachedLowSpec && isInitialAppLoadingActive()) {
    holdInitialAppLoading("low-spec-config");
  }

  useEffect(() => {
    if (storageUtils.get(LOW_SPEC_CLIENT.STORAGE_KEY) !== null) {
      void loadLowSpec();
      return;
    }
    holdInitialAppLoading("low-spec-config");
    void loadLowSpec().finally(() => releaseInitialAppLoading("low-spec-config"));
    return () => releaseInitialAppLoading("low-spec-config");
  }, []);

  useEffect(() => {
    storageUtils.set(STORAGE_KEYS.APP_THEME, theme);
    if (_.isEqual(theme, THEME_VALUES.LIGHT)) {
      document.documentElement.classList.add(THEME_VALUES.LIGHT);
      document.documentElement.classList.remove(THEME_VALUES.DARK);
    } else {
      document.documentElement.classList.add(THEME_VALUES.DARK);
      document.documentElement.classList.remove(THEME_VALUES.LIGHT);
    }
  }, [theme]);

  // Single startup loading: wait for initial active screen bootstrap + fonts before fading out #app-loading.
  useEffect(() => {
    let active = true;
    let timerId: ReturnType<typeof setTimeout> | undefined;
    let warmupTimerId: ReturnType<typeof setTimeout> | undefined;
    const fontReady = document.fonts ? document.fonts.ready : Promise.resolve();
    Promise.all([
      preloadScreen(activeTab),
      waitForInitialAppReady(),
      Promise.race([fontReady, delayAsync(LOADING_CONFIG.FONT_TIMEOUT_MS)]),
    ]).finally(() => {
      if (!active) return;
      const loader = document.getElementById(LOADING_CONFIG.ELEMENT_ID);
      if (loader) {
        loader.classList.add(LOADING_CONFIG.FADE_OUT_CLASS);
        timerId = setTimeout(() => loader.remove(), LOADING_CONFIG.REMOVE_DELAY_MS);
      }
      if (!isLowSpecEnabled()) {
        const remainingQueue = ALL_APP_TABS.filter((tab) => tab !== activeTab);
        const warmNextTab = (index: number) => {
          if (!active || index >= remainingQueue.length) return;
          const targetTab = remainingQueue[index];
          setWarmedTabs((prev) => {
            if (prev.has(targetTab)) return prev;
            const next = new Set(prev);
            next.add(targetTab);
            return next;
          });
          warmupTimerId = setTimeout(() => warmNextTab(index + 1), LOADING_CONFIG.BACKGROUND_TAB_WARMUP_INTERVAL_MS);
        };
        warmupTimerId = setTimeout(() => warmNextTab(0), LOADING_CONFIG.BACKGROUND_TAB_WARMUP_DELAY_MS);
      }
    });
    return () => {
      active = false;
      if (timerId) clearTimeout(timerId);
      if (warmupTimerId) clearTimeout(warmupTimerId);
    };
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (_.isEqual(prev, THEME_VALUES.DARK) ? THEME_VALUES.LIGHT : THEME_VALUES.DARK));
  }, []);

  const handleActiveTabChange = useCallback((tab: string) => {
    if (VALID_APP_TABS.has(tab)) {
      setActiveTab(tab as AppTab);
    }
  }, []);

  return (
    <div className={cn(SOURCE_TEXT_APP_SHELL_H_SCREEN_W_SCREEN_MAX)}>
      <Sidebar
        currentLang={currentLang}
        activeTab={activeTab}
        setActiveTab={handleActiveTabChange}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />
      <div className={cn(SOURCE_TEXT_FLEX_1_MIN_W_0_H_FULL)}>
        <Topbar
          currentLang={currentLang}
          setLang={setLang}
          theme={theme}
          toggleTheme={toggleTheme}
          isMobileMenuOpen={isMobileMenuOpen}
          onToggleMobileMenu={() => setIsMobileMenuOpen((open) => !open)}
        />
        <Toaster position={SOURCE_TEXT_TOP_RIGHT} theme={theme} richColors />
        <main className={cn(SOURCE_TEXT_APP_MAIN_FLEX_1_MIN_H_0)}>
          <FeatureWorkspace feature={AppTab.DASHBOARD} active={activeTab === AppTab.DASHBOARD} preload={warmedTabs.has(AppTab.DASHBOARD)} language={currentLang} keepMounted>
            <DashboardView currentLang={currentLang} onNavigateTab={handleActiveTabChange} />
          </FeatureWorkspace>
          <FeatureWorkspace feature={AppTab.FB_PAGES} active={activeTab === AppTab.FB_PAGES} preload={warmedTabs.has(AppTab.FB_PAGES)} language={currentLang} keepMounted>
            <FacebookPageManager currentLang={currentLang} />
          </FeatureWorkspace>
          <FeatureWorkspace feature={AppTab.VIDEO_CREATOR} active={activeTab === AppTab.VIDEO_CREATOR} preload={warmedTabs.has(AppTab.VIDEO_CREATOR)} language={currentLang} keepMounted>
            <FlowVideoCreator currentLang={currentLang} />
          </FeatureWorkspace>
          <FeatureWorkspace feature={AppTab.REUP_VIDEO} active={activeTab === AppTab.REUP_VIDEO} preload={warmedTabs.has(AppTab.REUP_VIDEO)} language={currentLang} keepMounted>
            <ReupVideoCreator currentLang={currentLang} />
          </FeatureWorkspace>
          <FeatureWorkspace feature={AppTab.SHORTS_EXTRACTOR} active={activeTab === AppTab.SHORTS_EXTRACTOR} preload={warmedTabs.has(AppTab.SHORTS_EXTRACTOR)} language={currentLang} keepMounted>
            <ShortsExtractor currentLang={currentLang} />
          </FeatureWorkspace>
          <FeatureWorkspace feature={AppTab.VIDEO_EXPORT} active={activeTab === AppTab.VIDEO_EXPORT} preload={warmedTabs.has(AppTab.VIDEO_EXPORT)} language={currentLang} keepMounted>
            <VideoExporter currentLang={currentLang} />
          </FeatureWorkspace>
          <FeatureWorkspace feature={AppTab.MUSIC_CREATOR} active={activeTab === AppTab.MUSIC_CREATOR} preload={warmedTabs.has(AppTab.MUSIC_CREATOR)} language={currentLang} keepMounted>
            <MusicCreator currentLang={currentLang} />
          </FeatureWorkspace>
          <FeatureWorkspace feature={AppTab.MUSIC_MIXER} active={activeTab === AppTab.MUSIC_MIXER} preload={warmedTabs.has(AppTab.MUSIC_MIXER)} language={currentLang} keepMounted>
            <MusicMixer currentLang={currentLang} />
          </FeatureWorkspace>
          <FeatureWorkspace feature={AppTab.PROXY} active={activeTab === AppTab.PROXY} preload={warmedTabs.has(AppTab.PROXY)} language={currentLang} keepMounted>
            <ProxyManager currentLang={currentLang} />
          </FeatureWorkspace>
          <FeatureWorkspace feature={AppTab.SETTINGS} active={activeTab === AppTab.SETTINGS} preload={warmedTabs.has(AppTab.SETTINGS)} language={currentLang} keepMounted>
            <SettingsView currentLang={currentLang} />
          </FeatureWorkspace>
        </main>
      </div>
    </div>
  );
}
