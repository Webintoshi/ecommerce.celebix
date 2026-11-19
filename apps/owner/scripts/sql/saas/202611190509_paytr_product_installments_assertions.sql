DO $assertions$
DECLARE
  role_name text;
  routine_name text;
  permitted_role text;
  table_name text;
  roles constant text[]:=ARRAY['celebix_saas_identity','celebix_saas_app','celebix_saas_workflow',
    'celebix_saas_host_resolver','celebix_saas_bootstrap','celebix_saas_observability','celebix_saas_migrator'];
BEGIN
  FOREACH table_name IN ARRAY ARRAY['paytr_product_installment_settings','paytr_product_installment_operations'] LOOP
    IF NOT EXISTS(
      SELECT 1 FROM pg_catalog.pg_class
      WHERE oid=to_regclass('saas.'||table_name) AND relowner='celebix_saas_owner'::regrole
        AND relrowsecurity AND relforcerowsecurity
        AND NOT EXISTS(SELECT 1 FROM aclexplode(relacl) WHERE grantee<>relowner)
    ) THEN RAISE EXCEPTION 'PAYTR_PRODUCT_INSTALLMENTS509_TABLE_AUTHORITY_MISMATCH'; END IF;
    FOREACH role_name IN ARRAY roles LOOP
      IF has_table_privilege(role_name,'saas.'||table_name,'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
      THEN RAISE EXCEPTION 'PAYTR_PRODUCT_INSTALLMENTS509_TABLE_PRIVILEGE_MISMATCH'; END IF;
    END LOOP;
  END LOOP;

  FOR routine_name,permitted_role IN SELECT * FROM (VALUES
    ('saas.paytr_product_installment_live_account(uuid)',NULL),
    ('saas.paytr_product_installment_settings_projection(uuid)',NULL),
    ('saas.paytr_product_installment_admin_get(uuid,uuid,uuid,uuid,text,bigint,timestamptz)','celebix_saas_app'),
    ('saas.paytr_product_installment_admin_save(uuid,uuid,uuid,uuid,text,bigint,timestamptz,uuid,bigint,boolean,text,uuid,bigint)','celebix_saas_app'),
    ('saas.public_paytr_product_installment_config(text,timestamptz)','celebix_saas_host_resolver')
  ) AS routines(signature,permitted) LOOP
    IF NOT EXISTS(
      SELECT 1 FROM pg_catalog.pg_proc
      WHERE oid=to_regprocedure(routine_name) AND proowner='celebix_saas_owner'::regrole
        AND prosecdef=(permitted_role IS NOT NULL) AND provolatile='v'
        AND proconfig IS NOT DISTINCT FROM ARRAY['search_path=pg_catalog, saas']::text[]
        AND NOT EXISTS(SELECT 1 FROM aclexplode(proacl) WHERE grantee=0)
    ) THEN RAISE EXCEPTION 'PAYTR_PRODUCT_INSTALLMENTS509_ROUTINE_AUTHORITY_MISMATCH'; END IF;
    FOREACH role_name IN ARRAY roles LOOP
      IF has_function_privilege(role_name,routine_name,'EXECUTE') IS DISTINCT FROM COALESCE(role_name=permitted_role,false)
      THEN RAISE EXCEPTION 'PAYTR_PRODUCT_INSTALLMENTS509_ROUTINE_PRIVILEGE_MISMATCH'; END IF;
    END LOOP;
  END LOOP;

  IF NOT EXISTS(
    SELECT 1 FROM pg_catalog.pg_index
    WHERE indexrelid=to_regclass('saas.payment_methods_one_active_provider_per_store_idx')
      AND indrelid='saas.payment_methods'::regclass AND indisunique AND indisvalid AND indpred IS NOT NULL
  ) THEN RAISE EXCEPTION 'PAYTR_PRODUCT_INSTALLMENTS509_ACTIVE_PROVIDER_INDEX_MISSING'; END IF;
END
$assertions$;
