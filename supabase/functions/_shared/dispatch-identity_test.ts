import {dispatchFingerprint,replayDisposition} from "./dispatch-identity.ts";
Deno.test("dispatch fingerprints are stable and scoped",async()=>{
 const a=await dispatchFingerprint("u","p","A@EXAMPLE.COM"," Hello "," Body ");
 const b=await dispatchFingerprint("u","p","a@example.com","Hello","Body");
 if(a!==b||a.length!==64)throw new Error("Identity mismatch");
 if(a===await dispatchFingerprint("other","p","a@example.com","Hello","Body"))throw new Error("Tenant collision");
 if(a===await dispatchFingerprint("u","p","a@example.com","Hello","Other"))throw new Error("Content collision");
});
Deno.test("ambiguous dispatch is never automatically retried",()=>{
 for(const s of ["queued","failed","pending_approval","sent"])if(replayDisposition(s,null)!=="reconcile")throw new Error("Unsafe replay");
 if(replayDisposition("sent","provider-1")!=="already_sent")throw new Error("Missing completed receipt");
});
