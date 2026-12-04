import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { NegotiationAssessment, NegotiationBrief, PaymentAttestation } from "../../supabase/functions/_shared/negotiation";
export function usePrepareNegotiation(){
 return useMutation({mutationFn:async(input:{prospect_id:string;proposal_id:string;minimum_price:number;counteroffer:number;customer_request:string})=>{
 const {data,error}=await supabase.functions.invoke<{ok:boolean;proposal_id:string;assessment:NegotiationAssessment;brief:NegotiationBrief}>("prospect-action",{body:{...input,action:"prepare_negotiation"}});
 if(error)throw error;if(!data?.ok||!data.brief||data.proposal_id!==input.proposal_id)throw new Error("Negotiation preparation failed");return data;
 }});
}
export function useRecordPaymentAttestation(){
 const qc=useQueryClient();
 return useMutation({mutationFn:async(input:{prospect_id:string;proposal_id:string;payment_amount:number;receipt_reference:string})=>{
 const {data,error}=await supabase.functions.invoke<{ok:boolean;proposal_id:string;payment:PaymentAttestation}>("prospect-action",{body:{...input,action:"record_payment_attestation"}});
 if(error)throw error;if(!data?.ok||!data.payment||data.proposal_id!==input.proposal_id)throw new Error("Recording failed");return data;
 },onSuccess:()=>qc.invalidateQueries({queryKey:["proposals"]})});
}
