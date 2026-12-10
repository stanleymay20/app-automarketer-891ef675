import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useUserSettings } from "@/hooks/useUserSettings";
import { openExternalUrl, safeExternalUrl } from "@/lib/safeUrl";

export function usePublishNow() {
  const queryClient = useQueryClient();
  const { data: settings } = useUserSettings();

  return useMutation({
    mutationFn: async (contentId: string) => {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error("Not authenticated");

      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/publish-now`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ content_id: contentId }),
        }
      );

      const result = await response.json();
      if (!response.ok) {
        // Attach action metadata for reconnect handling
        const error = new Error(result.error || "Publish failed") as Error & { action?: string };
        if (result.action) {
          error.action = result.action;
        }
        throw error;
      }
      return result;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["content"] });
      if (settings?.notification_post_published !== false) {
        // Platform responses are untrusted: only a safe http(s) post URL becomes an action.
        const url = safeExternalUrl(data.post_url || data.tweet_url);
        toast.success("Published successfully!", {
          description: url ? "View your live post" : undefined,
          action: url
            ? { label: "View", onClick: () => openExternalUrl(url) }
            : undefined,
        });
      }
    },
    onError: (error: Error & { action?: string }) => {
      queryClient.invalidateQueries({ queryKey: ["content"] });
      
      if (error.action === "reconnect") {
        toast.error("Account needs reconnection", {
          description: error.message,
          action: {
            label: "Go to Settings",
            onClick: () => window.location.assign("/settings"),
          },
        });
      } else {
        toast.error(`Publish failed: ${error.message}`);
      }
    },
  });
}
