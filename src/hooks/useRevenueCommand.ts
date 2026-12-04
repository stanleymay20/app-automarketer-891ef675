import {useQuery} from "@tanstack/react-query";
import {useAuth} from "@/contexts/AuthContext";
import {supabase} from "@/integrations/supabase/client";
import type {CommandData} from "@/lib/revenue-command";
const LIMIT=500;
export function useRevenueCommand(){
 const {user}=useAuth();
 return useQuery({queryKey:["revenue-command",user?.id],enabled:!!user,queryFn:async()=>{
 if(!user)throw new Error("Not authenticated");
 const id=user.id;
 const results=await Promise.all([
 supabase.from("apps").select("id,name").eq("user_id",id).order("id").limit(LIMIT+1),
 supabase.from("prospects").select("id,app_id,name,category,stage,autopilot_state,review_status,next_action_at,prospect_score").eq("user_id",id).eq("category","customer").order("id").limit(LIMIT+1),
 supabase.from("proposals").select("id,app_id,prospect_id,proposal_title,status,proposal_value,currency,evidence,expires_at").eq("user_id",id).order("id").limit(LIMIT+1),
 supabase.from("meetings").select("id,app_id,prospect_id,title,status,scheduled_at").eq("user_id",id).eq("status","scheduled").order("scheduled_at").order("id").limit(LIMIT+1),
 supabase.from("conversions").select("id,app_id,amount,currency").eq("user_id",id).order("id").limit(LIMIT+1)
 ]);
 for(const r of results)if(r.error)throw new Error("Could not load revenue evidence: "+r.error.message);
 const [apps,prospects,proposals,meetings,conversions]=results.map(r=>(r.data??[]).slice(0,LIMIT));
 return {apps:apps as unknown as {id:string;name:string}[],data:{prospects,proposals,meetings,conversions} as unknown as CommandData,truncated:results.some(r=>(r.data??[]).length>LIMIT)};
 }});
}
