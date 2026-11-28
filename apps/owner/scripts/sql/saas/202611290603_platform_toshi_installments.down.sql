BEGIN;
SET LOCAL ROLE celebix_saas_owner;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(hashtextextended('saas.platform-toshi-installments.release603', 0));

LOCK TABLE saas.platform_checkout_attempts IN ACCESS EXCLUSIVE MODE;
DO $migration$
DECLARE
  target constant regprocedure := 'saas.platform_checkout_machine(text,jsonb)'::regprocedure;
  expected_acl constant text := '{celebix_saas_owner=X/celebix_saas_owner,celebix_saas_platform_operator=X/celebix_saas_owner}';
  predecessor_hash constant text := '1d439796cc97079c060e7c3f30dc097937594be28836b0b6a09be24dd6c1199d';
  published_hash constant text := '62a2c37a4ea40239f13eaa992491501c69d711b6be7b52531fb141de65db7df0';
  routine pg_proc%ROWTYPE;
  predecessor saas.platform_toshi_installments603_predecessor%ROWTYPE;
BEGIN
  IF EXISTS (
    SELECT 1 FROM saas.platform_checkout_attempts a JOIN saas.platform_checkout_orders o ON o.id=a.order_id
    WHERE o.kind='toshi_credit' AND a.allow_installments
  ) THEN RAISE EXCEPTION 'PLATFORM_TOSHI_INSTALLMENTS603_USED'; END IF;

  SELECT * INTO STRICT predecessor FROM saas.platform_toshi_installments603_predecessor;
  SELECT * INTO STRICT routine FROM pg_proc WHERE oid = target;
  IF predecessor.identity IS DISTINCT FROM target OR predecessor.published_sha256 <> published_hash
    OR routine.proowner <> 'celebix_saas_owner'::regrole OR routine.proacl::text IS DISTINCT FROM expected_acl
    OR encode(sha256(convert_to(pg_get_functiondef(routine.oid), 'UTF8')), 'hex') <> published_hash
    OR encode(sha256(convert_to(predecessor.definition, 'UTF8')), 'hex') <> predecessor_hash
  THEN RAISE EXCEPTION 'PLATFORM_TOSHI_INSTALLMENTS603_ROLLBACK_DRIFT'; END IF;

  EXECUTE predecessor.definition;
  IF encode(sha256(convert_to(pg_get_functiondef(routine.oid), 'UTF8')), 'hex') <> predecessor_hash
    OR (SELECT proacl::text FROM pg_proc WHERE oid = routine.oid) IS DISTINCT FROM expected_acl
  THEN RAISE EXCEPTION 'PLATFORM_TOSHI_INSTALLMENTS603_ROLLBACK_FAILED'; END IF;
END
$migration$;

DROP TABLE saas.platform_toshi_installments603_predecessor;
COMMIT;
