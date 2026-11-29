BEGIN;
SET LOCAL ROLE celebix_saas_owner;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(hashtextextended('saas.platform-toshi-license-checkout.release604', 0));

LOCK TABLE saas.platform_toshi_license_orders IN ACCESS EXCLUSIVE MODE;
DO $guard$
BEGIN
  IF EXISTS (SELECT 1 FROM saas.platform_toshi_license_orders)
  THEN RAISE EXCEPTION 'PLATFORM_TOSHI_LICENSE_CHECKOUT604_USED'; END IF;
END
$guard$;

DROP FUNCTION saas.platform_toshi_license_checkout(text,jsonb);
DROP FUNCTION saas.platform_toshi_license_projection604(uuid,uuid);
DROP TABLE saas.platform_toshi_license_payment_proofs;
ALTER TABLE saas.platform_toshi_license_orders DROP CONSTRAINT platform_toshi_license_paid_attempt604;
DROP TABLE saas.platform_toshi_license_attempts;
DROP TABLE saas.platform_toshi_license_orders;
COMMIT;
