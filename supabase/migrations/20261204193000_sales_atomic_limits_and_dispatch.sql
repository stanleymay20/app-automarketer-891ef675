-- Apply only after 20261204190000; no live sends enabled by this migration.
CREATE TABLE IF NOT EXISTS public.sales_rate_buckets (
 user_id uuid NOT NULL,
 action_name text NOT NULL,
 bucket_start timestamptz NOT NULL,
 call_count integer NOT NULL CHECK(call_count > 0),
 PRIMARY KEY(user_id,action_name,bucket_start)
);
ALTER TABLE public.sales_rate_buckets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sales_rate_buckets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sales_rate_buckets TO service_role;
CREATE OR REPLACE FUNCTION public.consume_sales_rate_limit(p_user uuid,p_action text,p_max integer,p_window integer)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE bucket timestamptz; consumed integer;
BEGIN
 IF p_user IS NULL OR p_action IS NULL OR length(p_action)>100 OR p_max IS NULL OR p_max NOT BETWEEN 1 AND 100 OR p_window IS NULL OR p_window NOT BETWEEN 10 AND 3600 THEN
   RAISE EXCEPTION 'Invalid rate-limit configuration';
 END IF;
 bucket := pg_catalog.to_timestamp(pg_catalog.floor(extract(epoch from pg_catalog.clock_timestamp())/p_window)*p_window);
 INSERT INTO public.sales_rate_buckets AS b(user_id,action_name,bucket_start,call_count)
 VALUES(p_user,p_action,bucket,1)
 ON CONFLICT(user_id,action_name,bucket_start)
 DO UPDATE SET call_count=b.call_count+1 WHERE b.call_count<p_max
 RETURNING call_count INTO consumed;
 RETURN consumed IS NOT NULL;
END $$;
REVOKE ALL ON FUNCTION public.consume_sales_rate_limit(uuid,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consume_sales_rate_limit(uuid,text,integer,integer) TO service_role;

ALTER TABLE public.prospect_messages ADD COLUMN IF NOT EXISTS dispatch_fingerprint text;
CREATE UNIQUE INDEX IF NOT EXISTS prospect_messages_dispatch_uq ON public.prospect_messages(user_id,dispatch_fingerprint) WHERE dispatch_fingerprint IS NOT NULL;
-- Prevent direct client forgery or replacement of dispatch evidence.
CREATE OR REPLACE FUNCTION public.guard_sales_dispatch_evidence()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF current_user NOT IN ('service_role','postgres','supabase_admin') AND NEW.dispatch_fingerprint IS NOT NULL THEN RAISE EXCEPTION 'Service dispatch only'; END IF;
 ELSE
   IF OLD.dispatch_fingerprint IS NOT NULL AND (NEW.dispatch_fingerprint IS DISTINCT FROM OLD.dispatch_fingerprint OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.prospect_id IS DISTINCT FROM OLD.prospect_id OR NEW.subject IS DISTINCT FROM OLD.subject OR NEW.body IS DISTINCT FROM OLD.body OR NEW.to_address IS DISTINCT FROM OLD.to_address) THEN RAISE EXCEPTION 'Dispatch identity is immutable'; END IF;
   IF current_user NOT IN ('service_role','postgres','supabase_admin') AND (NEW.dispatch_fingerprint IS DISTINCT FROM OLD.dispatch_fingerprint OR (OLD.dispatch_fingerprint IS NOT NULL AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.provider_message_id IS DISTINCT FROM OLD.provider_message_id OR NEW.sent_at IS DISTINCT FROM OLD.sent_at))) THEN RAISE EXCEPTION 'Service dispatch only'; END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sales_dispatch_evidence_guard ON public.prospect_messages;
CREATE TRIGGER sales_dispatch_evidence_guard BEFORE INSERT OR UPDATE ON public.prospect_messages FOR EACH ROW EXECUTE FUNCTION public.guard_sales_dispatch_evidence();
-- Prevent clients deleting dispatch records to bypass deduplication.
CREATE OR REPLACE FUNCTION public.guard_sales_dispatch_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF OLD.dispatch_fingerprint IS NOT NULL AND current_user NOT IN ('service_role','postgres','supabase_admin') THEN RAISE EXCEPTION 'Dispatch evidence cannot be deleted by client'; END IF;
 RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS sales_dispatch_delete_guard ON public.prospect_messages;
CREATE TRIGGER sales_dispatch_delete_guard BEFORE DELETE ON public.prospect_messages FOR EACH ROW EXECUTE FUNCTION public.guard_sales_dispatch_delete();
