import {describe,it,expect} from "vitest";
import {outreachBlock,normalizeRecipient,escapeLike,canDispatch,validConversionEvent} from "../../supabase/functions/_shared/outreach-safety";
describe("outreach release controls",()=>{
it("fails closed for opted out and blocked records regardless of stage",()=>{expect(outreachBlock({stage:"qualified",autopilot_state:"opted_out"})).not.toBeNull();expect(outreachBlock({stage:"qualified",pipeline_stage:"closed_lost"})).not.toBeNull();expect(outreachBlock({review_status:"rejected"})).not.toBeNull();expect(outreachBlock({stage:"qualified"})).toBeNull();});
it("requires approval, explicit activation, consent and no restriction",()=>{expect(canDispatch(true,true,true,false)).toBe(true);expect(canDispatch(true,false,true,false)).toBe(false);expect(canDispatch(true,true,false,false)).toBe(false);expect(canDispatch(true,true,true,true)).toBe(false);expect(canDispatch(false,true,true,false)).toBe(false);});
it("normalizes exact addresses and rejects injected recipients",()=>{expect(normalizeRecipient(" A_b@example.com ")).toBe("a_b@example.com");expect(normalizeRecipient("a@b.com,c@d.com")).toBeNull();expect(escapeLike("a_b%")).toBe("a\\_b\\%");});
it("requires explicit conversion event identity and currency",()=>{const v={email:"a@example.com",slug:"app",event_id:"order-1",amount:25,currency:"EUR"};expect(validConversionEvent(v).eventId).toBe("order-1");for(const bad of [{...v,slug:""},{...v,event_id:""},{...v,amount:"25"},{...v,currency:""},{...v,amount:-1}])expect(()=>validConversionEvent(bad)).toThrow();});
});
