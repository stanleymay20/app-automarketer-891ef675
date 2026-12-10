import { describe, expect, it } from "vitest";
import {
  WEBSITE_URL_ERROR,
  isSafeWebsiteUrl,
  normalizeWebsiteUrl,
  optionalWebsiteUrlSchema,
  safeWebsiteHref,
} from "./websiteUrl";

describe("website URL policy", () => {
  it.each([
    ["https://scrollmarketer.com", "https://scrollmarketer.com/"],
    ["http://example.org/path?q=1#top", "http://example.org/path?q=1#top"],
    ["https://example.com:8443/pricing?plan=pro&ref=x", "https://example.com:8443/pricing?plan=pro&ref=x"],
    ["HTTPS://EXAMPLE.COM/Path", "https://example.com/Path"],
    ["https://m\u00fcnchen.de/\u00fcber", "https://xn--mnchen-3ya.de/%C3%BCber"],
    ["https://apps.apple.com/de/app/id123456789", "https://apps.apple.com/de/app/id123456789"],
    ["https://93.184.216.34/", "https://93.184.216.34/"],
    ["example.com", "https://example.com/"],
    ["example.com:8080/path", "https://example.com:8080/path"],
    ["  https://example.com  ", "https://example.com/"],
  ])("accepts %j", (input, expected) => {
    expect(normalizeWebsiteUrl(input)).toEqual({ ok: true, url: expected });
    expect(safeWebsiteHref(input)).toBe(expected);
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(document.cookie)",
    " javascript:alert(1)",
    "java\tscript:alert(1)",
    "java\nscript:alert(1)",
    "javascript\u0000:alert(1)",
    "\u200bjavascript:alert(1)",
    "javascript://example.com/%0Aalert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "ftp://example.com/file",
    "mailto:someone@example.com",
    "blob:https://example.com/uuid",
    "//evil.example/path",
    "\\\\evil.example\\path",
    "/relative/path",
    "https://user:pass@example.com/",
    "https://user@example.com/",
    "https://example.com/a b",
    "https://",
    "https://localhost/",
    "https://example..com/",
    "not a url",
    "",
    "   ",
    `https://example.com/${"a".repeat(2100)}`,
  ])("rejects %j", (input) => {
    expect(normalizeWebsiteUrl(input)).toEqual({ ok: false, error: WEBSITE_URL_ERROR });
    expect(isSafeWebsiteUrl(input)).toBe(false);
    expect(safeWebsiteHref(input)).toBeUndefined();
  });

  it("rejects non-string stored values", () => {
    for (const v of [null, undefined, 42, {}, ["https://example.com"]]) {
      expect(safeWebsiteHref(v)).toBeUndefined();
    }
  });
});

describe("optionalWebsiteUrlSchema (Add Offering form field)", () => {
  it("keeps an empty URL optional", () => {
    expect(optionalWebsiteUrlSchema.parse("")).toBeUndefined();
    expect(optionalWebsiteUrlSchema.parse(undefined)).toBeUndefined();
    expect(optionalWebsiteUrlSchema.parse("   ")).toBeUndefined();
  });

  it("normalises safe URLs", () => {
    expect(optionalWebsiteUrlSchema.parse("example.com/app")).toBe("https://example.com/app");
  });

  it("rejects unsafe URLs with the user-facing message", () => {
    const r = optionalWebsiteUrlSchema.safeParse("javascript:alert(1)");
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe(WEBSITE_URL_ERROR);
  });
});
