export const ONBOARDING = ["not_started","in_progress","completed"] as const;
export type OnboardingStatus=typeof ONBOARDING[number];
export interface SuccessRecord {
  onboarding:OnboardingStatus;
  satisfaction:number|null;
  last_check_in:string|null;
  next_check_in:string|null;
  renewal_date:string|null;
  issues:string;
  goals:string;
  expansion_interest:string;
  updated_at:string;
}
export function validDate(value:unknown):value is string {
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const ms=Date.parse(value+"T00:00:00Z");
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value;
}
export function validateSuccessRecord(input:unknown,now:Date):SuccessRecord {
  if(!input||typeof input!=="object")throw new Error("Customer success record required");
  const x=input as Record<string,unknown>;
  if(!ONBOARDING.includes(x.onboarding as OnboardingStatus))throw new Error("Invalid onboarding status");
  if(x.satisfaction!==null&&(typeof x.satisfaction!=="number"||!Number.isInteger(x.satisfaction)||x.satisfaction<1||x.satisfaction>5))throw new Error("Satisfaction must be 1–5 or unknown");
  function date(k:string){const v=x[k];if(v===null)return null;if(!validDate(v))throw new Error("Invalid "+k);return v;}
  function str(k:string){const v=x[k];if(typeof v!=="string"||v.length>2000)throw new Error("Invalid "+k);return v.trim();}
  const last=date("last_check_in"), next=date("next_check_in"), renewal=date("renewal_date");
  if(last&&last>now.toISOString().slice(0,10))throw new Error("Last check-in cannot be in the future");
  if(last&&next&&next<last)throw new Error("Next check-in cannot precede last check-in");
  return {onboarding:x.onboarding as OnboardingStatus,satisfaction:x.satisfaction as number|null,last_check_in:last,next_check_in:next,renewal_date:renewal,issues:str("issues"),goals:str("goals"),expansion_interest:str("expansion_interest"),updated_at:now.toISOString()};
}
export function readSuccessRecord(input:unknown):SuccessRecord|null{
  if(!input||typeof input!=="object")return null;
  const updated=(input as Record<string,unknown>).updated_at;
  if(typeof updated!=="string"||!Number.isFinite(Date.parse(updated)))return null;
  try{return validateSuccessRecord(input,new Date(updated));}catch{return null;}
}
export type SuccessTask="verify_acceptance"|"record_baseline"|"resolve_issue"|"review_satisfaction"|"complete_onboarding"|"review_renewal"|"check_in"|"review_expansion"|"monitor";
export function successTasks(record:SuccessRecord|null,acceptanceEvidence:boolean,today:string):SuccessTask[]{
  if(!validDate(today))throw new Error("Invalid current date");
  if(!acceptanceEvidence)return ["verify_acceptance"];
  if(!record)return ["record_baseline"];
  const tasks:SuccessTask[]=[];
  if(record.issues.trim())tasks.push("resolve_issue");
  if(record.satisfaction!==null&&record.satisfaction<=2)tasks.push("review_satisfaction");
  if(record.onboarding!=="completed")tasks.push("complete_onboarding");
  if(record.renewal_date&&Date.parse(record.renewal_date)-Date.parse(today)<=30*86400000)tasks.push("review_renewal");
  if(!record.next_check_in||record.next_check_in<=today)tasks.push("check_in");
  if(record.expansion_interest.trim()&&record.onboarding==="completed"&&record.satisfaction!==null&&record.satisfaction>=4&&!record.issues.trim())tasks.push("review_expansion");
  return tasks.length?tasks:["monitor"];
}
export interface SuccessPlan {summary:string;actions:string[];questions:string[];risks:string[];}
export function parseSuccessPlan(raw:string):SuccessPlan{
  const x:unknown=JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,"").replace(/\s*\x60\x60\x60$/,""));
  if(!x||typeof x!=="object")throw new Error("Invalid success plan");
  const v=x as Record<string,unknown>;
  if(typeof v.summary!=="string"||!v.summary.trim())throw new Error("Invalid summary");
  function arr(k:string){const a=v[k];if(!Array.isArray(a)||!a.length||a.some(i=>typeof i!=="string"||!i.trim()))throw new Error("Invalid "+k);return(a as string[]).slice(0,8).map(i=>i.trim().slice(0,600));}
  return {summary:v.summary.trim().slice(0,2000),actions:arr("actions"),questions:arr("questions"),risks:arr("risks")};
}
