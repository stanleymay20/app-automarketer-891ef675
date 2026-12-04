import { describe, expect, it } from "vitest";
import { salesTask, type SalesCandidate } from "./sales-workflow";
const candidate: SalesCandidate = { id: "1", category: "customer", stage: "new" };
describe("review-first sales tasks", () => {
  it("routes new accounts to research and pending accounts to review", () => {
    expect(salesTask(candidate)).toBe("research");
    expect(salesTask({...candidate, review_status: "pending"})).toBe("review");
  });
  it("does not revive rejected, paused, opted-out, queued or noncustomer prospects", () => {
    for (const autopilot_state of ["paused", "blocked", "opted_out", "sending", "queued", "sent", "auto_sent", "done"])
      expect(salesTask({...candidate, autopilot_state})).toBe("none");
    expect(salesTask({...candidate, review_status: "rejected"})).toBe("none");
    expect(salesTask({...candidate, category: "investor"})).toBe("none");
    expect(salesTask({...candidate, stage: "won"})).toBe("none");
  });
  it("surfaces only due follow-ups", () => {
    expect(salesTask({...candidate, stage: "contacted", next_action_at: "2026-01-01"}, Date.parse("2026-01-02"))).toBe("follow-up");
    expect(salesTask({...candidate, stage: "contacted", next_action_at: "2026-01-03"}, Date.parse("2026-01-02"))).toBe("none");
    expect(salesTask({...candidate, stage: "contacted"})).toBe("none");
  });
  it("hands off replies, meetings and proposals without sending", () => {
    expect(salesTask({...candidate, stage: "responded"})).toBe("meeting");
    expect(salesTask({...candidate, stage: "meeting"})).toBe("meeting");
    expect(salesTask({...candidate, stage: "proposal"})).toBe("proposal");
  });
});
