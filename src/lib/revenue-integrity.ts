import { normalizeCurrency } from "../../supabase/functions/_shared/negotiation";
export function groupCurrencyAmounts(rows: {amount:unknown;currency:unknown}[]) {
  const totals=new Map<string,number>();
  for(const row of rows){const a=typeof row.amount==="number"?row.amount:typeof row.amount==="string"&&row.amount.trim()?Number(row.amount):NaN;if(!Number.isFinite(a))continue;const c=normalizeCurrency(row.currency);totals.set(c,(totals.get(c)??0)+a);}
  return [...totals.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([currency,amount])=>({currency,amount}));
}
export function formatCurrency(amount:number,currency:string){if(normalizeCurrency(currency)==="UNKNOWN")return amount.toFixed(2)+" (currency unknown)";try{return new Intl.NumberFormat(undefined,{style:"currency",currency:normalizeCurrency(currency)}).format(amount);}catch{return amount.toFixed(2)+" "+currency;}}
