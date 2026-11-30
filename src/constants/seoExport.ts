

export const MOTION_SEO = {
  EXPORT_FILE_NAME: "SEO",
  EXPORT_MIME: "text/plain;charset=utf-8",
  EXPORT_ABORT: "AbortError",
  EXPORT_TEXT: (title: string, body: string): string => `\uFEFF${title}\n\n${body}`,
} as const;
