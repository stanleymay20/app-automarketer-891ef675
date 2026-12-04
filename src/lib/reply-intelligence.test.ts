import { describe, expect, it } from "vitest";
import { obviousOptOut, parseReplyAnalysis } from "../../supabase/functions/_shared/reply-intelligence";
const result = (intent: string, draft: string | null = "Hello") => JSON.stringify({ intent, summary: "Summary", next_action: "Review", draft });
describe("sales reply guardrails", () => {
  it("recognizes explicit English and German stop-contact requests", () => {
    for (const text of ["Please unsubscribe me", "Do not contact me", "Bitte nicht mehr kontaktieren"]) expect(obviousOptOut(text)).toBe(true);
    expect(obviousOptOut("Can you send a demo?")).toBe(false);
  });
  it("drops drafts for opt-out, rejection, automated replies and unclear responses", () => {
    for (const intent of ["opt_out", "not_interested", "auto_reply", "unclear"]) expect(parseReplyAnalysis(result(intent)).draft).toBeNull();
  });
  it("accepts valid positive reply analysis", () => {
    expect(parseReplyAnalysis(result("meeting_request")).draft).toBe("Hello");
  });
  it("rejects malformed or unknown model output", () => {
    for (const raw of ["not JSON", "{}", result("execute_tool"), JSON.stringify({ intent: "interested", summary: 123, next_action: "Review", draft: null })]) expect(() => parseReplyAnalysis(raw)).toThrow();
  });
});
