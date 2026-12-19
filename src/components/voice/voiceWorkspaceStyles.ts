

export const VOICE_WORKSPACE_STYLES = {
  CARD: "motion-voice-tool min-w-0 space-y-4 rounded-2xl border border-slate-800/80 bg-slate-955/60 p-4 sm:p-5",
  HEADER: "flex flex-wrap items-start justify-between gap-3",
  HEADER_MAIN: "flex min-w-0 items-start gap-3",
  TITLE: "text-sm font-bold text-slate-100",
  HINT: "text-xs leading-relaxed text-slate-400",
  COPY: "min-w-0 space-y-1",
  BADGE: "box-border inline-flex h-10 min-h-[40px] max-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3.5 text-xs font-bold text-[var(--studio-accent)]",
  BODY: "motion-voice-tool-grid grid min-w-0 grid-cols-1 gap-5",
  FORM: "min-w-0 space-y-4",
  FIELDS: "motion-voice-tool-fields grid grid-cols-1 gap-3",
  FIELD: "block min-w-0 space-y-2",
  LABEL: "block text-xs font-semibold text-slate-300",
  INPUT: "h-10 w-full min-w-0 px-3 text-xs",
  TEXTAREA: "w-full min-w-0 resize-y px-3 py-2.5 text-xs leading-relaxed",
  SOURCE_ROW: "motion-voice-tool-source grid min-w-0 grid-cols-1 items-end gap-3",
  ACTION: "min-h-10 shrink-0 whitespace-nowrap justify-center",
  ICON: "h-4 w-4 shrink-0",
  ICON_SMALL: "h-3.5 w-3.5 shrink-0",
  INLINE: "inline-flex items-center gap-2",
  UPLOAD: "studio-media-tile !flex !items-center w-full min-w-0 !gap-3.5 rounded-2xl border border-dashed border-[var(--studio-border)] bg-[var(--studio-surface)] px-4 py-3.5 text-left cursor-pointer disabled:opacity-40",
  UPLOAD_ICON: "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)]",
  UPLOAD_COPY: "flex min-w-0 flex-1 flex-col gap-0.5 text-left",
  UPLOAD_TITLE: "block text-xs font-extrabold leading-snug text-[var(--studio-text)]",
  UPLOAD_HINT: "block text-xs leading-snug text-[var(--studio-text-muted)]",
  FILE_LIST: "max-h-40 space-y-1.5 overflow-y-auto custom-scrollbar",
  FILE_ROW: "flex min-w-0 items-center gap-3 rounded-xl border border-slate-800/60 px-3 py-2",
  FILE_NAME: "block truncate text-xs font-medium text-slate-200",
  META: "text-[11px] leading-relaxed text-slate-500",
  REMOVE: "ml-auto shrink-0 p-1.5 text-slate-400 hover:text-rose-400",
  CONSENT: "flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-800/70 px-3 py-3 text-xs leading-relaxed text-slate-400",
  CHECKBOX: "mt-0.5 h-4 w-4 shrink-0 accent-purple-500",
  FOOTER: "flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/70 pt-4",
  ASIDE: "min-w-0 space-y-3 rounded-xl border border-slate-800/70 bg-slate-900/30 p-4",
  ASIDE_TITLE: "flex items-center justify-between gap-2 text-xs font-bold text-slate-200",
  COUNT: "text-[11px] font-mono text-slate-500",
  EMPTY: "flex flex-col items-center justify-center gap-2 px-2 py-6 text-center",
  EMPTY_ICON: "h-8 w-8 text-slate-600",
  RESULT: "flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-purple-500/20 bg-purple-500/5 px-4 py-3",
  RESULT_RATE: "flex shrink-0 items-baseline gap-2",
  RATE: "text-2xl font-semibold tabular-nums text-purple-300",
  RESULT_TITLE: "flex min-w-[12rem] flex-1 flex-col gap-0.5 break-words text-xs text-slate-300",
  DETAILS: "basis-full w-full space-y-1 border-t border-purple-500/15 pt-2 text-[11px] leading-relaxed text-slate-400",
  NOTE: "flex items-start gap-2 text-[11px] leading-relaxed text-slate-500",
  PROGRESS: "space-y-2 rounded-xl border border-slate-800/70 p-3",
  PROGRESS_HEAD: "flex items-center justify-between gap-3 text-xs text-slate-300",
  SUMMARY: "cursor-pointer text-xs text-slate-400",
} as const;


export const VOICE_WORKSPACE_CONFIG = { SOURCE: { VIDEO: "video", AUDIO: "audio" }, URL_TYPE: "url", ENTER_KEY: "Enter", STATUS_ROLE: "status", PROGRESS_ROLE: "progressbar", ALERT_ROLE: "alert", TITLE_SUFFIX: "-title", TRAINED_SUFFIX: "-trained" } as const;


export const voiceWorkspaceItemLabel = (action: string, name: string): string => `${action}: ${name}`;


export const VOICE_SPEED_WORKSPACE_TEXT = {
  vi: { VIDEO: "Link video", AUDIO: "File âm thanh", URL: "Video tham chiếu", UNIT: "âm tiết/giây", UPLOAD: "Chọn file để đo nhịp đọc", UPLOAD_HINT: "MP3, WAV, M4A · Nên dài từ 3 phút", RESULT: "Tốc độ đã lưu", EMPTY: "Chưa có tốc độ tham chiếu", EMPTY_HINT: "Chọn một nguồn mẫu để đo nhịp và áp dụng cho giọng đọc." },
  en: { VIDEO: "Video link", AUDIO: "Audio file", URL: "Reference video", UNIT: "syllables/sec", UPLOAD: "Choose audio to measure pacing", UPLOAD_HINT: "MP3, WAV, M4A · At least 3 minutes recommended", RESULT: "Saved reading speed", EMPTY: "No reference speed yet", EMPTY_HINT: "Choose a reference to measure pacing and apply it to narration." },
} as const;
