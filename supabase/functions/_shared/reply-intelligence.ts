export const INTENTS = ["interested", "meeting_request", "pricing_question", "objection", "not_now", "not_interested", "opt_out", "auto_reply", "unclear"] as const;
export type ReplyIntent = typeof INTENTS[number];
export interface ReplyAnalysis {
  intent: ReplyIntent;
  summary: string;
  next_action: string;
  draft: string | null;
}
export function obviousOptOut(text: string): boolean {
  // Conservative: false positives intentionally route to human review.
  return /\b(unsubscribe|remove me|stop (?:emailing|contacting|sending)|do not contact|don't contact|no more emails|delete my (?:data|details))\b|\b(keine weiteren (?:e-mails|nachrichten)|nicht mehr kontaktieren|abmelden)\b/i.test(text);
}
export function optOutAnalysis(): ReplyAnalysis {
  return { intent: "opt_out", summary: "Possible request to stop contact.", next_action: "Do not send another sales message. Verify and record the opt-out in the suppression process.", draft: null };
}
export function parseReplyAnalysis(raw: string): ReplyAnalysis {
  const v: unknown = JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, ""));
  if (!v || typeof v !== "object") throw new Error("Invalid reply analysis");
  const x = v as Record<string, unknown>;
  if (typeof x.intent !== "string" || !INTENTS.includes(x.intent as ReplyIntent) ||
      typeof x.summary !== "string" || !x.summary.trim() ||
      typeof x.next_action !== "string" || !x.next_action.trim() ||
      (x.draft !== null && typeof x.draft !== "string")) throw new Error("Invalid reply analysis");
  const intent = x.intent as ReplyIntent;
  if (intent === "opt_out") return optOutAnalysis();
  return { intent, summary: x.summary.slice(0, 1000), next_action: x.next_action.slice(0, 1000),
    draft: ["not_interested", "auto_reply", "unclear"].includes(intent) ? null : typeof x.draft === "string" ? x.draft.trim().slice(0, 3000) || null : null };
}
