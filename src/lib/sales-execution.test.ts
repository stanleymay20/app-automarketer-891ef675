import { describe, expect, it } from "vitest";
import { canTransitionProposal, meetingCalendar, meetingOverlaps } from "./sales-execution";
import { parseMeetingBrief, proposalAmount } from "../../supabase/functions/_shared/sales-execution";
describe("sales execution controls", () => {
  it("does not turn a draft directly into an accepted deal", () => {
    expect(canTransitionProposal("draft", "accepted", 500, "signed")).toBe(false);
    expect(canTransitionProposal("sent", "accepted", 500, "signed order")).toBe(true);
    expect(canTransitionProposal("sent", "accepted", 500, "")).toBe(false);
    expect(canTransitionProposal("accepted", "draft", 500, "x")).toBe(false);
  });
  it("rejects invalid or fabricated numeric amounts", () => {
    for (const v of [null, "", "200", -1, 0, Infinity, NaN]) expect(proposalAmount(v)).toBeNull();
    expect(proposalAmount(200)).toBe(200);
  });
  it("detects overlaps but allows adjacent or cancelled meetings", () => {
    const m = { scheduled_at: "2026-12-10T10:00:00Z", duration_minutes: 30, status: "scheduled" };
    expect(meetingOverlaps("2026-12-10T10:15:00Z", 20, [m])).toBe(true);
    expect(meetingOverlaps("2026-12-10T10:30:00Z", 20, [m])).toBe(false);
    expect(meetingOverlaps("2026-12-10T10:15:00Z", 20, [{...m, status:"cancelled"}])).toBe(false);
  });
  it("exports UTC calendar records without injecting extra fields", () => {
    const s = meetingCalendar({ id:"test", title:"Demo\nATTENDEE:bad", scheduled_at:"2026-12-10T11:00:00+01:00",duration_minutes:30,status:"scheduled" },0);
    expect(s).toContain("DTSTART:20261210T100000Z");
    expect(s).toContain("DTEND:20261210T103000Z");
    expect(s).not.toContain("\r\nATTENDEE:");
    expect(s).toContain("SUMMARY:Demo\\nATTENDEE:bad");
  });
  it("rejects invalid meeting briefs and accepts bounded structured output", () => {
    expect(() => parseMeetingBrief("{}")).toThrow();
    expect(parseMeetingBrief(JSON.stringify({objective:"Discover needs",questions:["What is the problem?"],demo_steps:["Show supported features"],risks:["Unverified needs"],next_step:"Agree next steps"})).questions).toHaveLength(1);
  });
});
