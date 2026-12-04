import {useState} from "react";
import {Link} from "react-router-dom";
import {DashboardLayout} from "@/components/layout/DashboardLayout";
import {Card,CardContent,CardHeader,CardTitle,CardDescription} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Badge} from "@/components/ui/badge";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {useProposals,type Proposal} from "@/hooks/useProposals";
import {useSaveCustomerSuccess,usePrepareSuccessPlan} from "@/hooks/useCustomerSuccess";
import {readSuccessRecord,successTasks,validateSuccessRecord,type SuccessRecord,type SuccessTask} from "../../supabase/functions/_shared/customer-success";
const labels:Record<SuccessTask,string>={verify_acceptance:"Verify external acceptance",record_baseline:"Record customer baseline",resolve_issue:"Resolve recorded issue",review_satisfaction:"Review low satisfaction",complete_onboarding:"Complete onboarding",review_renewal:"Review known renewal date",check_in:"Plan customer check-in",review_expansion:"Review requested expansion",monitor:"Monitor recorded progress"};
function DealSuccess({p}:{p:Proposal}){
 const saved=readSuccessRecord(p.evidence?.customer_success_v1);
 const accepted=typeof p.evidence?.accepted_confirmation==="string"&&!!p.evidence.accepted_confirmation.trim();
 const [form,setForm]=useState<Omit<SuccessRecord,"updated_at">>(saved??{onboarding:"not_started",satisfaction:null,last_check_in:null,next_check_in:null,renewal_date:null,issues:"",goals:"",expansion_interest:""});
 const [editing,setEditing]=useState(false);
 const save=useSaveCustomerSuccess(),prepare=usePrepareSuccessPlan();
 const tasks=successTasks(saved,accepted,new Date().toISOString().slice(0,10));
 const valid=()=>{try{validateSuccessRecord(form,new Date());return true;}catch{return false;}};
 const patch=(change:Partial<typeof form>)=>setForm(f=>({...f,...change}));
 return <Card><CardHeader><CardTitle className="text-base">{p.proposal_title}</CardTitle><CardDescription>Accepted proposal · contract-level customer success record · payment tracked separately</CardDescription></CardHeader>
 <CardContent className="space-y-3">
 <div className="flex flex-wrap gap-2">{tasks.map(t=><Badge key={t} variant="outline">{labels[t]}</Badge>)}</div>
 {saved&&<p className="text-sm text-muted-foreground">Onboarding: {saved.onboarding.replaceAll("_"," ")} · Satisfaction: {saved.satisfaction===null?"Unknown":saved.satisfaction+"/5"} · Renewal: {saved.renewal_date??"Unknown"} · Next check-in: {saved.next_check_in??"Not set"}</p>}
 {!accepted||!p.prospect_id?<p className="text-sm text-muted-foreground">Reconcile this deal and its acceptance evidence in Proposals before recording success activity.</p>:<>
 <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={()=>{setEditing(e=>!e);prepare.reset();}}>{editing?"Close editor":saved?"Edit customer evidence":"Record customer baseline"}</Button>
 {saved&&!editing&&<Button variant="outline" size="sm" disabled={prepare.isPending} onClick={()=>prepare.mutate({proposal_id:p.id,prospect_id:p.prospect_id!})}>{prepare.isPending?"Preparing…":"Prepare internal AI success plan"}</Button>}</div>
 {saved&&!editing&&<p className="text-xs text-muted-foreground">AI planning shares the saved customer success evidence, offering and proposal scope with the configured provider. No messages, bookings or price changes.</p>}
 {editing&&<div className="grid gap-3 rounded-md border p-3">
 <label className="grid gap-1 text-sm">Onboarding<select className="rounded-md border bg-background p-2" value={form.onboarding} onChange={e=>patch({onboarding:e.target.value as SuccessRecord["onboarding"]})}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></label>
 <label className="grid gap-1 text-sm">Observed satisfaction<select className="rounded-md border bg-background p-2" value={form.satisfaction??""} onChange={e=>patch({satisfaction:e.target.value?Number(e.target.value):null})}><option value="">Unknown / not measured</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}/5</option>)}</select></label>
 <div className="grid gap-2 sm:grid-cols-3">{([["last_check_in","Last check-in"],["next_check_in","Next planned check-in"],["renewal_date","Confirmed renewal date"]] as const).map(([k,label])=><label key={k} className="grid gap-1 text-sm">{label}<Input type="date" value={form[k]??""} onChange={e=>patch({[k]:e.target.value||null})}/></label>)}</div>
 {([["goals","Customer goals / agreed outcomes"],["issues","Unresolved issues"],["expansion_interest","Customer-stated expansion interest"]] as const).map(([k,label])=><label key={k} className="grid gap-1 text-sm">{label}<Textarea rows={2} maxLength={2000} value={form[k]} onChange={e=>patch({[k]:e.target.value})}/></label>)}
 <p className="text-xs text-muted-foreground">Only record observed facts. Leave unknown dates blank. Do not include sensitive information or payment credentials.</p>
 {!valid()&&<p className="text-sm text-destructive">Check date order and required fields.</p>}
 <Button disabled={!valid()||save.isPending} onClick={()=>save.mutate({prospect_id:p.prospect_id!,proposal_id:p.id,expected_updated_at:p.updated_at,success_record:form},{onSuccess:()=>setEditing(false)})}>{save.isPending?"Saving…":"Save evidence"}</Button>
 {save.isError&&<p role="alert" className="text-sm text-destructive">Save failed. Refresh to check for concurrent changes.</p>}
 </div>}
 {prepare.isError&&<p role="alert" className="text-sm text-destructive">Plan generation failed. Verify the record and contact restrictions.</p>}
 {prepare.data&&!editing&&<div className="space-y-2 rounded-md border p-3 text-sm"><p>{prepare.data.plan.summary}</p>{([["Recommended actions",prepare.data.plan.actions],["Questions to verify",prepare.data.plan.questions],["Risks and unknowns",prepare.data.plan.risks]] as const).map(([label,rows])=><div key={label}><p className="font-medium">{label}</p><ul className="list-disc pl-5">{rows.map((s,i)=><li key={i}>{s}</li>)}</ul></div>)}<p className="text-xs text-muted-foreground">Advisory only. Review before taking action.</p></div>}
 </>}
 </CardContent></Card>;
}
export default function CustomerSuccess(){
 const query=useProposals({status:"accepted"}),items=query.data??[];
 const tracked=items.filter(p=>readSuccessRecord(p.evidence?.customer_success_v1));
 const completed=tracked.filter(p=>readSuccessRecord(p.evidence?.customer_success_v1)?.onboarding==="completed").length;
 const today=new Date().toISOString().slice(0,10);
 const needsAttention=tracked.filter(p=>successTasks(readSuccessRecord(p.evidence?.customer_success_v1),true,today).some(t=>["resolve_issue","review_satisfaction","review_renewal","check_in"].includes(t))).length;
 return <DashboardLayout title="Customer Success"><div className="space-y-5 p-4 md:p-8">
 <header><h1 className="text-2xl font-bold">Customer Success AI</h1><p className="text-sm text-muted-foreground">Manage onboarding, check-ins, observed satisfaction, confirmed renewal dates and customer-stated expansion interest. Up to 100 recent accepted proposals; counts are deals, not unique customers.</p></header>
 {query.isLoading?<p>Loading accepted proposals…</p>:query.isError?<Card><CardContent className="p-4"><p>Unable to load records.</p><Button variant="outline" onClick={()=>query.refetch()}>Retry</Button></CardContent></Card>:<>
 <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[["Accepted deals",items.length],["Evidence recorded",tracked.length],["Onboarding completed",completed],["Attention needed",needsAttention]].map(([label,n])=><Card key={label}><CardContent className="p-4"><p className="text-2xl font-bold">{n}</p><p className="text-xs text-muted-foreground">{label}</p></CardContent></Card>)}</div>
 {items.length?items.map(p=><DealSuccess key={p.id+":"+p.updated_at} p={p}/>):<Card><CardContent className="space-y-3 p-6"><p>No accepted proposals recorded yet.</p><Button asChild variant="outline"><Link to="/proposals">Open Proposals</Link></Button></CardContent></Card>}
 </>}
 <p className="text-xs text-muted-foreground">Health signals are rules based on entered evidence, not predictive churn scores. No lifetime value or renewal revenue is inferred from accepted deal amounts.</p>
 </div></DashboardLayout>;
}
