import {describe,it,expect} from "vitest";
import {commandReport,type CommandData,type CommandProposal} from "./revenue-command";
const now=Date.parse("2026-12-04T10:00:00Z");
const base:CommandProposal={id:"p",app_id:"a",prospect_id:"s",proposal_title:"Deal",status:"accepted",proposal_value:100,currency:"EUR",evidence:{accepted_confirmation:"email"},expires_at:null};
const data=(proposals:CommandProposal[]=[]):CommandData=>({prospects:[],proposals,meetings:[],conversions:[]});
const receipt={amount:50,currency:"EUR",reference:"receipt-1",recorded_at:"2026-12-04T09:00:00Z",source:"manual"};
describe("revenue command evidence",()=>{
it("does not treat accepted amounts as cash and preserves currency",()=>{const r=commandReport(data([base,{...base,id:"usd",currency:"USD",proposal_value:200}]),null,now);expect(r.acceptedAmounts).toEqual([{currency:"EUR",amount:100},{currency:"USD",amount:200}]);expect(r.attestedAmounts).toEqual([]);});
it("excludes duplicate references even across offerings",()=>{const p={...base,evidence:{...base.evidence,manual_payment_attestation:receipt}};const r=commandReport(data([p,{...p,id:"p2",app_id:"b"}]),"a",now);expect(r.attestedAmounts).toEqual([]);expect(r.invalidReceipts).toBe(1);});
it("keeps a unique valid attestation separate from conversion totals",()=>{const d=data([{...base,evidence:{...base.evidence,manual_payment_attestation:receipt}}]);d.conversions=[{id:"c",app_id:"a",amount:50,currency:"EUR"}];const r=commandReport(d,"a",now);expect(r.attestedAmounts).toEqual([{currency:"EUR",amount:50}]);expect(r.conversionAmounts).toEqual([{currency:"EUR",amount:50}]);});
it("excludes expired open proposals and unconfirmed acceptance from commercial amounts",()=>{const r=commandReport(data([{...base,status:"sent",expires_at:"2026-12-01"},{...base,id:"2",evidence:{}}]),null,now);expect(r.openProposals).toBe(0);expect(r.acceptedAmounts).toEqual([]);expect(r.tasks[0].action).toBe("Reconcile external acceptance evidence");});
it("does not create sales actions for restricted prospects",()=>{const d=data([{...base,status:"sent"}]);d.prospects=[{id:"s",app_id:"a",name:"Customer",category:"customer",stage:"proposal",autopilot_state:"opted_out"}];expect(commandReport(d,null,now).tasks.filter(t=>t.team==="Sales")).toEqual([]);});
it("prioritizes customer issues over new research and scopes offerings",()=>{const d=data();d.prospects=[{id:"s",app_id:"a",name:"New",category:"customer",stage:"new"},{id:"b",app_id:"b",name:"Other",category:"customer",stage:"new"}];d.meetings=[{id:"m",app_id:"a",prospect_id:"s",title:"Meeting",status:"scheduled",scheduled_at:"2026-12-04T12:00:00Z"}];const r=commandReport(d,"a",now);expect(r.prospects).toBe(1);expect(r.tasks[0].id).toBe("meeting:m");});
});
