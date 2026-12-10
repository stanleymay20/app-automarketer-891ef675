import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import Apps from "./Apps";

const mocks = vi.hoisted(() => ({ apps: [] as Array<Record<string, unknown>> }));
vi.mock("@/components/layout/DashboardLayout", () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/apps/AddAppDialog", () => ({ AddAppDialog: () => null }));
vi.mock("@/hooks/useApps", () => ({
  useApps: () => ({ data: mocks.apps, isLoading: false }),
  useDeleteApp: () => ({ mutate: vi.fn() }),
}));
vi.mock("@/hooks/useGenerateContent", () => ({
  useGenerateContent: () => ({ generateContent: vi.fn(), isGenerating: false }),
}));

const row = (id: string, name: string, website_url: unknown) => ({
  id, name, website_url, description: null, platforms: [], posts_count: 0,
});

afterEach(cleanup);

describe("Apps page website links", () => {
  it("renders a link only for safe stored URLs and never for legacy unsafe rows", () => {
    mocks.apps = [
      row("1", "Safe", "https://scrollmarketer.com/pricing"),
      row("2", "Legacy bare", "example.com"),
      row("3", "Script", "javascript:alert(document.cookie)"),
      row("4", "Data", "data:text/html,<script>alert(1)</script>"),
      row("5", "Obfuscated", "java\tscript:alert(1)"),
      row("6", "ProtoRelative", "//evil.example"),
      row("7", "Empty", null),
    ];
    render(<MemoryRouter><Apps /></MemoryRouter>);

    expect(screen.getByRole("link", { name: "Open Safe website" }))
      .toHaveAttribute("href", "https://scrollmarketer.com/pricing");
    expect(screen.getByRole("link", { name: "Open Legacy bare website" }))
      .toHaveAttribute("href", "https://example.com/");
    for (const name of ["Script", "Data", "Obfuscated", "ProtoRelative", "Empty"]) {
      expect(screen.queryByRole("link", { name: `Open ${name} website` })).toBeNull();
    }
    for (const a of document.querySelectorAll("a[href]")) {
      expect(a.getAttribute("href")).not.toMatch(/^\s*(javascript|data|vbscript):/i);
    }
  });
});
