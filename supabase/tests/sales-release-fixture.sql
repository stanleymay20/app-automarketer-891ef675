-- Isolated synthetic schema for migration regression tests, NOT production.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE TABLE public.conversions (id uuid DEFAULT gen_random_uuid(),app_id uuid NOT NULL);
CREATE TABLE public.proposals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,prospect_id uuid,app_id uuid,meeting_id uuid,
 status text NOT NULL DEFAULT 'draft',proposal_value numeric,currency text,proposal_title text,proposal_text text,scope text,
 deliverables jsonb,timeline text,pricing_model text,pricing_options jsonb,roi_estimate text,next_steps text,expires_at timestamptz,evidence jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE public.prospect_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,prospect_id uuid,subject text,body text,to_address text,status text,provider_message_id text,sent_at timestamptz
);
GRANT USAGE ON SCHEMA public TO authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.proposals,public.prospect_messages TO authenticated,service_role;
