import {meteredOperationDenied,meteredOperationsAllowed,requiresMeteredSalesAction} from "./cost-policy.ts";
Deno.test("metered operation gate is denied by default",async()=>{
 for(const value of [undefined,null,"","false","TRUE","1",true]){
  if(meteredOperationsAllowed(value))throw new Error("Nonexplicit authorization accepted");
  const denied=meteredOperationDenied(value);
  if(!denied||denied.status!==403||(await denied.json()).code!=="METERED_OPERATION_DISABLED")throw new Error("Missing denial");
 }
 if(meteredOperationDenied("true"))throw new Error("Explicit server permission rejected");
});
Deno.test("sales AI actions are gated, manual evidence stays available",()=>{
 for(const action of ["generate_outreach","generate_campaign","analyze_reply","prepare_meeting","prepare_negotiation","prepare_success_plan"])if(!requiresMeteredSalesAction(action))throw new Error(action);
 for(const action of ["save","mark_qualified","save_success_record","record_payment_attestation","mark_lost"])if(requiresMeteredSalesAction(action))throw new Error(action);
});
