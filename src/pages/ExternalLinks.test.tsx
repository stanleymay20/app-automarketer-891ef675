import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import Funding from "./Funding";
import Investors from "./Investors";

// Stored values a scraper, AI response or older app version might have written.
const HOSTILE = [
  "javascript:alert(document.cookie)",
  "data:text/html,<script>alert(1)</script>",
  "java\tscript:alert(1)",
  "//evil.example/phish",
  "https://user:pw@evil.example/",
];
const SAFE = "https://www.foerderdatenbank.de/grant/42";

const { mocks, mutation } = vi.hoisted(() => ({
  mocks: { grants: [] as unknown[], prospects: [] as unknown[] },
  mutation: () => ({ mutate: () => {}, isPending: false }),
}));

vi.mock("@/components/layout/DashboardLayout", () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/hooks/useApps", () => ({ useApps: () => ({ data: [{ id: "app1", name: "Scroll" }] }) }));
vi.mock("@/hooks/useGrants", () => ({
  useGrants: () => ({ data: mocks.grants, isLoading: false }),
  useGrantApplications: () => ({ data: [] }),
  useDiscoverGrants: mutation, useQualifyGrant: mutation, useGenerateApplication: mutation,
  useUpdateGrant: mutation, useUpdateApplication: mutation, useAddGrantManually: mutation,
}));
vi.mock("@/hooks/useProspects", () => ({
  useProspects: () => ({ data: mocks.prospects, isLoading: false }),
  useDiscoverProspects: mutation,
}));

afterEach(cleanup);

const anchors = () => Array.from(document.querySelectorAll("a[href]")).map((a) => a.getAttribute("href") ?? "");
function expectNoUnsafeHref() {
  for (const href of anchors()) {
    expect(href.startsWith("/") || /^https?:\/\//.test(href)).toBe(true);
    expect(href).not.toMatch(/javascript|data:|evil\.example/i);
  }
}

describe("Funding page source links", () => {
  it("links only the safe stored grant URL", () => {
    mocks.grants = [SAFE, ...HOSTILE].map((url, i) => ({
      id: `g${i}`, title: `Grant ${i}`, url, status: "new", fit_score: 50,
    }));
    render(<MemoryRouter><Funding /></MemoryRouter>);
    expect(screen.getByText("Grant 5")).toBeInTheDocument(); // hostile rows still render as data
    const sources = screen.getAllByRole("link", { name: /Source/ });
    expect(sources).toHaveLength(1);
    expect(sources[0]).toHaveAttribute("href", SAFE);
    expect(sources[0]).toHaveAttribute("rel", "noopener noreferrer");
    expectNoUnsafeHref();
  });
});

describe("Investors page source links", () => {
  it("links only the safe stored prospect URL and keeps internal navigation", async () => {
    mocks.prospects = [SAFE, ...HOSTILE].map((url, i) => ({
      id: `p${i}`, name: `Investor ${i}`, url, category: "investor", stage: "new", prospect_score: 90 - i,
    }));
    render(<MemoryRouter><Investors /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Investor 5")).toBeInTheDocument());
    const sources = screen.getAllByRole("link", { name: /Source/ });
    expect(sources).toHaveLength(1);
    expect(sources[0]).toHaveAttribute("href", SAFE);
    // Internal router links are untouched.
    expect(screen.getAllByRole("link", { name: /Review/ })[0]).toHaveAttribute("href", "/prospects");
    expectNoUnsafeHref();
  });
});
