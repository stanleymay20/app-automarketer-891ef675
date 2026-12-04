import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { usePrepareNegotiation,useRecordPaymentAttestation } from "@/hooks/useCommercialSales";
import type { Proposal } from "@/hooks/useProposals";
import { assessCounteroffer,readPaymentAttestation } from "../../../supabase/functions/_shared/negotiation";
import { formatCurrency } from "@/lib/revenue-integrity";
export function CommercialAssistant({proposal:p}:{proposal:Proposal}){
 const negotiate=usePrepareNegotiation(), record=useRecordPaymentAttestation();
 const [floor,setFloor]=useState(""),[offer,setOffer]=useState(""),[request,setRequest]=useState(""),[amount,setAmount]=useState(""),[receipt,setReceipt]=useState(""),[ack,setAck]=useState(false);
 const payment=readPaymentAttestation(p.evidence?.manual_payment_attestation)??record.data?.payment;
 const listPrice=Number(p.proposal_value);
 let assessment:ReturnType<typeof assessCounteroffer>|null=null;
 try{assessment=assessCounteroffer(listPrice,Number(floor),Number(offer));}catch{/* Incomplete or invalid input */}
 if(!p.prospect_id)return null;
 if(p.status==="accepted")return <div className="space-y-2 rounded-md border p-3 text-sm">
  <p className="font-medium">Deal closing — payment evidence</p>
  <p>Accepted value: {formatCurrency(listPrice,p.currency)}. Acceptance does not establish payment.</p>
  {payment?<><p>Manually attested amount: {formatCurrency(payment.amount,payment.currency)}</p><p>Receipt reference: {payment.reference}</p><p className="text-muted-foreground">Not independently verified; not posted to accounting. {payment.amount<listPrice?"Partial payment attested; reconcile remaining balance externally.":"Full amount attested; reconcile externally."}</p></>:!p.evidence?.accepted_confirmation?<p className="text-muted-foreground">External acceptance evidence is missing; reconcile this legacy record before entering payment information.</p>:<>
   <p className="text-xs text-muted-foreground">Record a single receipt reference after checking your payment provider. No payment is collected or verified by this action. Do not enter card or bank account numbers.</p>
   <Label>Amount received ({p.currency})</Label><Input type="number" min="0.01" value={amount} onChange={e=>{setAmount(e.target.value);setAck(false);}}/>
   <Label>External receipt or transaction reference</Label><Input maxLength={200} value={receipt} onChange={e=>{setReceipt(e.target.value);setAck(false);}}/>
   <label className="flex items-start gap-2"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>I checked the actual payment record.</label>
   <Button size="sm" disabled={!ack||!receipt.trim()||Number(amount)<=0||Number(amount)>listPrice||!Number.isFinite(Number(amount))||record.isPending} onClick={()=>record.mutate({proposal_id:p.id,prospect_id:p.prospect_id!,payment_amount:Number(amount),receipt_reference:receipt})}>Record payment attestation</Button>
   {record.isError&&<p role="alert" className="text-destructive">Could not record receipt. Refresh and verify current proposal state.</p>}
  </>}
 </div>;
 if(!["sent","viewed"].includes(p.status)||!(listPrice>0))return null;
 return <div className="space-y-2 rounded-md border p-3 text-sm">
  <p className="font-medium">AI negotiation preparation</p><p className="text-xs text-muted-foreground">Enter your authorized minimum privately. The AI receives the customer request and proposal context, but not the price floor. No price is changed and no reply is sent.</p>
  <Label>Minimum authorized price ({p.currency})</Label><Input type="number" value={floor} onChange={e=>{setFloor(e.target.value);negotiate.reset();}}/>
  <Label>Customer counteroffer ({p.currency})</Label><Input type="number" value={offer} onChange={e=>{setOffer(e.target.value);negotiate.reset();}}/>
  <Label>Customer request / objection</Label><Textarea rows={2} maxLength={2500} value={request} onChange={e=>{setRequest(e.target.value);negotiate.reset();}}/>
  {assessment&&<p>{assessment.reason}</p>}
  <Button size="sm" variant="outline" disabled={!assessment||!request.trim()||negotiate.isPending} onClick={()=>negotiate.mutate({proposal_id:p.id,prospect_id:p.prospect_id!,minimum_price:Number(floor),counteroffer:Number(offer),customer_request:request})}>Prepare negotiation brief</Button>
  {negotiate.isError&&<p role="alert" className="text-destructive">Preparation failed. Check the customer and proposal status.</p>}
  {negotiate.data&&<div className="space-y-2"><p>{negotiate.data.brief.summary}</p><p className="font-medium">Options to consider</p><ul className="list-disc pl-5">{negotiate.data.brief.options.map((s,i)=><li key={i}>{s}</li>)}</ul><p className="font-medium">Questions</p><ul className="list-disc pl-5">{negotiate.data.brief.questions.map((s,i)=><li key={i}>{s}</li>)}</ul><Label>Draft — requires human review</Label><Textarea key={negotiate.data.brief.draft} defaultValue={negotiate.data.brief.draft} rows={4}/></div>}
 </div>;
}
