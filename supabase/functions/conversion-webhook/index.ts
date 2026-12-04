import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { validConversionEvent } from "../_shared/outreach-safety.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-signature",
};

// Constant-time hex compare
function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacSha256Hex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// POST body: { email, amount, currency, slug, event_id, notes? }
// Required header: X-Signature: sha256=<hex hmac of raw body using CONVERSION_WEBHOOK_SECRET>
export async function handleConversionWebhook(req:Request):Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if(req.method!=="POST")return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers:{...corsHeaders,"Content-Type":"application/json"}});

  try {
    const secret = Deno.env.get("CONVERSION_WEBHOOK_SECRET");
    if (!secret) {
      return new Response(JSON.stringify({ error: "Webhook secret not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const raw = await req.text();
    const sigHeader = req.headers.get("x-signature") || req.headers.get("X-Signature") || "";
    const provided = sigHeader.startsWith("sha256=") ? sigHeader.slice(7) : sigHeader;
    if (!provided) {
      return new Response(JSON.stringify({ error: "Missing X-Signature" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const expected = await hmacSha256Hex(secret, raw);
    if (!timingSafeEqualHex(provided.toLowerCase(), expected)) {
      return new Response(JSON.stringify({ error: "Invalid signature" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let body: any;
    try { body = JSON.parse(raw); } catch {
      return new Response(JSON.stringify({ error: "Invalid JSON" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let event:ReturnType<typeof validConversionEvent>;
    try{event=validConversionEvent(body);}catch(e){return new Response(JSON.stringify({error:(e as Error).message}),{status:400,headers:{...corsHeaders,"Content-Type":"application/json"}});}
    const {email,amount,currency,slug,eventId}=event;
    const notes=typeof body.notes==="string"?body.notes.slice(0,1000):null;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const respond=(payload:unknown,status=200)=>new Response(JSON.stringify(payload),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});
    const {data:app,error:appErr}=await supabase.from("apps").select("id,user_id").eq("landing_slug",slug).maybeSingle();
    if(appErr||!app)return respond({error:"Offering not found or ambiguous"},404);
    const {data:lead,error:leadErr}=await supabase.from("leads").select("id,user_id,app_id,source_content_id").eq("email",email).eq("app_id",app.id).eq("user_id",app.user_id).maybeSingle();
    if(leadErr||!lead)return respond({error:"Lead not found or ambiguous for offering"},404);
    const {data:conv,error}=await supabase.from("conversions").insert({
      user_id:lead.user_id,lead_id:lead.id,app_id:lead.app_id,source_content_id:lead.source_content_id,
      amount,currency,source:"webhook",notes,external_event_id:eventId
    }).select("id").single();
    let conversionId=conv?.id;
    let deduplicated=false;
    if(error){
      if(error.code!=="23505")throw error;
      const {data:existing,error:lookupErr}=await supabase.from("conversions").select("id,lead_id,amount,currency").eq("app_id",app.id).eq("user_id",app.user_id).eq("external_event_id",eventId).maybeSingle();
      if(lookupErr||!existing||existing.lead_id!==lead.id||Number(existing.amount)!==amount||existing.currency!==currency)return respond({error:"Conflicting event identity"},409);
      conversionId=existing.id;deduplicated=true;
    }
    const {error:updateErr}=await supabase.from("leads").update({status:"converted",lead_score:100}).eq("id",lead.id).eq("user_id",lead.user_id).eq("app_id",app.id);
    if(updateErr)return respond({error:"Conversion recorded; lead update failed. Retry same event ID."},503);
    return respond({ok:true,conversion_id:conversionId,deduplicated});
  } catch (err) {
    console.error("conversion-webhook error:", err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}

if(import.meta.main)Deno.serve(handleConversionWebhook);
