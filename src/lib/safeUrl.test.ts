import { afterEach, describe, expect, it, vi } from "vitest";
import { openExternalUrl, safeExternalUrl } from "./safeUrl";
import { UNSAFE_URLS } from "@/test/unsafeUrls";


describe("safeExternalUrl", () => {
  it.each([
    ["https://www.linkedin.com/in/someone", "https://www.linkedin.com/in/someone"],
    ["http://example.org/path?q=1#top", "http://example.org/path?q=1#top"],
    ["https://meet.google.com/abc-defg-hij", "https://meet.google.com/abc-defg-hij"],
    ["https://x.com/user/status/123?s=20", "https://x.com/user/status/123?s=20"],
    ["https://example.com:8443/grants?id=7&ref=a", "https://example.com:8443/grants?id=7&ref=a"],
    ["HTTPS://EXAMPLE.COM/Path", "https://example.com/Path"],
    ["https://m\u00fcnchen.de/f\u00f6rderung", "https://xn--mnchen-3ya.de/f%C3%B6rderung"],
    ["https://localhost:3000/", "https://localhost:3000/"],
    ["  https://example.com  ", "https://example.com/"],
  ])("allows %j unchanged apart from canonical form", (input, expected) => {
    expect(safeExternalUrl(input)).toBe(expected);
  });

  it.each(UNSAFE_URLS)("rejects %j", (input) => {
    expect(safeExternalUrl(input)).toBeUndefined();
  });

  it("rejects non-string values", () => {
    for (const v of [null, undefined, 1, {}, ["https://example.com"], new URL("https://example.com")]) {
      expect(safeExternalUrl(v)).toBeUndefined();
    }
  });
});

describe("openExternalUrl", () => {
  afterEach(() => vi.restoreAllMocks());

  it("opens safe URLs in a new tab without opener", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    expect(openExternalUrl("https://example.com/grant")).toBe(true);
    expect(open).toHaveBeenCalledWith("https://example.com/grant", "_blank", "noopener,noreferrer");
  });

  it.each(UNSAFE_URLS)("never opens %j", (input) => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    expect(openExternalUrl(input)).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });
});
