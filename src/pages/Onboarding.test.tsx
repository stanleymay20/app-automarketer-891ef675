import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Onboarding from "./Onboarding";
import { WEBSITE_URL_ERROR } from "@/lib/websiteUrl";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  insert: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "owner" }, loading: false }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }), toast: mocks.toast }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: mocks.invoke },
    from: (table: string) => table === "apps"
      ? { insert: mocks.insert }
      : { update: () => ({ eq: () => Promise.resolve({ error: null }) }) },
  },
}));

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><Onboarding /></MemoryRouter></QueryClientProvider>);
}
const urlInput = () => screen.getByLabelText("Website or App Store URL");
const invalidToast = () => expect(mocks.toast).toHaveBeenCalledWith(
  expect.objectContaining({ title: "Invalid website URL", description: WEBSITE_URL_ERROR, variant: "destructive" }));

async function completeWizard(url: string) {
  fireEvent.change(urlInput(), { target: { value: url } });
  fireEvent.change(screen.getByLabelText("App Name *"), { target: { value: "Scroll" } });
  fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
  fireEvent.change(screen.getByLabelText("What does your app do? *"), { target: { value: "Marketing" } });
  fireEvent.change(screen.getByLabelText("Who is it for? *"), { target: { value: "Founders" } });
  fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
  fireEvent.click(screen.getByRole("button", { name: /LinkedIn/ }));
  fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
  fireEvent.click(screen.getByRole("button", { name: /Start Autopilot/ }));
}

beforeEach(() => {
  mocks.invoke.mockReset();
  mocks.insert.mockReset().mockResolvedValue({ error: null });
  mocks.toast.mockReset();
});
afterEach(cleanup);

describe("Onboarding website URL validation", () => {
  it.each(["javascript:alert(1)", "data:text/html,x", "//evil.example", "https://user:pw@example.com", "file:///etc/passwd"])(
    "does not send %j for website analysis", (url) => {
      mount();
      fireEvent.change(urlInput(), { target: { value: url } });
      fireEvent.click(screen.getByRole("button", { name: /Analyze/ }));
      expect(mocks.invoke).not.toHaveBeenCalled();
      invalidToast();
    });

  it("sends only the normalised absolute https URL for analysis", async () => {
    mocks.invoke.mockResolvedValue({ data: { name: "Example", description: "d", target_audience: "t",
      brand_tone: "professional", key_themes: [], value_props: [] }, error: null });
    mount();
    fireEvent.change(urlInput(), { target: { value: "  example.com/app  " } });
    fireEvent.click(screen.getByRole("button", { name: /Analyze/ }));
    await waitFor(() => expect(mocks.invoke).toHaveBeenCalledWith("analyze-website",
      { body: { url: "https://example.com/app" } }));
  });

  it("refuses to persist an unsafe URL at completion", async () => {
    mount();
    await completeWizard("javascript:alert(1)");
    expect(mocks.insert).not.toHaveBeenCalled();
    invalidToast();
  });

  it("persists the normalised safe URL, or null when empty", async () => {
    mount();
    await completeWizard("https://scrollmarketer.com");
    await waitFor(() => expect(mocks.insert).toHaveBeenCalledWith(
      expect.objectContaining({ website_url: "https://scrollmarketer.com/" })));
    cleanup(); mocks.insert.mockClear();
    mount();
    await completeWizard("");
    await waitFor(() => expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ website_url: null })));
  });
});
