import { FB_VIA_API, FB_VIA_ERRORS, FB_VIA_ROUTES, FB_VIA_SCAN } from "../../../constants/facebookVia.js";
import { stringifyJson } from "../../../lib/jsonStringify.js";
import type { FacebookAssetScope } from "../../../types/facebookVia";
export async function requestFacebookViaApi<T>(suffix: string = "", method: string = FB_VIA_ROUTES.METHOD_GET, body?: unknown, keepalive = false, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${FB_VIA_API}${suffix}`, { method, signal, ...(body === undefined ? {} : { headers: { "Content-Type": FB_VIA_ROUTES.CONTENT_TYPE_JSON }, body: stringifyJson(body) }), ...(keepalive ? { keepalive } : {}) });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || FB_VIA_ERRORS.DEFAULT_API);
  return result.data;
}
export function facebookPostAssetUrl(viaId: string, pageFolder: string, postFolder: string, fileName: string, scope: FacebookAssetScope = FB_VIA_SCAN.SCOPE_POST, version = ""): string {
  return FB_VIA_ROUTES.postAssetUrl(viaId, pageFolder, postFolder, fileName, scope, version);
}
export function facebookBlogAssetUrl(viaId: string, pageFolder: string, postFolder: string, fileName: string, version = ""): string {
  return FB_VIA_ROUTES.postAssetUrl(viaId, pageFolder, postFolder, fileName, FB_VIA_SCAN.SCOPE_BLOG, version);
}
export function facebookBrandingUrl(viaId: string, pageFolder: string, fileName: string): string {
  return FB_VIA_ROUTES.brandingAssetUrl(viaId, pageFolder, fileName);
}
export function facebookAdsAssetUrl(viaId: string, pageFolder: string, fileName: string): string {
  return FB_VIA_ROUTES.adsAssetUrl(viaId, pageFolder, fileName);
}
export function facebookCatalogBrandingUrl(folder: string, pageFolder: string, fileName: string): string {
  return FB_VIA_ROUTES.catalogBrandingUrl(folder, pageFolder, fileName);
}
