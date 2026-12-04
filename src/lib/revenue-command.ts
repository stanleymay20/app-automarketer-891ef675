import {salesTask,type SalesCandidate} from "./sales-workflow";
import {groupCurrencyAmounts} from "./revenue-integrity";
import {readSuccessRecord,successTasks,type SuccessTask} from "../../supabase/functions/_shared/customer-success";
import {readPaymentAttestation,normalizeCurrency} from "../../supabase/functions/_shared/negotiation";
export interface CommandProspect extends SalesCandidate { app_id:string|null; name:string; prospect_score?:number|null; }
export interface CommandProposal { id:string;app_id:string|null;prospect_id:string|null;proposal_title:string;status:string;proposal_value:number|null;currency:string;evidence:Record<string,unknown>|null;expires_at:string|null; }
export interface CommandMeeting { id:string;app_id:string|null;prospect_id:string|null;title:string;status:string;scheduled_at:string; }
export interface CommandConversion {id:string;app_id:string;amount:number;currency:string;}
export interface CommandData {prospects:CommandProspect[];proposals:CommandProposal[];meetings:CommandMeeting[];conversions:CommandConversion[];}
export interface CommandTask {id:string;appId:string|null;name:string;action:string;team:"Sales"|"Customer success"|"Commercial controls"|"Marketing";priority:number;path:string;}
const successActions:Record<SuccessTask,[string,number]>={verify_acceptance:["Reconcile external acceptance evidence",100],record_baseline:["Record onboarding and customer baseline",77],resolve_issue:["Resolve recorded customer issue",99],review_satisfaction:["Investigate low observed satisfaction",98],complete_onboarding:["Complete onboarding",75],review_renewal:["Review confirmed renewal date",90],check_in:["Review due check-in",72],review_expansion:["Review customer-requested expansion",55],monitor:["Monitor customer progress",0]};
const salesActions={research:["Research and qualify",35,"/first-client"],review:["Review proposed outreach",65,"/review"],"follow-up":["Review due follow-up",70,"/inbox"],meeting:["Review next meeting / response",80,"/meetings"],proposal:["Review commercial opportunity",85,"/proposals"],none:["",0,"/prospects"]} as const;
function positive(value:unknown):value is number{return typeof value==="number"&&Number.isFinite(value)&&value>0;}
function confirmed(p:CommandProposal){return typeof p.evidence?.accepted_confirmation==="string"&&!!p.evidence.accepted_confirmation.trim();}
export function commandReport(data:CommandData,appId:string|null,now:number){
 const belongs=(r:{app_id:string|null})=>appId===null||r.app_id===appId;
 const prospects=data.prospects.filter(p=>belongs(p)&&p.category==="customer");
 const proposals=data.proposals.filter(belongs),meetings=data.meetings.filter(belongs),conversions=data.conversions.filter(belongs);
 const tasks:CommandTask[]=[];
 const today=new Date(now).toISOString().slice(0,10);
 const active=proposals.filter(p=>["sent","viewed"].includes(p.status));
 const accepted=proposals.filter(p=>p.status==="accepted");
 const open=active.filter(p=>!p.expires_at||Date.parse(p.expires_at)>now);
 const receipts=accepted.map(p=>({p,receipt:readPaymentAttestation(p.evidence?.manual_payment_attestation)}));
 // Count repeated references across the loaded portfolio, not just the selected offering.
 const receiptRefs=new Map<string,number>();
 for(const p of data.proposals.filter(p=>p.status==="accepted")){const r=readPaymentAttestation(p.evidence?.manual_payment_attestation);if(r){const k=r.currency+":"+r.reference.trim().toLowerCase();receiptRefs.set(k,(receiptRefs.get(k)??0)+1);}}
 const validReceipts=receipts.filter(({p,receipt:r})=>r&&confirmed(p)&&positive(p.proposal_value)&&r.amount<=p.proposal_value&&normalizeCurrency(p.currency)===r.currency&&receiptRefs.get(r.currency+":"+r.reference.trim().toLowerCase())===1);
 const add=(id:string,appId:string|null,name:string,action:string,team:CommandTask["team"],priority:number,path:string)=>tasks.push({id,appId,name,action,team,priority,path});
 const restricted=new Set(data.prospects.filter(p=>["lost"].includes(p.stage)||["paused","blocked","opted_out","sending","done"].includes(p.autopilot_state??"")||p.review_status==="rejected").map(p=>p.id));
 const known=new Set(data.prospects.filter(p=>p.category==="customer").map(p=>p.id));
 for(const p of prospects){const task=salesTask(p,now);if(task!=="none"){const [action,priority,path]=salesActions[task];add("prospect:"+p.id,p.app_id,p.name,action,"Sales",priority,path);}}
 for(const p of active){if(p.expires_at&&!(Date.parse(p.expires_at)>now)){add("expired:"+p.id,p.app_id,p.proposal_title,"Reconcile expired or invalid proposal date","Commercial controls",92,"/proposals");continue;}if(!positive(p.proposal_value)||normalizeCurrency(p.currency)==="UNKNOWN"){add("price:"+p.id,p.app_id,p.proposal_title,"Reconcile missing or invalid commercial amount","Commercial controls",94,"/proposals");continue;}if(p.prospect_id&&known.has(p.prospect_id)&&!restricted.has(p.prospect_id))add("proposal:"+p.id,p.app_id,p.proposal_title,"Review sent proposal and customer decision","Sales",86,"/proposals");}
 for(const p of accepted){const evidence=confirmed(p);const record=readSuccessRecord(p.evidence?.customer_success_v1);
  for(const task of successTasks(record,evidence,today)){const [action,priority]=successActions[task];if(priority>0){const blocked=!p.prospect_id||!known.has(p.prospect_id)||restricted.has(p.prospect_id);if(blocked&&["check_in","review_expansion","review_renewal"].includes(task))continue;add("success:"+p.id+":"+task,p.app_id,p.proposal_title,action,"Customer success",priority,"/customer-success");}}
  const r=receipts.find(x=>x.p.id===p.id)?.receipt;
  if(evidence&&(!r||!validReceipts.some(x=>x.p.id===p.id)||r.amount<(p.proposal_value??0)))add("receipt:"+p.id,p.app_id,p.proposal_title,"Reconcile missing, partial or conflicting payment evidence","Commercial controls",95,"/proposals");
 }
 for(const m of meetings){const time=Date.parse(m.scheduled_at);if(m.status==="scheduled"&&Number.isFinite(time)&&time>=now&&time<=now+86400000&&(!m.prospect_id||(known.has(m.prospect_id)&&!restricted.has(m.prospect_id))))add("meeting:"+m.id,m.app_id,m.title,"Prepare scheduled meeting within 24 hours","Sales",93,"/meetings");}
 if(prospects.length===0&&appId!==null)add("discovery:"+appId,appId,"Selected offering","Review customer discovery and target market","Marketing",30,"/first-client");
 tasks.sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id));
 const amounts=(rows:CommandProposal[])=>groupCurrencyAmounts(rows.filter(p=>positive(p.proposal_value)).map(p=>({amount:p.proposal_value,currency:p.currency})));
 return {prospects:prospects.length,won:prospects.filter(p=>p.stage==="won").length,lost:prospects.filter(p=>p.stage==="lost").length,openProposals:open.length,acceptedDeals:accepted.length,acceptedEvidence:accepted.filter(confirmed).length,openAmounts:amounts(open),acceptedAmounts:amounts(accepted.filter(confirmed)),attestedAmounts:groupCurrencyAmounts(validReceipts.map(x=>({amount:x.receipt!.amount,currency:x.receipt!.currency}))),conversionAmounts:groupCurrencyAmounts(conversions),tasks,invalidReceipts:receipts.filter(x=>x.p.evidence?.manual_payment_attestation&&!validReceipts.some(y=>y.p.id===x.p.id)).length};
}
