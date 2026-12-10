/**
 * Website URL policy for user-supplied offering URLs.
 *
 * Only absolute http: and https: URLs are accepted. Everything else
 * (javascript:, data:, file:, vbscript:, mailto:, protocol-relative "//host",
 * relative paths, embedded credentials, control characters or whitespace used
 * to obfuscate a scheme, malformed input) is rejected.
 *
 * Scheme-less input that looks like a host ("example.com/pricing") is treated
 * as https, matching what the analyze-website function already does, so the
 * value we send and store is always an absolute https URL.
 */
import { z } from "zod";

export const WEBSITE_URL_ERROR = "Enter a valid website URL starting with http:// or https://";

const MAX_LENGTH = 2048;
const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
// Any whitespace or C0/C1 control character. The WHATWG URL parser silently
// strips tabs/newlines ("java\tscript:"), so they are refused before parsing.
// eslint-disable-next-line no-control-regex
const FORBIDDEN_CHARS = /[\s\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/;
const HAS_AUTHORITY_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
// "scheme:" not followed by a port number, e.g. javascript:, data:, mailto:.
const OPAQUE_SCHEME = /^[a-z][a-z0-9+.-]*:(?!\d)/i;

export type WebsiteUrlResult = { ok: true; url: string } | { ok: false; error: string };

export function normalizeWebsiteUrl(input: unknown): WebsiteUrlResult {
  const fail = { ok: false as const, error: WEBSITE_URL_ERROR };
  if (typeof input !== "string") return fail;
  const value = input.trim();
  if (!value || value.length > MAX_LENGTH || FORBIDDEN_CHARS.test(value)) return fail;
  // Relative, protocol-relative and backslash-prefixed inputs.
  if (value.startsWith("/") || value.startsWith("\\")) return fail;

  let candidate = value;
  if (!HAS_AUTHORITY_SCHEME.test(value)) {
    if (OPAQUE_SCHEME.test(value)) return fail;
    candidate = `https://${value}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return fail;
  }
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) return fail;
  if (url.username || url.password) return fail;
  // Require a public-looking host name: at least one dot, no empty labels.
  const host = url.hostname;
  if (!host || !host.includes(".") || host.startsWith(".") || host.endsWith(".") || host.includes("..")) {
    return fail;
  }
  return { ok: true, url: url.href };
}

export function isSafeWebsiteUrl(input: unknown): boolean {
  return normalizeWebsiteUrl(input).ok;
}

/**
 * Render-time guard: returns a safe absolute href for a stored value, or
 * undefined when the value must not become a link (e.g. legacy unsafe rows).
 */
export function safeWebsiteHref(input: unknown): string | undefined {
  const result = normalizeWebsiteUrl(input);
  return result.ok ? result.url : undefined;
}

/** Optional form field: empty stays undefined, anything else must pass the policy. */
export const optionalWebsiteUrlSchema = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || isSafeWebsiteUrl(v), WEBSITE_URL_ERROR)
  .transform((v) => (v ? safeWebsiteHref(v) : undefined));
