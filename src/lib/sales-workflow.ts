export interface SalesCandidate {
  id: string;
  category: string;
  stage: string;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_linkedin?: string | null;
  autopilot_state?: string | null;
  review_status?: string | null;
  next_action_at?: string | null;
}
export type SalesTask = "research" | "review" | "follow-up" | "meeting" | "proposal" | "none";
export function salesTask(p: SalesCandidate, now = Date.now()): SalesTask {
  if (p.category !== "customer" || ["won", "lost"].includes(p.stage) ||
      ["paused", "blocked", "opted_out", "sending", "done"].includes(p.autopilot_state ?? "") ||
      p.review_status === "rejected") return "none";
  if (p.stage === "proposal") return "proposal";
  if (p.stage === "meeting" || p.stage === "responded") return "meeting";
  if (p.stage === "contacted") {
    const due = p.next_action_at ? Date.parse(p.next_action_at) : NaN;
    return Number.isFinite(due) && due <= now ? "follow-up" : "none";
  }
  if (!["new", "saved", "qualified"].includes(p.stage)) return "none";
  if (["sent", "auto_sent", "queued"].includes(p.autopilot_state ?? "")) return "none";
  if (p.review_status === "pending" || p.autopilot_state === "review_required") return "review";
  return "research";
}
