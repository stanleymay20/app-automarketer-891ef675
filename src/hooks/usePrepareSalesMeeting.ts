import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { MeetingBrief } from "../../supabase/functions/_shared/sales-execution";
export function usePrepareSalesMeeting() {
  return useMutation({
    mutationFn: async (input: {meeting_id:string;prospect_id:string}) => {
      const {data,error} = await supabase.functions.invoke<{ok:boolean;meeting_id:string;brief:MeetingBrief;error?:string}>("prospect-action",{body:{...input,action:"prepare_meeting"}});
      if (error) throw error;
      if (!data?.ok || !data.brief || data.meeting_id !== input.meeting_id) throw new Error(data?.error || "Preparation failed");
      return data;
    },
  });
}
