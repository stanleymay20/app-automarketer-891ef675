export async function dispatchFingerprint(userId:string,prospectId:string,recipient:string,subject:string,body:string,stepId?:string|null):Promise<string>{
 const payload=JSON.stringify(["sales-dispatch-v1",userId,prospectId,recipient.trim().toLowerCase(),subject.trim(),body.trim(),stepId??null]);
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(payload));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
export function replayDisposition(status:unknown,providerId:unknown):"already_sent"|"reconcile"{
 return status==="sent"&&typeof providerId==="string"&&providerId.trim()?"already_sent":"reconcile";
}
