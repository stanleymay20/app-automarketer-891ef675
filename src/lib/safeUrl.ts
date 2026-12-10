/**
 * External navigation policy.
 *
 * Every link or window navigation built from a user-supplied, database-stored,
 * scraped or AI-generated value must pass through safeExternalUrl() at the sink.
 * Only absolute http:/https: URLs with a host and no embedded credentials are
 * allowed. The value is never rewritten (no scheme guessing): anything else,
 * e.g. javascript:, data:, vbscript:, file:, blob:, protocol-relative "//host",
 * relative paths, whitespace/control/zero-width obfuscation or malformed input,
 * returns undefined so the caller renders text instead of a link.
 *
 * Internal router paths and intentional non-web schemes (mailto:) are out of
 * scope and must not be routed through this helper.
 */

export const MAX_URL_LENGTH = 2048;
// Whitespace, C0/C1 controls, zero-width and line/paragraph separators, BOM.
// The WHATWG URL parser silently strips tabs/newlines ("java\tscript:"), so
// these are refused before parsing.
// eslint-disable-next-line no-control-regex
export const FORBIDDEN_URL_CHARS = /[\s\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/;
const ABSOLUTE_HTTP = /^https?:\/\//i;

/** Parses an absolute http(s) URL, or returns undefined. Shared by all URL policies. */
export function parseHttpUrl(value: string): URL | undefined {
  if (!value || value.length > MAX_URL_LENGTH || FORBIDDEN_URL_CHARS.test(value)) return undefined;
  if (!ABSOLUTE_HTTP.test(value)) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
  if (url.username || url.password || !url.hostname) return undefined;
  return url;
}

/** Safe href for an external link, or undefined when it must not become a link. */
export function safeExternalUrl(input: unknown): string | undefined {
  if (typeof input !== "string") return undefined;
  return parseHttpUrl(input.trim())?.href;
}

/**
 * Opens a safe external URL in a new tab. Returns false (and does nothing)
 * for unsafe values so the caller can tell the user.
 */
export function openExternalUrl(input: unknown, features = "noopener,noreferrer"): boolean {
  const href = safeExternalUrl(input);
  if (!href) return false;
  window.open(href, "_blank", features);
  return true;
}
