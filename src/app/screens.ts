import type { AppTab } from "../constants/enums.js";
import DashboardViewComponent from "../features/dashboard/components/DashboardView.js";
import FacebookPageManagerComponent from "../features/facebook-pages/components/FacebookPageManager.js";
import FlowVideoCreatorComponent from "../features/flow/components/FlowVideoCreator.js";
import MusicCreatorComponent from "../features/music/components/MusicCreator.js";
import MusicMixerComponent from "../features/music-mixer/components/MusicMixer.js";
import ProxyManagerComponent from "../features/proxy/components/ProxyManager.js";
import ReupVideoCreatorComponent from "../features/reup/components/ReupVideoCreator.js";
import SettingsViewComponent from "../features/settings/components/SettingsView.js";
import ShortsExtractorComponent from "../features/shorts/components/ShortsExtractor.js";
import VideoExporterComponent from "../features/video-export/components/VideoExporter.js";

// Eager screen exports eliminate React.lazy Suspense loading flashes when switching tabs.
export const preloadScreen = (_tab: AppTab): Promise<void> => Promise.resolve();

export const DashboardView = DashboardViewComponent;
export const FacebookPageManager = FacebookPageManagerComponent;
export const FlowVideoCreator = FlowVideoCreatorComponent;
export const ReupVideoCreator = ReupVideoCreatorComponent;
export const ShortsExtractor = ShortsExtractorComponent;
export const VideoExporter = VideoExporterComponent;
export const MusicCreator = MusicCreatorComponent;
export const MusicMixer = MusicMixerComponent;
export const ProxyManager = ProxyManagerComponent;
export const SettingsView = SettingsViewComponent;
