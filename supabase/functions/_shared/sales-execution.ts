export interface MeetingBrief {
  objective: string;
  questions: string[];
  demo_steps: string[];
  risks: string[];
  next_step: string;
}
export function parseMeetingBrief(raw: string): MeetingBrief {
  const x: unknown = JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, ""));
  if (!x || typeof x !== "object") throw new Error("Invalid meeting brief");
  const v = x as Record<string, unknown>;
  function str(k: string) {
    const value = v[k];
    if (typeof value !== "string" || !value.trim()) throw new Error("Invalid meeting brief: " + k);
    return value.trim().slice(0, 1000);
  }
  function list(k: string) {
    const value = v[k];
    if (!Array.isArray(value) || !value.length || value.some(i => typeof i !== "string" || !i.trim())) throw new Error("Invalid meeting brief: " + k);
    return (value as string[]).slice(0, 8).map(i => i.trim().slice(0, 500));
  }
  return { objective: str("objective"), questions: list("questions"), demo_steps: list("demo_steps"), risks: list("risks"), next_step: str("next_step") };
}
export function proposalAmount(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 1e12) return null;
  return value;
}
