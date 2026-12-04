// No network permission. All HTTP I/O uses synthetic responses; no customer or provider data.
const ENV={SUPABASE_URL:"https://sales-fixture.invalid",SUPABASE_ANON_KEY:"fixture-anon",SUPABASE_SERVICE_ROLE_KEY:"fixture-service",LOVABLE_API_KEY:"fixture-gateway",RESEND_API_KEY:"fixture-provider",CONVERSION_WEBHOOK_SECRET:"fixture-hmac"};
for(const [k,v] of Object.entries(ENV))Deno.env.set(k,v);
const {handleSendOutreach}=await import("../functions/send-outreach/index.ts");
const {handleConversionWebhook}=await import("../functions/conversion-webhook/index.ts");
const originalFetch=globalThis.fetch;
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{"Content-Type":"application/json"}});
function assert(condition:unknown,message:string):asserts condition{if(!condition)throw new Error(message);}
const owner="00000000-0000-0000-0000-000000000001";
const prospect={id:"p1",user_id:owner,name:"Fixture",contact_email:"test@example.invalid",stage:"qualified",pipeline_stage:"qualified",status:"new",autopilot_state:null,review_status:null,contacted_at:null};
type Call={url:URL;method:string;headers:Headers;body:string};
async function fake<T>(handler:(c:Call)=>Response|Promise<Response>,run:()=>Promise<T>){
 globalThis.fetch=async (input,init)=>{
   const request=new Request(input,init);
   return await handler({url:new URL(request.url),method:request.method,headers:request.headers,body:await request.text()});
 };
 try{return await run();}finally{globalThis.fetch=originalFetch;Deno.env.delete("SCROLL_SALES_LIVE_SENDS");}
}
function sendReq(patch:Record<string,unknown>={},auth=true){
 return new Request("https://edge.invalid/send",{method:"POST",headers:{"Content-Type":"application/json",...(auth?{Authorization:"Bearer fixture-user"}:{})},body:JSON.stringify({prospect_id:"p1",subject:"Fixture subject",body:"Fixture message",approved:true,...patch})});
}
function base(c:Call,options:{restricted?:boolean;consent?:boolean;duplicate?:boolean;providerFail?:boolean;providerCount:{n:number}}):Response{
 const p=c.url.pathname;
 if(p==="/auth/v1/user")return json({id:owner,email:"operator@example.invalid",aud:"authenticated",role:"authenticated",app_metadata:{},user_metadata:{},created_at:"2026-01-01T00:00:00Z"});
 if(p==="/rest/v1/prospects"&&c.method==="GET"){
   assert(c.url.searchParams.get("user_id")==="eq."+owner,"Owner filter missing");
   const row={...prospect,...(options.restricted?{autopilot_state:"opted_out"}:{})};
   return json(c.headers.get("accept")?.includes("object+json")?row:[row]);
 }
 if(p==="/rest/v1/email_subscribers")return json(options.consent===false?[]:[{status:"active",consent_at:"2026-01-01",unsubscribed_at:null}]);
 if(p==="/rest/v1/rpc/consume_sales_rate_limit")return json(true);
 if(p==="/rest/v1/prospect_messages"&&c.method==="POST"){
   const payload=JSON.parse(c.body);
   if(options.duplicate)return json({code:"23505",message:"duplicate"},409);
   return json({id:"message-1",...payload},201);
 }
 if(p==="/rest/v1/prospect_messages"&&c.method==="GET")return json([{id:"message-1",status:options.providerFail?"failed":"sent",provider_message_id:options.providerFail?null:"provider-1",sent_at:"2026-12-04T10:00:00Z"}]);
 if(c.url.hostname==="connector-gateway.lovable.dev"){options.providerCount.n++;return options.providerFail?json({message:"mock rejection"},503):json({id:"provider-1"});}
 if(c.method==="PATCH"||p==="/rest/v1/prospect_actions")return new Response(null,{status:204});
 throw new Error("Unexpected synthetic request: "+c.method+" "+p);
}
Deno.test("outreach HTTP method, absent session and disabled live gate",async()=>{
 const providerCount={n:0};
 await fake(c=>base(c,{providerCount}),async()=>{
   assert((await handleSendOutreach(new Request("https://edge.invalid/send"))).status===405,"GET allowed");
   assert((await handleSendOutreach(sendReq({},false))).status===400,"Missing session accepted");
   const res=await handleSendOutreach(sendReq());
   assert(res.status===400&&(await res.json()).error.includes("disabled"),"Disabled gate failed");
   assert(providerCount.n===0,"Provider called");
 });
});
Deno.test("outreach draft is recorded without provider, consent and opt-out block actual dispatch",async()=>{
 const providerCount={n:0};
 await fake(c=>base(c,{providerCount}),async()=>{
   const r=await handleSendOutreach(sendReq({approved:false}));
   assert(r.status===200&&(await r.json()).status==="pending_approval","Draft failed");
 });
 Deno.env.set("SCROLL_SALES_LIVE_SENDS","true");
 await fake(c=>base(c,{providerCount,consent:false}),async()=>{
   assert((await handleSendOutreach(sendReq())).status===400,"Missing consent allowed");
 });
 Deno.env.set("SCROLL_SALES_LIVE_SENDS","true");
 await fake(c=>base(c,{providerCount,restricted:true}),async()=>{
   assert((await handleSendOutreach(sendReq())).status===400,"Opt-out allowed");
 });
 assert(providerCount.n===0,"Provider called");
});
Deno.test("outreach returns provider receipt and does not redispatch identical completed or ambiguous claims",async()=>{
 const providerCount={n:0};
 Deno.env.set("SCROLL_SALES_LIVE_SENDS","true");
 await fake(c=>base(c,{providerCount}),async()=>{
   const r=await handleSendOutreach(sendReq());const b=await r.json();
   assert(r.status===200&&b.provider_message_id==="provider-1","Receipt missing: "+JSON.stringify(b));
 });
 Deno.env.set("SCROLL_SALES_LIVE_SENDS","true");
 await fake(c=>base(c,{providerCount,duplicate:true}),async()=>{
   const r=await handleSendOutreach(sendReq());const b=await r.json();
   assert(r.status===200&&b.deduplicated===true,"Completed replay failed: "+JSON.stringify(b));
 });
 Deno.env.set("SCROLL_SALES_LIVE_SENDS","true");
 await fake(c=>base(c,{providerCount,duplicate:true,providerFail:true}),async()=>{
   assert((await handleSendOutreach(sendReq())).status===409,"Ambiguous replay allowed");
 });
 assert(providerCount.n===1,"Duplicate provider call");
});
async function signed(payload:unknown,valid=true){
 const body=JSON.stringify(payload);
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(ENV.CONVERSION_WEBHOOK_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const mac=Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(body))),x=>x.toString(16).padStart(2,"0")).join("");
 return new Request("https://edge.invalid/conversion",{method:"POST",headers:{"Content-Type":"application/json","x-signature":valid?mac:"invalid"},body});
}
const event={slug:"fixture",email:"test@example.invalid",amount:25,currency:"EUR",event_id:"order-fixture"};
Deno.test("conversion rejects invalid signatures and incomplete events before database access",async()=>{
 await fake(()=>{throw new Error("Unexpected DB call");},async()=>{
   assert((await handleConversionWebhook(await signed(event,false))).status===401,"Signature accepted");
   assert((await handleConversionWebhook(await signed({...event,event_id:""}))).status===400,"Missing ID accepted");
 });
});
Deno.test("conversion handler attributes, deduplicates and rejects conflicting event payload",async()=>{
 let recorded:Record<string,unknown>|null=null;let inserts=0;let leadUpdates=0;
 await fake(c=>{
   const p=c.url.pathname;
   if(p==="/rest/v1/apps")return json([{id:"a1",user_id:owner}]);
   if(p==="/rest/v1/leads"&&c.method==="GET"){
     assert(c.url.searchParams.get("app_id")==="eq.a1"&&c.url.searchParams.get("user_id")==="eq."+owner,"Lead attribution scope missing");
     return json([{id:"l1",app_id:"a1",user_id:owner,source_content_id:null}]);
   }
   if(p==="/rest/v1/conversions"&&c.method==="POST"){
     if(recorded)return json({code:"23505",message:"duplicate"},409);
     recorded=JSON.parse(c.body);inserts++;return json({id:"c1"},201);
   }
   if(p==="/rest/v1/conversions"&&c.method==="GET")return json([{id:"c1",...recorded}]);
   if(p==="/rest/v1/leads"&&c.method==="PATCH"){leadUpdates++;return new Response(null,{status:204});}
   throw new Error("Unexpected mock route: "+p);
 },async()=>{
   const first=await handleConversionWebhook(await signed(event));assert(first.status===200,"First event failed: "+await first.text());
   const second=await handleConversionWebhook(await signed(event));const b=await second.json();assert(second.status===200&&b.deduplicated,"Replay failed: "+JSON.stringify(b));
   assert((await handleConversionWebhook(await signed({...event,amount:50}))).status===409,"Conflicting replay accepted");
 });
 assert(inserts===1&&leadUpdates===2,"Unexpected ledger side effects");
});
