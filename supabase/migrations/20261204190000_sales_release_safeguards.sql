-- Staging verification required before applying to production.
ALTER TABLE public.conversions ADD COLUMN IF NOT EXISTS external_event_id text;
CREATE UNIQUE INDEX IF NOT EXISTS conversions_app_event_uq ON public.conversions(app_id,external_event_id) WHERE external_event_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.enforce_sales_proposal_transition()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.status IS DISTINCT FROM 'draft' THEN RAISE EXCEPTION 'New proposals must be drafts'; END IF;
   IF NEW.evidence ?| ARRAY['accepted_confirmation','sent_confirmation','manual_payment_attestation','customer_success_v1'] THEN RAISE EXCEPTION 'New drafts cannot contain commercial acceptance, payment or customer success evidence'; END IF;
 ELSE
   IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.prospect_id IS DISTINCT FROM OLD.prospect_id OR NEW.app_id IS DISTINCT FROM OLD.app_id OR NEW.meeting_id IS DISTINCT FROM OLD.meeting_id THEN
     RAISE EXCEPTION 'Proposal ownership and context are immutable';
   END IF;
   IF OLD.status <> 'draft' AND (NEW.proposal_value IS DISTINCT FROM OLD.proposal_value OR NEW.currency IS DISTINCT FROM OLD.currency OR NEW.proposal_title IS DISTINCT FROM OLD.proposal_title OR NEW.proposal_text IS DISTINCT FROM OLD.proposal_text OR NEW.scope IS DISTINCT FROM OLD.scope OR NEW.deliverables IS DISTINCT FROM OLD.deliverables OR NEW.timeline IS DISTINCT FROM OLD.timeline OR NEW.pricing_model IS DISTINCT FROM OLD.pricing_model OR NEW.pricing_options IS DISTINCT FROM OLD.pricing_options OR NEW.roi_estimate IS DISTINCT FROM OLD.roi_estimate OR NEW.next_steps IS DISTINCT FROM OLD.next_steps OR NEW.expires_at IS DISTINCT FROM OLD.expires_at) THEN
     RAISE EXCEPTION 'Commercial terms are immutable after draft';
   END IF;
   IF NEW.status IS DISTINCT FROM OLD.status THEN
     IF NOT ((OLD.status='draft' AND NEW.status IN ('sent','expired')) OR (OLD.status='sent' AND NEW.status IN ('viewed','accepted','rejected','expired')) OR (OLD.status='viewed' AND NEW.status IN ('accepted','rejected','expired'))) THEN
       RAISE EXCEPTION 'Invalid proposal transition';
     END IF;
     IF NEW.status IN ('sent','accepted') AND (NEW.proposal_value IS NULL OR NEW.proposal_value <= 0 OR NEW.proposal_value > 1000000000000 OR NEW.currency !~ '^[A-Z]{3}$' OR coalesce(length(btrim(NEW.evidence->>(NEW.status||'_confirmation'))),0)=0) THEN
       RAISE EXCEPTION 'Valid price, currency and external confirmation required';
     END IF;
   END IF;
   IF NEW.status <> 'accepted' AND (NEW.evidence ?| ARRAY['accepted_confirmation','manual_payment_attestation','customer_success_v1']) THEN RAISE EXCEPTION 'Accepted deal evidence requires accepted status'; END IF;
   IF OLD.status='accepted' AND (NEW.evidence->'accepted_confirmation') IS DISTINCT FROM (OLD.evidence->'accepted_confirmation') THEN
     RAISE EXCEPTION 'Acceptance confirmation is immutable';
   END IF;
   IF OLD.evidence ? 'manual_payment_attestation' AND (NEW.evidence->'manual_payment_attestation') IS DISTINCT FROM (OLD.evidence->'manual_payment_attestation') THEN
     RAISE EXCEPTION 'Receipt attestation is immutable; reconcile externally';
   END IF;
   IF current_user NOT IN ('service_role','postgres','supabase_admin') AND ((NEW.evidence->'manual_payment_attestation') IS DISTINCT FROM (OLD.evidence->'manual_payment_attestation') OR (NEW.evidence->'customer_success_v1') IS DISTINCT FROM (OLD.evidence->'customer_success_v1')) THEN
     RAISE EXCEPTION 'Use the authorized sales evidence endpoint';
   END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sales_proposal_transition_guard ON public.proposals;
CREATE TRIGGER sales_proposal_transition_guard BEFORE INSERT OR UPDATE ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.enforce_sales_proposal_transition();
