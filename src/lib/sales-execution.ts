import { proposalAmount } from "../../supabase/functions/_shared/sales-execution";
export type ProposalState = "draft" | "sent" | "viewed" | "accepted" | "rejected" | "expired";
const transitions: Record<ProposalState, ProposalState[]> = { draft: ["sent", "expired"], sent: ["viewed", "accepted", "rejected", "expired"], viewed: ["accepted", "rejected", "expired"], accepted: [], rejected: [], expired: [] };
export function canTransitionProposal(from: ProposalState, to: ProposalState, value: unknown, evidence?: string): boolean {
  if (!transitions[from]?.includes(to)) return false;
  if (["sent", "accepted"].includes(to) && (proposalAmount(value) === null || !evidence?.trim())) return false;
  return true;
}
export interface CalendarMeeting { id: string; title: string; scheduled_at: string; duration_minutes: number; status: string; meeting_url?: string | null; location?: string | null; }
export function meetingWindow(start: string, duration: number) {
  const ms = Date.parse(start);
  if (!Number.isFinite(ms) || !Number.isInteger(duration) || duration < 5 || duration > 480) throw new Error("Invalid meeting date or duration");
  return { start: ms, end: ms + duration * 60000 };
}
export function meetingOverlaps(start: string, duration: number, existing: Pick<CalendarMeeting, "scheduled_at" | "duration_minutes" | "status">[]) {
  const a = meetingWindow(start, duration);
  return existing.some(m => {
    if (m.status !== "scheduled") return false;
    const b = meetingWindow(m.scheduled_at, m.duration_minutes);
    return a.start < b.end && b.start < a.end;
  });
}
function escapeICS(value: string) { return value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;"); }
function stamp(ms: number) { return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z"); }
function fold(line: string) {
  const encoder = new TextEncoder();
  let current = "", bytes = 0;
  const lines: string[] = [];
  for (const char of line) {
    const n = encoder.encode(char).length;
    if (bytes + n > 75) { lines.push(current); current = " "; bytes = 1; }
    current += char; bytes += n;
  }
  lines.push(current);
  return lines.join("\r\n");
}
export function meetingCalendar(m: CalendarMeeting, now = Date.now()) {
  if (m.status !== "scheduled") throw new Error("Only scheduled meetings can be exported");
  const w = meetingWindow(m.scheduled_at, m.duration_minutes);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Scroll Marketer//Sales meetings//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    "UID:" + escapeICS(m.id) + "@scrollmarketer", "DTSTAMP:" + stamp(now), "DTSTART:" + stamp(w.start), "DTEND:" + stamp(w.end),
    "SUMMARY:" + escapeICS(m.title), ...(m.location ? ["LOCATION:" + escapeICS(m.location)] : []),
    ...(m.meeting_url && /^https?:\/\//i.test(m.meeting_url) ? ["DESCRIPTION:" + escapeICS(m.meeting_url)] : []),
    "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
