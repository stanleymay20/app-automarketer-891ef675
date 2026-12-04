export function outreachBlock(p:{stage?:string|null;pipeline_stage?:string|null;autopilot_state?:string|null;review_status?:string|null;status?:string|null}):string|null{
 const stages=[p.stage,p.pipeline_stage,p.status].map(x=>(x??"").toLowerCase());
 if(stages.some(x=>["lost","closed_lost","unsubscribed","opted_out","dismissed","blocked"].includes(x)))return "Prospect is restricted";
 if(["paused","blocked","opted_out","done"].includes(p.autopilot_state??"")||p.review_status==="rejected")return "Prospect is restricted";
 return null;
}
export function normalizeRecipient(value:unknown):string|null{
 if(typeof value!=="string")return null;
 const v=value.trim().toLowerCase();
 return v.length<=254&&/^[^\s@<>(),;:\\]+@[^\s@<>(),;:\\]+\.[^\s@<>(),;:\\]+$/.test(v)?v:null;
}
export function escapeLike(value:string){return value.replace(/[\\%_]/g,x=>"\\"+x);}
export function canDispatch(approved:boolean,enabled:boolean,consent:boolean,blocked:boolean){return approved&&enabled&&consent&&!blocked;}
export function validConversionEvent(input:unknown){
 if(!input||typeof input!=="object")throw new Error("Invalid event");
 const x=input as Record<string,unknown>;
 const email=normalizeRecipient(x.email);
 const slug=typeof x.slug==="string"?x.slug.trim():"";
 const eventId=typeof x.event_id==="string"?x.event_id.trim():"";
 const currency=typeof x.currency==="string"?x.currency.trim().toUpperCase():"";
 if(!email||!slug||slug.length>200||!eventId||eventId.length>200||!/^[A-Za-z0-9._:-]+$/.test(eventId)||typeof x.amount!=="number"||!Number.isFinite(x.amount)||x.amount<0||x.amount>1e12||!/^[A-Z]{3}$/.test(currency))throw new Error("Explicit slug, event_id, valid email, currency and amount required");
 return {email,slug,eventId,currency,amount:x.amount};
}
