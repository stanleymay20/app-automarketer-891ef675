import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ReplyAnalysis } from "../../supabase/functions/_shared/reply-intelligence";
export function useAnalyzeSalesReply() {
  return useMutation({
    mutationFn: async (input: { prospect_id: string; reply_id: string }) => {
      const { data, error } = await supabase.functions.invoke<{ ok: boolean; analysis: ReplyAnalysis; reply_id: string; error?: string }>("prospect-action", { body: { ...input, action: "analyze_reply" } });
      if (error) throw error;
      if (!data?.ok || !data.analysis || data.reply_id !== input.reply_id) throw new Error(data?.error || "Reply analysis failed");
      return data;
    },
  });
}
