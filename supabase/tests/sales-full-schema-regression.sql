-- Run only against an isolated, fully migrated Supabase local database.
-- All records are synthetic; transaction rolls back.
BEGIN;
INSERT INTO auth.users(id,email,aud,role)
VALUES ('00000000-0000-4000-8000-000000000101','owner-a@example.invalid','authenticated','authenticated'),
       ('00000000-0000-4000-8000-000000000102','owner-b@example.invalid','authenticated','authenticated');
INSERT INTO public.apps(id,user_id,name) VALUES
 ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000101','Fixture Offering A'),
 ('00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000102','Fixture Offering B');
INSERT INTO public.prospects(id,user_id,app_id,name,category,contact_email,stage)
VALUES
 ('00000000-0000-4000-8000-000000000301','00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000201','Fixture Prospect A','customer','prospect-a@example.invalid','qualified'),
 ('00000000-0000-4000-8000-000000000302','00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000202','Fixture Prospect B','customer','prospect-b@example.invalid','qualified');
INSERT INTO public.proposals(id,user_id,app_id,prospect_id,proposal_title,proposal_value,currency)
VALUES
 ('00000000-0000-4000-8000-000000000401','00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000301','Fixture Proposal A',100,'EUR'),
 ('00000000-0000-4000-8000-000000000402','00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000202','00000000-0000-4000-8000-000000000302','Fixture Proposal B',200,'EUR');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated"}',true);
DO $$
DECLARE affected integer;
BEGIN
 IF auth.uid() IS DISTINCT FROM '00000000-0000-4000-8000-000000000101'::uuid THEN RAISE EXCEPTION 'JWT fixture not established'; END IF;
 IF (SELECT count(*) FROM public.apps WHERE id IN ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000202'))<>1 THEN RAISE EXCEPTION 'Offering isolation failed'; END IF;
 IF (SELECT count(*) FROM public.prospects WHERE id IN ('00000000-0000-4000-8000-000000000301','00000000-0000-4000-8000-000000000302'))<>1 THEN RAISE EXCEPTION 'Prospect isolation failed'; END IF;
 IF (SELECT count(*) FROM public.proposals WHERE id IN ('00000000-0000-4000-8000-000000000401','00000000-0000-4000-8000-000000000402'))<>1 THEN RAISE EXCEPTION 'Proposal isolation failed'; END IF;
 UPDATE public.proposals SET proposal_value=1 WHERE id='00000000-0000-4000-8000-000000000402';
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>0 THEN RAISE EXCEPTION 'Cross-owner proposal update succeeded'; END IF;
 BEGIN
   UPDATE public.proposals SET status='accepted' WHERE id='00000000-0000-4000-8000-000000000401';
   RAISE EXCEPTION 'UNEXPECTED_ACCEPT';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM='UNEXPECTED_ACCEPT' THEN RAISE; END IF; END;
 UPDATE public.proposals SET status='sent',evidence='{"sent_confirmation":"synthetic external confirmation"}' WHERE id='00000000-0000-4000-8000-000000000401';
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RAISE EXCEPTION 'Owner transition failed'; END IF;
 UPDATE public.proposals SET status='accepted',evidence='{"sent_confirmation":"synthetic external confirmation","accepted_confirmation":"synthetic acceptance"}' WHERE id='00000000-0000-4000-8000-000000000401';
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RAISE EXCEPTION 'Owner acceptance failed'; END IF;
 BEGIN
   UPDATE public.proposals SET evidence=evidence||'{"manual_payment_attestation":{"amount":100}}'::jsonb WHERE id='00000000-0000-4000-8000-000000000401';
   RAISE EXCEPTION 'UNEXPECTED_PAYMENT_FORGERY';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM='UNEXPECTED_PAYMENT_FORGERY' THEN RAISE; END IF; END;
 IF has_function_privilege(current_user,'public.consume_sales_rate_limit(uuid,text,integer,integer)','EXECUTE') THEN RAISE EXCEPTION 'Quota service exposed to client'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE service_role;
DO $$
DECLARE affected integer;
BEGIN
 UPDATE public.proposals SET evidence=evidence||'{"manual_payment_attestation":{"amount":100,"currency":"EUR","reference":"fixture-receipt","source":"manual","recorded_at":"2026-12-04T10:00:00Z"}}'::jsonb
 WHERE id='00000000-0000-4000-8000-000000000401' AND status='accepted';
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RAISE EXCEPTION 'Service evidence write failed'; END IF;
 IF NOT public.consume_sales_rate_limit('00000000-0000-4000-8000-000000000101','fixture',1,3600) THEN RAISE EXCEPTION 'Quota service unavailable'; END IF;
 IF public.consume_sales_rate_limit('00000000-0000-4000-8000-000000000101','fixture',1,3600) THEN RAISE EXCEPTION 'Quota not enforced'; END IF;
END $$;
RESET ROLE;
DO $$
BEGIN
 IF (SELECT status FROM public.proposals WHERE id='00000000-0000-4000-8000-000000000401')<>'accepted' THEN RAISE EXCEPTION 'Acceptance not recorded'; END IF;
 IF (SELECT proposal_value FROM public.proposals WHERE id='00000000-0000-4000-8000-000000000402')<>200 THEN RAISE EXCEPTION 'Second tenant altered'; END IF;
END $$;
ROLLBACK;
