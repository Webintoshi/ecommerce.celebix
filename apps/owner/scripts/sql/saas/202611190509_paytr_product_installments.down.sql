BEGIN;
SET LOCAL ROLE celebix_saas_owner;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

LOCK TABLE saas.paytr_product_installment_settings,saas.paytr_product_installment_operations IN ACCESS EXCLUSIVE MODE;
DO $guard$
BEGIN
  IF current_setting('celebix.allow_paytr_product_installments509_down',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'PAYTR_PRODUCT_INSTALLMENTS509_DOWN_OPT_IN_REQUIRED';
  END IF;
  IF EXISTS(SELECT 1 FROM saas.paytr_product_installment_settings)
    OR EXISTS(SELECT 1 FROM saas.paytr_product_installment_operations)
  THEN
    RAISE EXCEPTION 'PAYTR_PRODUCT_INSTALLMENTS509_DATA_EXISTS';
  END IF;
END
$guard$;

DROP FUNCTION saas.public_paytr_product_installment_config(text,timestamptz);
DROP FUNCTION saas.paytr_product_installment_admin_save(uuid,uuid,uuid,uuid,text,bigint,timestamptz,uuid,bigint,boolean,text,uuid,bigint);
DROP FUNCTION saas.paytr_product_installment_admin_get(uuid,uuid,uuid,uuid,text,bigint,timestamptz);
DROP FUNCTION saas.paytr_product_installment_settings_projection(uuid);
DROP FUNCTION saas.paytr_product_installment_live_account(uuid);
DROP TABLE saas.paytr_product_installment_operations;
DROP TABLE saas.paytr_product_installment_settings;

COMMIT;
