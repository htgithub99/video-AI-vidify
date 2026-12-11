import { FB_VIA_API, FB_VIA_ERRORS, FB_VIA_ROUTES } from "../../../constants/facebookVia.js";
import { stringifyJson } from "../../../lib/jsonStringify.js";
export async function requestFacebookViaApi<T>(suffix: string = "", method: string = FB_VIA_ROUTES.METHOD_GET, body?: unknown, keepalive = false): Promise<T> {
  const response = await fetch(`${FB_VIA_API}${suffix}`, { method, ...(body === undefined ? {} : { headers: { "Content-Type": FB_VIA_ROUTES.CONTENT_TYPE_JSON }, body: stringifyJson(body) }), ...(keepalive ? { keepalive } : {}) });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || FB_VIA_ERRORS.DEFAULT_API);
  return result.data;
}
export function facebookPostAssetUrl(viaId: string, pageFolder: string, postFolder: string, fileName: string): string {
  return FB_VIA_ROUTES.postAssetUrl(viaId, pageFolder, postFolder, fileName);
}
export function facebookBrandingUrl(viaId: string, pageFolder: string, fileName: string): string {
  return FB_VIA_ROUTES.brandingAssetUrl(viaId, pageFolder, fileName);
}
