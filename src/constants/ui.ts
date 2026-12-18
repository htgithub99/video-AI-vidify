import type { ButtonVariant } from "../types";

export type ButtonSize = "xs" | "sm" | "md" | "lg" | "icon";

export const BUTTON_CLASS_NAME = {
  BASE: "box-border inline-flex h-10 min-h-[40px] max-h-[40px] items-center justify-center gap-[5px] rounded-xl font-bold leading-none select-none cursor-pointer shadow-none outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none disabled:opacity-50 disabled:cursor-not-allowed relative overflow-hidden",
  LOADING: "!opacity-100 disabled:!opacity-100 cursor-wait active:scale-100 leading-none",
  LOADING_CONTENT: "relative inline-flex items-center justify-center w-full h-full leading-none",
  LOADING_SPINNER: "w-4 h-4 animate-spin shrink-0 app-loading-spinner inline-block text-current",
  LOADING_TEXT: "truncate font-bold text-current inline-flex items-center leading-none",
} as const;

export const BUTTON_SIZE_CLASS_NAME: Record<ButtonSize, string> = {
  xs: "h-10 min-h-[40px] max-h-[40px] px-3 text-xs rounded-xl",
  sm: "h-10 min-h-[40px] max-h-[40px] px-3.5 text-xs rounded-xl",
  md: "h-10 min-h-[40px] max-h-[40px] px-4 text-xs rounded-xl",
  lg: "h-10 min-h-[40px] max-h-[40px] px-5 text-xs rounded-xl font-bold",
  icon: "h-10 w-10 min-h-[40px] max-h-[40px] min-w-[40px] p-0 text-xs rounded-xl shrink-0",
};

export const BUTTON_VARIANT_CLASS_NAME: Record<ButtonVariant, string> = {
  primary: "bg-gradient-to-r from-violet-600 to-pink-600 hover:from-violet-500 hover:to-pink-500 text-white border border-purple-400/30",
  secondary: "bg-slate-900 hover:bg-slate-850 text-slate-100 border border-slate-800",
  success: "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border border-emerald-400/30",
  info: "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white border border-blue-400/30",
  purple: "bg-gradient-to-r from-violet-600 via-purple-600 to-pink-600 hover:from-violet-500 hover:via-purple-500 hover:to-pink-500 text-white border border-purple-400/30",
  amber: "bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white border border-amber-400/30",
  danger: "bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white border border-rose-500/40",
  ghost: "bg-transparent hover:bg-slate-800/60 text-slate-200 hover:text-slate-100 border border-transparent shadow-none",
  outline: "bg-slate-900/90 hover:bg-slate-850 text-slate-100 border border-slate-800",
  unstyled: "",
};

export const MODAL_CLASS_NAME = {
  OVERLAY: "fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6 bg-black/65 backdrop-blur-xs",
  CONTENT: "modal-content-card bg-slate-900 border border-slate-800 rounded-2xl w-full max-h-[90vh] flex flex-col shadow-none relative overflow-hidden text-left text-slate-100",
  TOP_DECORATION: "hidden",
  BOTTOM_DECORATION: "hidden",
  HEADER: "modal-header-bar flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-800 relative z-10 bg-slate-850 shrink-0 min-w-0",
  TITLE: "modal-title-text min-w-0 flex-1 overflow-hidden text-sm font-extrabold tracking-wide text-slate-100 flex items-center gap-2",
  TITLE_SPAN: "block min-w-0 flex-1 truncate",
  CLOSE_BUTTON: "modal-close-button-custom box-border w-10 h-10 min-w-[40px] min-h-[40px] max-h-[40px] rounded-xl flex items-center justify-center border bg-slate-800 text-slate-200 border-slate-700 ml-auto shrink-0 cursor-pointer shadow-none outline-none ring-0",
  CLOSE_ICON: "w-4 h-4 stroke-[2.5]",
  BODY: "modal-body-area custom-scrollbar flex-1 min-h-0 overflow-y-auto bg-transparent relative z-10 p-5 text-slate-100",
  FOOTER: "modal-footer-bar shrink-0 flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-slate-800 bg-slate-850 relative z-10 min-w-0",
  DEFAULT_WIDTH: "max-w-2xl",
  WIDTH_PREFIX: "max-w-",
} as const;

export const MODAL_SIZE_CLASS_NAME: Record<string, string> = {
  xs: "max-w-xs",
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "3xl": "max-w-3xl",
  "4xl": "max-w-4xl",
  "5xl": "max-w-5xl",
  "6xl": "max-w-6xl",
};

export const GROUPED_SELECT_CLASS_NAME = {
  WRAPPER: "space-y-1.5",
  LABEL: "text-[11px] text-slate-300 font-bold block",
  CONTROL: "box-border relative flex items-center bg-slate-955 border border-slate-800 rounded-xl px-3 h-10 min-h-[40px] max-h-[40px]",
  ICON: "w-4 h-4 text-slate-400 mr-2 shrink-0",
  SELECT: "flex-1 h-full bg-transparent text-slate-100 text-xs font-semibold outline-none cursor-pointer appearance-none pr-6",
  GROUP: "bg-slate-900 text-slate-400 font-bold",
  OPTION: "bg-slate-900 text-slate-100 font-normal",
  CHEVRON: "pointer-events-none absolute right-2.5 text-slate-400 w-4 h-4",
} as const;
