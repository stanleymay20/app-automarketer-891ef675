import {useMutation,useQueryClient} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import type {SuccessRecord,SuccessPlan} from "../../supabase/functions/_shared/customer-success";
export function useSaveCustomerSuccess(){
  const qc=useQueryClient();
  return useMutation({mutationFn:async(input:{prospect_id:string;proposal_id:string;expected_updated_at:string;success_record:Omit<SuccessRecord,"updated_at">})=>{
    const {data,error}=await supabase.functions.invoke<{ok:boolean;proposal_id:string;record:SuccessRecord;updated_at:string}>("prospect-action",{body:{...input,action:"save_success_record"}});
    if(error)throw error;if(!data?.ok||!data.record||data.proposal_id!==input.proposal_id)throw new Error("Save failed");return data;
  },onSuccess:()=>qc.invalidateQueries({queryKey:["proposals"]})});
}
export function usePrepareSuccessPlan(){
  return useMutation({mutationFn:async(input:{prospect_id:string;proposal_id:string})=>{
    const {data,error}=await supabase.functions.invoke<{ok:boolean;proposal_id:string;plan:SuccessPlan}>("prospect-action",{body:{...input,action:"prepare_success_plan"}});
    if(error)throw error;if(!data?.ok||!data.plan||data.proposal_id!==input.proposal_id)throw new Error("Plan failed");return data;
  }});
}
