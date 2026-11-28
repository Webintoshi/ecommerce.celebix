BEGIN;
SET LOCAL ROLE celebix_saas_owner;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(hashtextextended('saas.platform-package-installments.release510', 0));

LOCK TABLE saas.platform_checkout_attempts IN ACCESS EXCLUSIVE MODE;
DO $migration$
DECLARE
  predecessor record;
  routine pg_proc%ROWTYPE;
BEGIN
  IF EXISTS (SELECT 1 FROM saas.platform_checkout_attempts WHERE allow_installments)
  THEN RAISE EXCEPTION 'PLATFORM_PACKAGE_INSTALLMENTS510_USED'; END IF;

  IF (SELECT count(*) FROM saas.platform_package_installments510_predecessors) <> 2
  THEN RAISE EXCEPTION 'PLATFORM_PACKAGE_INSTALLMENTS510_ROLLBACK_DRIFT'; END IF;

  FOR predecessor IN SELECT * FROM saas.platform_package_installments510_predecessors
  LOOP
    SELECT * INTO routine FROM pg_proc WHERE oid = to_regprocedure(predecessor.identity);
    IF NOT FOUND OR routine.proowner <> 'celebix_saas_owner'::regrole
      OR routine.proacl::text IS DISTINCT FROM predecessor.function_acl
      OR encode(sha256(convert_to(pg_get_functiondef(routine.oid), 'UTF8')), 'hex') <> predecessor.published_sha256
      OR encode(sha256(convert_to(predecessor.definition, 'UTF8')), 'hex') <> predecessor.predecessor_sha256
    THEN RAISE EXCEPTION 'PLATFORM_PACKAGE_INSTALLMENTS510_ROLLBACK_DRIFT:%', predecessor.identity; END IF;
    EXECUTE predecessor.definition;
    IF encode(sha256(convert_to(pg_get_functiondef(routine.oid), 'UTF8')), 'hex') <> predecessor.predecessor_sha256
    THEN RAISE EXCEPTION 'PLATFORM_PACKAGE_INSTALLMENTS510_ROLLBACK_FAILED:%', predecessor.identity; END IF;
  END LOOP;
END
$migration$;

ALTER TABLE saas.platform_checkout_attempts DROP COLUMN allow_installments;
DROP TABLE saas.platform_package_installments510_predecessors;
COMMIT;
