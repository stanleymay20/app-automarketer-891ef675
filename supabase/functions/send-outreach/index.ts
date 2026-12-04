// Sends an outbound outreach email to a prospect via Resend (connector gateway).
// Stores a row in prospect_messages and writes a `message_sent` activity log.
// Auth required; ownership of the prospect is verified. Tokens stay server-side.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.7";
import { outreachBlock,normalizeRecipient,escapeLike,canDispatch } from "../_shared/outreach-safety.ts";
import { dispatchFingerprint,replayDisposition } from "../_shared/dispatch-identity.ts";
import { checkSalesRateLimit } from "../_shared/guard.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const APP_FROM_EMAIL = Deno.env.get("APP_FROM_EMAIL") || "ScrollMarketer <onboarding@resend.dev>";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/resend";

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function asHtml(body: string) {
  return body.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br/>")}</p>`).join("\n");
}

export async function handleSendOutreach(req:Request):Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if(req.method!=="POST")return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers:{...corsHeaders,"Content-Type":"application/json"}});

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization");
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) throw new Error("Unauthorized");
    const userId = userData.user.id;
    const userEmail = userData.user.email || null;

    const body = await req.json().catch(() => ({} as any));
    const prospect_id: string | undefined = body?.prospect_id;
    const subject: string = String(body?.subject || "").trim();
    const text: string = String(body?.body || "").trim();
    const to_override: string | undefined = body?.to_address;
    const sequence_id: string | undefined = body?.sequence_id;
    const sequence_step_id: string | undefined = body?.sequence_step_id;
    // HARD APPROVAL GATE: every send must be explicitly approved per message.
    const approved: boolean = body?.approved === true;

    if (!prospect_id) throw new Error("prospect_id is required");
    if (!subject) throw new Error("subject is required");
    if (text.length < 5) throw new Error("body is too short");

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { data: prospect, error: pErr } = await admin
      .from("prospects").select("id,user_id,name,contact_email,stage,pipeline_stage,status,autopilot_state,review_status,contacted_at")
      .eq("id", prospect_id).eq("user_id",userId).single();
    if (pErr || !prospect) throw new Error("Prospect not found");
    if (prospect.user_id !== userId) throw new Error("Not allowed");

    const toAddress=normalizeRecipient(prospect.contact_email);
    if(!toAddress|| (to_override && normalizeRecipient(to_override)!==toAddress))throw new Error("Recipient must match the verified prospect email");
    if(subject.length>200||text.length>10000||/[\r\n]/.test(subject))throw new Error("Invalid message length or subject");
    if(outreachBlock(prospect))throw new Error("Prospect is restricted");
    if(approved){
      if(Deno.env.get("SCROLL_SALES_LIVE_SENDS")!=="true")throw new Error("Sales email dispatch is disabled pending release approval");
      const {data:subscribers,error:consentErr}=await admin.from("email_subscribers").select("status,consent_at,unsubscribed_at")
        .eq("user_id",userId).ilike("email",escapeLike(toAddress));
      if(consentErr)throw new Error("Consent verification unavailable");
      const blocked=(subscribers??[]).some(s=>s.unsubscribed_at||["unsubscribed","bounced","complained","suppressed"].includes(s.status));
      const consent=(subscribers??[]).some(s=>s.status==="active"&&s.consent_at&&!s.unsubscribed_at);
      const {data:related,error:relatedErr}=await admin.from("prospects").select("stage,pipeline_stage,status,autopilot_state,review_status")
        .eq("user_id",userId).ilike("contact_email",escapeLike(toAddress));
      if(relatedErr||!canDispatch(approved,true,consent,blocked||(related??[]).some(p=>!!outreachBlock(p))))throw new Error("Documented consent or suppression check failed");
      if(sequence_id||sequence_step_id){
        if(!sequence_step_id||sequence_id!==sequence_step_id)throw new Error("Invalid sequence reference");
        const {data:step,error:stepErr}=await admin.from("prospect_sequences").select("id,status,user_approved,subject,body")
          .eq("id",sequence_step_id).eq("user_id",userId).eq("prospect_id",prospect_id).maybeSingle();
        if(stepErr||!step||step.status!=="sending"||step.user_approved!==true||step.subject?.trim()!==subject||step.body?.trim()!==text)throw new Error("Sequence step is not approved for this exact message");
      }
    }

    const fingerprint=approved?await dispatchFingerprint(userId,prospect_id,toAddress,subject,text,sequence_step_id):null;
    if(approved){const limited=await checkSalesRateLimit(userId,"send-outreach",10,60);if(limited)return limited;}
    // Unique dispatch identity is claimed before any provider request.
    const initialStatus = approved ? "queued" : "pending_approval";
    const { data: queued, error: qErr } = await admin.from("prospect_messages").insert({
      user_id: userId,
      prospect_id,
      channel: "email",
      subject,
      body: text,
      from_address: APP_FROM_EMAIL,
      to_address: toAddress,
      provider: "resend",
      status: initialStatus,
      dispatch_fingerprint:fingerprint,
      sequence_id: sequence_id || null,
      sequence_step_id: sequence_step_id || null,
    }).select().single();
    if(qErr){
      if(qErr.code==="23505"&&fingerprint){
        const {data:existing,error:lookupErr}=await admin.from("prospect_messages").select("id,status,provider_message_id,sent_at").eq("user_id",userId).eq("dispatch_fingerprint",fingerprint).maybeSingle();
        if(lookupErr||!existing)throw new Error("Dispatch identity lookup failed");
        if(replayDisposition(existing.status,existing.provider_message_id)==="already_sent")return new Response(JSON.stringify({success:true,status:"sent",message_id:existing.id,provider_message_id:existing.provider_message_id,sent_at:existing.sent_at,deduplicated:true}),{headers:{...corsHeaders,"Content-Type":"application/json"}});
        return new Response(JSON.stringify({error:"Existing dispatch requires reconciliation; no retry performed",message_id:existing.id}),{status:409,headers:{...corsHeaders,"Content-Type":"application/json"}});
      }
      throw qErr;
    }

    if (!approved) {
      // Hard gate — return without contacting Resend.
      return new Response(
        JSON.stringify({
          success: true,
          status: "pending_approval",
          message_id: queued.id,
          note: "Email was NOT sent. Per-message approval is required (approved: true).",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (!LOVABLE_API_KEY || !RESEND_API_KEY) {
      await admin.from("prospect_messages").update({
        status: "failed",
        error_message: "Email provider (Resend) is not configured. Connect Resend or set RESEND_API_KEY.",
      }).eq("id", queued.id);
      return new Response(
        JSON.stringify({
          error: "Email provider not configured. Ask the workspace owner to connect Resend.",
          message_id: queued.id,
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    let providerId: string | null = null;
    let providerErr: string | null = null;
    try {
      const res = await fetch(`${GATEWAY_URL}/emails`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "X-Connection-Api-Key": RESEND_API_KEY,
        },
        body: JSON.stringify({
          from: APP_FROM_EMAIL,
          to: [toAddress],
          subject,
          html: asHtml(text),
          text,
          reply_to: userEmail || undefined,
          tags: [
            { name: "source", value: "scrollmarketer" },
            { name: "prospect_id", value: prospect_id },
          ],
        }),
      });
      const data = await res.json().catch(() => ({} as any));
      if (!res.ok) {
        providerErr = (data?.message || data?.error || `Resend HTTP ${res.status}`).toString().slice(0, 500);
      } else {
        providerId = data?.id || data?.data?.id || null;
        if(!providerId)providerErr="Provider response missing delivery reference; reconcile before retrying";
      }
    } catch (e) {
      providerErr = (e as Error).message;
    }

    const now = new Date().toISOString();
    if (providerErr) {
      await admin.from("prospect_messages").update({
        status: "failed", error_message: providerErr,
      }).eq("id", queued.id);
      return new Response(
        JSON.stringify({ error: providerErr, message_id: queued.id }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const {error:receiptErr}=await admin.from("prospect_messages").update({
      status: "sent", provider_message_id: providerId, sent_at: now,
    }).eq("id", queued.id).eq("user_id",userId);
    if(receiptErr)return new Response(JSON.stringify({error:"Provider accepted message but receipt storage failed; reconcile without retrying",message_id:queued.id}),{status:503,headers:{...corsHeaders,"Content-Type":"application/json"}});

    // Advance prospect to 'contacted' (don't downgrade later stages) + stamp timestamps.
    let prospectUpdate=admin.from("prospects").update({
      stage: prospect.stage && !["new","saved","qualified"].includes(prospect.stage)
        ? prospect.stage : "contacted",
      contacted_at: prospect.contacted_at || now,
      last_contacted_at: now,
      sent_at: now,
      updated_at: now,
    }).eq("id", prospect_id).eq("user_id",userId).eq("stage",prospect.stage);
    prospectUpdate=prospect.autopilot_state==null?prospectUpdate.is("autopilot_state",null):prospectUpdate.eq("autopilot_state",prospect.autopilot_state);
    await prospectUpdate;

    // Activity feed
    await admin.from("prospect_actions").insert({
      user_id: userId, prospect_id, action_type: "message_sent",
      channel: "email", subject, body: text,
      metadata: { message_id: queued.id, provider_message_id: providerId, sequence_id, sequence_step_id },
    });

    return new Response(
      JSON.stringify({
        success: true,
        message_id: queued.id,
        provider_message_id: providerId,
        status: "sent",
        sent_at: now,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ error: (e as Error).message || "Unknown error" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
}

if(import.meta.main)Deno.serve(handleSendOutreach);
