BEGIN;
SET LOCAL ROLE celebix_saas_owner;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(hashtextextended('saas.platform-toshi-installments.release603', 0));

CREATE TABLE saas.platform_toshi_installments603_predecessor (
  identity regprocedure PRIMARY KEY,
  definition text NOT NULL,
  published_sha256 text NOT NULL
);
REVOKE ALL ON saas.platform_toshi_installments603_predecessor FROM PUBLIC;

DO $migration$
DECLARE
  target constant regprocedure := 'saas.platform_checkout_machine(text,jsonb)'::regprocedure;
  expected_acl constant text := '{celebix_saas_owner=X/celebix_saas_owner,celebix_saas_platform_operator=X/celebix_saas_owner}';
  predecessor_hash constant text := '1d439796cc97079c060e7c3f30dc097937594be28836b0b6a09be24dd6c1199d';
  expected_hash constant text := '62a2c37a4ea40239f13eaa992491501c69d711b6be7b52531fb141de65db7df0';
  routine pg_proc%ROWTYPE;
  patch record;
  original_definition text;
  revised_definition text;
  published_hash text;
BEGIN
  SELECT * INTO STRICT routine FROM pg_proc WHERE oid = target;
  IF routine.proowner <> 'celebix_saas_owner'::regrole OR routine.proacl::text IS DISTINCT FROM expected_acl
  THEN RAISE EXCEPTION 'PLATFORM_TOSHI_INSTALLMENTS603_IDENTITY_DRIFT'; END IF;

  original_definition := pg_get_functiondef(routine.oid);
  IF encode(sha256(convert_to(original_definition, 'UTF8')), 'hex') <> predecessor_hash
  THEN RAISE EXCEPTION 'PLATFORM_TOSHI_INSTALLMENTS603_PREDECESSOR_DRIFT'; END IF;
  revised_definition := original_definition;

  FOR patch IN SELECT * FROM (VALUES
    ($old$ARRAY['orderId','sessionDigest','attemptId','requestDigest','sealedBuyer'],ARRAY['allowInstallments']) IS DISTINCT FROM true
      OR (p_args ? 'allowInstallments' AND jsonb_typeof(p_args->'allowInstallments') <> 'boolean')$old$,
     $new$ARRAY['orderId','sessionDigest','attemptId','requestDigest','sealedBuyer'],
      ARRAY['allowInstallments','allowToshiInstallments']) IS DISTINCT FROM true
      OR (p_args ? 'allowInstallments' AND jsonb_typeof(p_args->'allowInstallments') <> 'boolean')
      OR (p_args ? 'allowToshiInstallments' AND jsonb_typeof(p_args->'allowToshiInstallments') <> 'boolean')$new$),
    ($old$o.kind='package' AND coalesce(p_args->'allowInstallments'='true'::jsonb,false)$old$,
     $new$(o.kind='package' AND coalesce(p_args->'allowInstallments'='true'::jsonb,false))
      OR (o.kind='toshi_credit' AND NOT o.public_test_purchase AND o.offer_id<>'toshi-test-1'
        AND coalesce(p_args->'allowToshiInstallments'='true'::jsonb,false))$new$),
    ($old$(o.kind <> 'package' OR NOT a.allow_installments)$old$,
     $new$(NOT a.allow_installments
      OR NOT (o.kind='package' OR (o.kind='toshi_credit' AND NOT o.public_test_purchase AND o.offer_id<>'toshi-test-1')))$new$)
  ) AS changes(before_text, after_text)
  LOOP
    IF length(revised_definition) - length(replace(revised_definition, patch.before_text, '')) <> length(patch.before_text)
    THEN RAISE EXCEPTION 'PLATFORM_TOSHI_INSTALLMENTS603_PATCH_DRIFT'; END IF;
    revised_definition := replace(revised_definition, patch.before_text, patch.after_text);
  END LOOP;

  published_hash := encode(sha256(convert_to(revised_definition, 'UTF8')), 'hex');
  IF published_hash <> expected_hash
  THEN RAISE EXCEPTION 'PLATFORM_TOSHI_INSTALLMENTS603_REPLACEMENT_DRIFT'; END IF;

  INSERT INTO saas.platform_toshi_installments603_predecessor VALUES (target, original_definition, published_hash);
  EXECUTE revised_definition;
  IF encode(sha256(convert_to(pg_get_functiondef(routine.oid), 'UTF8')), 'hex') <> published_hash
    OR (SELECT proacl::text FROM pg_proc WHERE oid = routine.oid) IS DISTINCT FROM expected_acl
  THEN RAISE EXCEPTION 'PLATFORM_TOSHI_INSTALLMENTS603_POSTCONDITION_FAILED'; END IF;
END
$migration$;
COMMIT;
