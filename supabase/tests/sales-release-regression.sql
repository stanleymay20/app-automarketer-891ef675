-- Run only against the synthetic fixture.
BEGIN;
DO $$
DECLARE uid uuid:='00000000-0000-0000-0000-000000000001'; pid uuid;
BEGIN
 BEGIN INSERT INTO public.proposals(user_id,evidence) VALUES(uid,'{"manual_payment_attestation":{"amount":10}}'); RAISE EXCEPTION 'UNEXPECTED_EVIDENCE'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='UNEXPECTED_EVIDENCE' THEN RAISE; END IF; END;
 INSERT INTO public.proposals(user_id,proposal_title,proposal_value,currency) VALUES(uid,'test',100,'EUR') RETURNING id INTO pid;
 BEGIN UPDATE public.proposals SET evidence='{"accepted_confirmation":"fake"}' WHERE id=pid; RAISE EXCEPTION 'UNEXPECTED_EARLY_EVIDENCE'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='UNEXPECTED_EARLY_EVIDENCE' THEN RAISE; END IF; END;
 BEGIN UPDATE public.proposals SET status='accepted' WHERE id=pid; RAISE EXCEPTION 'UNEXPECTED_ACCEPT'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='UNEXPECTED_ACCEPT' THEN RAISE; END IF; END;
 UPDATE public.proposals SET status='sent',evidence='{"sent_confirmation":"test"}' WHERE id=pid;
 BEGIN UPDATE public.proposals SET proposal_value=99 WHERE id=pid; RAISE EXCEPTION 'UNEXPECTED_EDIT'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='UNEXPECTED_EDIT' THEN RAISE; END IF; END;
 UPDATE public.proposals SET status='accepted',evidence='{"sent_confirmation":"test","accepted_confirmation":"test"}' WHERE id=pid;
 INSERT INTO public.conversions(app_id,external_event_id) VALUES(uid,'event');
 BEGIN INSERT INTO public.conversions(app_id,external_event_id) VALUES(uid,'event'); RAISE EXCEPTION 'UNEXPECTED_REPLAY'; EXCEPTION WHEN unique_violation THEN NULL; END;
 IF NOT public.consume_sales_rate_limit(uid,'test',2,3600) OR NOT public.consume_sales_rate_limit(uid,'test',2,3600) OR public.consume_sales_rate_limit(uid,'test',2,3600) THEN RAISE EXCEPTION 'Rate limit failed'; END IF;
 INSERT INTO public.prospect_messages(user_id,dispatch_fingerprint,status) VALUES(uid,'fingerprint','queued');
 BEGIN INSERT INTO public.prospect_messages(user_id,dispatch_fingerprint,status) VALUES(uid,'fingerprint','queued'); RAISE EXCEPTION 'UNEXPECTED_DUPLICATE'; EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
SET LOCAL ROLE authenticated;
DO $$
BEGIN
 IF has_function_privilege(current_user,'public.consume_sales_rate_limit(uuid,text,integer,integer)','EXECUTE') THEN RAISE EXCEPTION 'Client can invoke limiter'; END IF;
 BEGIN UPDATE public.prospect_messages SET status='sent' WHERE dispatch_fingerprint='fingerprint'; RAISE EXCEPTION 'UNEXPECTED_FORGERY'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='UNEXPECTED_FORGERY' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
ROLLBACK;
