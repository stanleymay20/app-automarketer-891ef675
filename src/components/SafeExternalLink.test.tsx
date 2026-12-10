import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SafeExternalLink } from "./SafeExternalLink";
import { UNSAFE_URLS } from "@/test/unsafeUrls";

afterEach(cleanup);

describe("SafeExternalLink", () => {
  it("renders a hardened new-tab link for safe URLs", () => {
    render(<SafeExternalLink href="https://example.com/source" className="c">Source</SafeExternalLink>);
    const link = screen.getByRole("link", { name: "Source" });
    expect(link).toHaveAttribute("href", "https://example.com/source");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveClass("c");
  });

  it.each(UNSAFE_URLS)("renders %j as plain text, not a link", (url) => {
    const { container } = render(<SafeExternalLink href={url}>Source</SafeExternalLink>);
    expect(screen.queryByRole("link")).toBeNull();
    expect(container.querySelector("a")).toBeNull();
    expect(screen.getByText("Source")).toHaveAttribute("data-unsafe-url");
  });

  it("uses an explicit fallback when given", () => {
    render(<SafeExternalLink href="javascript:alert(1)" fallback={null}>Source</SafeExternalLink>);
    expect(screen.queryByText("Source")).toBeNull();
  });
});
