BEGIN;
SET LOCAL ROLE celebix_saas_owner;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(hashtextextended('saas.platform-package-installments.release510', 0));

ALTER TABLE saas.platform_checkout_attempts
  ADD COLUMN allow_installments boolean NOT NULL DEFAULT false;

CREATE TABLE saas.platform_package_installments510_predecessors (
  identity text PRIMARY KEY,
  definition text NOT NULL,
  predecessor_sha256 text NOT NULL,
  published_sha256 text NOT NULL,
  function_acl text NOT NULL
);
REVOKE ALL ON saas.platform_package_installments510_predecessors FROM PUBLIC;

DO $migration$
DECLARE
  target record;
  routine pg_proc%ROWTYPE;
  patch record;
  original_definition text;
  revised_definition text;
  published_hash text;
BEGIN
  FOR target IN SELECT * FROM (VALUES
    ('saas.platform_checkout_machine(text,jsonb)',
      '832c3187132a72c20bf3559ad78f6a8dfcaef37df87aeb321f5dd0729dc1695b',
      '1d439796cc97079c060e7c3f30dc097937594be28836b0b6a09be24dd6c1199d',
      '{celebix_saas_owner=X/celebix_saas_owner,celebix_saas_platform_operator=X/celebix_saas_owner}'),
    ('saas.platform_checkout_machine_projection281(uuid,uuid)',
      'e74dad24b9667dc73f72bf4ef81aecb18089ee5c3c566eda24c596864efbfa0d',
      'e6703dbfa13ed9eaa792cc1afa9bf42c477e06c649418c69db2a922f6d5f5300',
      '{celebix_saas_owner=X/celebix_saas_owner}')
  ) AS expected(identity, old_hash, new_hash, acl)
  LOOP
    SELECT * INTO routine FROM pg_proc WHERE oid = to_regprocedure(target.identity);
    IF NOT FOUND OR routine.proowner <> 'celebix_saas_owner'::regrole
      OR routine.proacl::text IS DISTINCT FROM target.acl
    THEN RAISE EXCEPTION 'PLATFORM_PACKAGE_INSTALLMENTS510_IDENTITY_DRIFT:%', target.identity; END IF;

    original_definition := pg_get_functiondef(routine.oid);
    IF encode(sha256(convert_to(original_definition, 'UTF8')), 'hex') <> target.old_hash
    THEN RAISE EXCEPTION 'PLATFORM_PACKAGE_INSTALLMENTS510_PREDECESSOR_DRIFT:%', target.identity; END IF;
    revised_definition := original_definition;

    FOR patch IN
      SELECT * FROM (VALUES
        ('platform_checkout_machine_projection281',
          $old$'requestDigest',a.request_digest,$old$,
          $new$'requestDigest',a.request_digest,'allowInstallments',a.allow_installments,$new$),
        ('platform_checkout_machine',
          $old$p_action='begin'AND saas.catalog_onboarding_json_exact(p_args,ARRAY['orderId','sessionDigest','attemptId','requestDigest','sealedBuyer'],ARRAY[]::text[])IS DISTINCT FROM true$old$,
          $new$p_action='begin' AND (saas.catalog_onboarding_json_exact(p_args,
      ARRAY['orderId','sessionDigest','attemptId','requestDigest','sealedBuyer'],ARRAY['allowInstallments']) IS DISTINCT FROM true
      OR (p_args ? 'allowInstallments' AND jsonb_typeof(p_args->'allowInstallments') <> 'boolean'))$new$),
        ('platform_checkout_machine',
          $old$INSERT INTO saas.platform_checkout_attempts(id,order_id,request_digest,status,sealed_buyer,created_at,updated_at)VALUES((p_args->>'attemptId')::uuid,o.id,p_args->>'requestDigest','initializing',p_args->'sealedBuyer',moment,moment)RETURNING *INTO a;$old$,
          $new$INSERT INTO saas.platform_checkout_attempts(id,order_id,request_digest,status,sealed_buyer,created_at,updated_at,allow_installments)
    VALUES((p_args->>'attemptId')::uuid,o.id,p_args->>'requestDigest','initializing',p_args->'sealedBuyer',moment,moment,
      o.kind='package' AND coalesce(p_args->'allowInstallments'='true'::jsonb,false))
    RETURNING * INTO a;$new$),
        ('platform_checkout_machine',
          $old$-- iyzico's signature and the complete exact single-item financial response.$old$,
          $new$-- iyzico's signature and the complete single-item financial response.$new$),
        ('platform_checkout_machine',
          $old$'fraudStatus','proofDigest','itemTransactions'],ARRAY['sealedProvider']::text[])$old$,
          $new$'fraudStatus','proofDigest','itemTransactions'],ARRAY['sealedProvider','installmentCount'])$new$),
        ('platform_checkout_machine',
          $old$OR(p_args->>'paidPriceCents')::bigint<>o.total_cents$old$,
          $new$OR(p_args->>'paidPriceCents')::bigint<o.total_cents
  OR(p_args ? 'installmentCount' AND (jsonb_typeof(p_args->'installmentCount') <> 'number'
    OR p_args->>'installmentCount' !~ '^(1|2|3|6|9|12)$'))$new$),
        ('platform_checkout_machine',
          $old$ SELECT *INTO prior FROM saas.platform_checkout_audit WHERE attempt_id=a.id AND action='finish'AND proof_digest=p_args->>'proofDigest';$old$,
          $new$ IF (coalesce(p_args->>'installmentCount','1') <> '1' AND (o.kind <> 'package' OR NOT a.allow_installments))
    OR ((p_args->>'paidPriceCents')::bigint > o.total_cents
      AND (coalesce(p_args->>'installmentCount','1') = '1' OR p_args->>'status' = 'failed'))
 THEN RETURN QUERY SELECT 'payment_mismatch',NULL::jsonb;RETURN;END IF;
 SELECT *INTO prior FROM saas.platform_checkout_audit WHERE attempt_id=a.id AND action='finish'AND proof_digest=p_args->>'proofDigest';$new$),
        ('platform_checkout_machine',
          $old$IF a.provider_payment_id IS NOT DISTINCT FROM p_args->>'paymentId'AND p_args->>'status'='approved'THEN RETURN QUERY SELECT 'operation_replayed',saas.platform_checkout_machine_projection281(o.id,a.id);ELSE RETURN QUERY SELECT 'operation_mismatch',NULL::jsonb;END IF;RETURN;$old$,
          $new$IF a.provider_payment_id IS NOT DISTINCT FROM p_args->>'paymentId' AND p_args->>'status'='approved'
    AND a.provider_items IS NOT DISTINCT FROM p_args->'itemTransactions'
    AND EXISTS (SELECT 1 FROM saas.platform_checkout_audit
      WHERE attempt_id=a.id AND action='finish' AND proof_digest=a.proof_digest
      AND coalesce(payload->>'installmentCount','1')=coalesce(p_args->>'installmentCount','1'))
  THEN RETURN QUERY SELECT 'operation_replayed',saas.platform_checkout_machine_projection281(o.id,a.id);
  ELSE RETURN QUERY SELECT 'operation_mismatch',NULL::jsonb;END IF;RETURN;$new$)
      ) AS changes(function_name, before_text, after_text)
      WHERE function_name = routine.proname::text
    LOOP
      IF length(revised_definition) - length(replace(revised_definition, patch.before_text, '')) <> length(patch.before_text)
      THEN RAISE EXCEPTION 'PLATFORM_PACKAGE_INSTALLMENTS510_PATCH_DRIFT:%', target.identity; END IF;
      revised_definition := replace(revised_definition, patch.before_text, patch.after_text);
    END LOOP;

    published_hash := encode(sha256(convert_to(revised_definition, 'UTF8')), 'hex');
    IF published_hash <> target.new_hash
    THEN RAISE EXCEPTION 'PLATFORM_PACKAGE_INSTALLMENTS510_REPLACEMENT_DRIFT:%', target.identity; END IF;

    INSERT INTO saas.platform_package_installments510_predecessors
      VALUES (target.identity, original_definition, target.old_hash, published_hash, target.acl);
    EXECUTE revised_definition;

    IF encode(sha256(convert_to(pg_get_functiondef(routine.oid), 'UTF8')), 'hex') <> published_hash
      OR (SELECT proacl::text FROM pg_proc WHERE oid = routine.oid) IS DISTINCT FROM target.acl
    THEN RAISE EXCEPTION 'PLATFORM_PACKAGE_INSTALLMENTS510_POSTCONDITION_FAILED:%', target.identity; END IF;
  END LOOP;
END
$migration$;
COMMIT;
