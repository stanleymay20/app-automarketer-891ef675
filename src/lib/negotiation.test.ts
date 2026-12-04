import { describe, expect, it } from "vitest";
import { assessCounteroffer, makePaymentAttestation, readPaymentAttestation, parseNegotiationBrief } from "../../supabase/functions/_shared/negotiation";
import { groupCurrencyAmounts } from "./revenue-integrity";
describe("commercial integrity",()=>{
  it("enforces operator-provided price limits",()=>{expect(assessCounteroffer(1000,800,850).decision).toBe("within_limits");expect(assessCounteroffer(1000,800,799).decision).toBe("approval_required");expect(assessCounteroffer(1000,800,1100).decision).toBe("approval_required");expect(()=>assessCounteroffer(1000,1100,900)).toThrow();expect(()=>assessCounteroffer(1000,800,NaN)).toThrow();});
  it("keeps payment attestations within the accepted amount",()=>{const p=makePaymentAttestation(100,"EUR",50,"receipt-01",new Date(0));expect(p.source).toBe("manual");expect(readPaymentAttestation(p)).toEqual(p);expect(()=>makePaymentAttestation(100,"EUR",101,"receipt",new Date(0))).toThrow();expect(()=>makePaymentAttestation(100,"EUR",0,"receipt",new Date(0))).toThrow();expect(readPaymentAttestation({source:"provider",amount:100})).toBeNull();});
  it("never totals different currencies as one amount",()=>{expect(groupCurrencyAmounts([{amount:20,currency:"EUR"},{amount:10,currency:"USD"},{amount:5,currency:"eur"},{amount:3,currency:null}])).toEqual([{currency:"EUR",amount:25},{currency:"UNKNOWN",amount:3},{currency:"USD",amount:10}]);});
  it("rejects malformed negotiation output",()=>{expect(()=>parseNegotiationBrief("{}")).toThrow();expect(parseNegotiationBrief(JSON.stringify({summary:"Review",options:["Reduce scope"],questions:["What matters?"],draft:"Thanks for your feedback."})).draft).toBe("Thanks for your feedback.");});
});
