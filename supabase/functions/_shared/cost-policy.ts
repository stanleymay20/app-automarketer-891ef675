// Fail closed for operations that may consume metered provider credits.
// Server deployment configuration only; requests cannot override it.
export function meteredOperationsAllowed(value:unknown):boolean{return value==="true";}
export function requiresMeteredSalesAction(action:unknown):boolean{
 return typeof action==="string"&&["generate_outreach","generate_campaign","analyze_reply","prepare_meeting","prepare_negotiation","prepare_success_plan"].includes(action);
}
export function meteredOperationDenied(value:unknown):Response|null{
 if(meteredOperationsAllowed(value))return null;
 return new Response(JSON.stringify({error:"Zero additional cost mode: metered provider operation disabled. Use ChatGPT to prepare a draft or ask the administrator to authorize provider usage.",code:"METERED_OPERATION_DISABLED"}),{status:403,headers:{"Content-Type":"application/json","Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type"}});
}
export function enforceMeteredOperation():Response|null{
 return meteredOperationDenied(Deno.env.get("SCROLL_ALLOW_METERED_OPERATIONS"));
}
