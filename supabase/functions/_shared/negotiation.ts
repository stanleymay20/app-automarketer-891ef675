export interface NegotiationAssessment { decision: "within_limits" | "approval_required"; reason: string; offered_price: number; floor: number; }
export function assessCounteroffer(list: unknown, floor: unknown, offered: unknown): NegotiationAssessment {
  const values = [list, floor, offered];
  if (values.some(v => typeof v !== "number" || !Number.isFinite(v) || v <= 0 || v > 1e12)) throw new Error("Enter valid positive commercial amounts");
  const [l,f,o] = values as number[];
  if (f > l) throw new Error("Minimum authorized price cannot exceed proposal price");
  if (o > l) return {decision:"approval_required",reason:"Counteroffer exceeds the recorded proposal; confirm scope and price.",offered_price:o,floor:f};
  if (o < f) return {decision:"approval_required",reason:"Counteroffer below the authorized minimum.",offered_price:o,floor:f};
  return {decision:"within_limits",reason:"Price is within the stated range; human approval is still required.",offered_price:o,floor:f};
}
export interface NegotiationBrief { summary: string; options: string[]; questions: string[]; draft: string; }
export function parseNegotiationBrief(raw: string): NegotiationBrief {
  const x: unknown=JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,"").replace(/\s*\x60\x60\x60$/,""));
  if(!x || typeof x !== "object")throw new Error("Invalid negotiation brief");
  const v=x as Record<string,unknown>;
  function str(k:string){const s=v[k];if(typeof s!=="string"||!s.trim())throw new Error("Invalid "+k);return s.trim().slice(0,2000);}
  function arr(k:string){const a=v[k];if(!Array.isArray(a)||!a.length||a.some(s=>typeof s!=="string"||!s.trim()))throw new Error("Invalid "+k);return (a as string[]).slice(0,6).map(s=>s.trim().slice(0,600));}
  return {summary:str("summary"),options:arr("options"),questions:arr("questions"),draft:str("draft")};
}
export function normalizeCurrency(value: unknown): string {
  return typeof value === "string" && /^[A-Z]{3}$/.test(value.trim().toUpperCase()) ? value.trim().toUpperCase() : "UNKNOWN";
}
export interface PaymentAttestation { amount: number; currency: string; reference: string; recorded_at: string; source: "manual"; }
export function makePaymentAttestation(acceptedAmount: unknown,currency:unknown,amount:unknown,reference:unknown,now:Date): PaymentAttestation {
  if(typeof acceptedAmount!=="number"||!Number.isFinite(acceptedAmount)||acceptedAmount<=0||typeof amount!=="number"||!Number.isFinite(amount)||amount<=0||amount>acceptedAmount)throw new Error("Payment must be positive and no greater than the accepted amount");
  const c=normalizeCurrency(currency);
  if(c==="UNKNOWN"||typeof reference!=="string"||reference.trim().length<3||reference.trim().length>200)throw new Error("Currency and external receipt reference required");
  return {amount,currency:c,reference:reference.trim(),recorded_at:now.toISOString(),source:"manual"};
}
export function readPaymentAttestation(value: unknown): PaymentAttestation | null {
  if(!value||typeof value!=="object")return null;
  const v=value as Record<string,unknown>;
  if(v.source!=="manual"||typeof v.recorded_at!=="string"||!Number.isFinite(Date.parse(v.recorded_at)))return null;
  try{return makePaymentAttestation(v.amount,v.currency,v.amount,v.reference,new Date(v.recorded_at));}catch{return null;}
}
