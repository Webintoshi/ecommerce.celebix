BEGIN;
SET LOCAL ROLE celebix_saas_owner;
SET LOCAL search_path=pg_catalog,saas;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

LOCK TABLE saas.florist_settings,saas.florist_bookings IN ACCESS EXCLUSIVE MODE;
DO $restore$
DECLARE saved saas.florist_checkout_routine_backup%ROWTYPE;
BEGIN
  IF EXISTS(SELECT 1 FROM saas.florist_settings) OR EXISTS(SELECT 1 FROM saas.florist_bookings)
  THEN RAISE EXCEPTION 'FLORIST_ROLLBACK_REQUIRES_UNUSED_MODULE'; END IF;
  IF (SELECT count(*) FROM saas.florist_checkout_routine_backup)<>5 THEN
    RAISE EXCEPTION 'FLORIST_ROLLBACK_BACKUP_INCOMPLETE';
  END IF;
  FOR saved IN SELECT * FROM saas.florist_checkout_routine_backup LOOP
    IF saved.installed_definition IS DISTINCT FROM pg_get_functiondef(saved.signature::regprocedure) THEN
      RAISE EXCEPTION 'FLORIST_INSTALLED_ROUTINE_DRIFT: %',saved.signature;
    END IF;
    EXECUTE saved.original_definition;
  END LOOP;
END $restore$;

DROP TRIGGER florist_hosted_checkout_terminal ON saas.storefront_hosted_checkout_sessions;
DROP TRIGGER florist_cancelled_order_release ON saas.orders;
DROP FUNCTION saas.florist_hosted_checkout_terminal(),saas.florist_cancelled_order_release(),
  saas.public_florist_schedule(text,timestamptz),saas.merchant_florist_settings_get(uuid,uuid,uuid,uuid,text,bigint,timestamptz),
  saas.merchant_florist_settings_save(uuid,uuid,uuid,uuid,text,bigint,timestamptz,bigint,jsonb),
  saas.merchant_florist_order_get(uuid,uuid,uuid,uuid,text,bigint,timestamptz,uuid),
  saas.florist_claim_slot(uuid,uuid,uuid,uuid,timestamptz,jsonb),saas.florist_slot_selectable(uuid,timestamptz,jsonb),
  saas.florist_slot_status(uuid,timestamp,date,text,text,integer,text),saas.storefront_delivery_valid_without_florist(jsonb);
DROP TABLE saas.florist_bookings,saas.florist_settings,saas.florist_checkout_routine_backup;
DROP FUNCTION saas.florist_delivery_valid(jsonb),saas.florist_settings_valid(jsonb),saas.florist_time_valid(jsonb);
COMMIT;
