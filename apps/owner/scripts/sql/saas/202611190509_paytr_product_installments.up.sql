BEGIN;
SET LOCAL ROLE celebix_saas_owner;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

CREATE TABLE saas.paytr_product_installment_settings (
  store_id uuid PRIMARY KEY REFERENCES saas.stores(id) ON DELETE RESTRICT,
  profile_id uuid,
  credential_version bigint CHECK (credential_version BETWEEN 1 AND 9007199254740991),
  merchant_id text CHECK (merchant_id ~ '^[1-9][0-9]{0,9}$'),
  table_token text CHECK (char_length(table_token)=64 AND table_token ~ '^[0-9A-Fa-f]{64}$'),
  enabled boolean NOT NULL,
  version bigint NOT NULL CHECK (version BETWEEN 1 AND 9007199254740991),
  updated_at timestamptz NOT NULL CHECK (isfinite(updated_at)),
  FOREIGN KEY (store_id,profile_id) REFERENCES saas.merchant_provider_profiles(store_id,id) ON DELETE RESTRICT,
  CHECK (
    (profile_id IS NULL AND credential_version IS NULL AND merchant_id IS NULL AND table_token IS NULL AND NOT enabled)
    OR (profile_id IS NOT NULL AND credential_version IS NOT NULL AND merchant_id IS NOT NULL AND table_token IS NOT NULL)
  )
);

CREATE TABLE saas.paytr_product_installment_operations (
  operation_id uuid PRIMARY KEY,
  store_id uuid NOT NULL REFERENCES saas.stores(id) ON DELETE RESTRICT,
  principal_id uuid NOT NULL REFERENCES saas.principals(id) ON DELETE RESTRICT,
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  result_payload jsonb NOT NULL CHECK (jsonb_typeof(result_payload)='object'),
  created_at timestamptz NOT NULL CHECK (isfinite(created_at))
);

ALTER TABLE saas.paytr_product_installment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE saas.paytr_product_installment_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE saas.paytr_product_installment_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE saas.paytr_product_installment_operations FORCE ROW LEVEL SECURITY;

REVOKE ALL ON saas.paytr_product_installment_settings,saas.paytr_product_installment_operations
FROM PUBLIC,celebix_saas_identity,celebix_saas_app,celebix_saas_workflow,
  celebix_saas_host_resolver,celebix_saas_bootstrap,celebix_saas_observability,celebix_saas_migrator;

CREATE TRIGGER paytr_product_installment_operations_immutable
  BEFORE UPDATE OR DELETE ON saas.paytr_product_installment_operations
  FOR EACH ROW EXECUTE FUNCTION saas.guard_merchant_admin_immutable();

CREATE FUNCTION saas.paytr_product_installment_live_account(p_store uuid)
RETURNS TABLE(profile_id uuid,credential_version bigint,merchant_id text,max_installment integer)
LANGUAGE sql VOLATILE SET search_path=pg_catalog,saas
AS $f$
  SELECT profile.id,profile.credential_version,profile.public_config->>'merchantId',
    CASE method.config->>'installmentMode'
      WHEN 'all' THEN 0
      WHEN 'limited' THEN (method.config->>'maxInstallment')::numeric::integer
      WHEN 'single_payment' THEN 1
    END
  FROM saas.payment_methods AS method
  JOIN saas.merchant_provider_profiles AS profile
    ON profile.store_id=method.store_id AND profile.id=method.profile_id
      AND profile.provider_code=method.provider_code AND profile.capability='payment_processing'
  WHERE method.store_id=p_store AND method.kind='provider' AND method.state='active'
    AND method.provider_code='paytr_iframe' AND method.config->>'environment'='live'
    AND saas.provider_payment_method_config_valid(method.provider_code,method.config)
    AND profile.status='active' AND profile.public_config->>'environment'='live'
    AND profile.validation_environment='live' AND profile.execution_environment='live'
    AND profile.validation_adapter_version=profile.execution_adapter_version
    AND profile.credential_version BETWEEN 1 AND 9007199254740991
    AND jsonb_typeof(profile.public_config->'merchantId')='string'
    AND profile.public_config->>'merchantId' ~ '^[1-9][0-9]{0,9}$'
    AND saas.merchant_provider_execution_authority_visible(
      profile.provider_code,profile.capability,profile.execution_environment,
      profile.execution_adapter_version,profile.execution_evidence_digest
    )
$f$;

CREATE FUNCTION saas.paytr_product_installment_settings_projection(p_store uuid)
RETURNS jsonb
LANGUAGE sql VOLATILE SET search_path=pg_catalog,saas
AS $f$
  WITH connection AS MATERIALIZED (
    SELECT * FROM saas.paytr_product_installment_live_account(p_store)
  ), settings AS (
    SELECT *, profile_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM connection
      WHERE (connection.profile_id,connection.credential_version,connection.merchant_id)
        =(saved.profile_id,saved.credential_version,saved.merchant_id)
    ) AS bound
    FROM saas.paytr_product_installment_settings AS saved
    WHERE store_id=p_store
  )
  SELECT jsonb_build_object(
    'enabled',COALESCE((SELECT enabled AND bound FROM settings),false),
    'version',COALESCE((SELECT version FROM settings),0),
    'eligible',COALESCE((SELECT max_installment IN (0,2,3,6,9,12) FROM connection),false),
    'tokenConfigured',COALESCE((SELECT bound FROM settings),false),
    'profileId',(SELECT profile_id FROM connection),
    'credentialVersion',(SELECT credential_version FROM connection)
  )
$f$;

CREATE FUNCTION saas.paytr_product_installment_admin_get(
  p_store uuid,p_principal uuid,p_membership uuid,p_plan uuid,p_code text,p_plan_version bigint,p_now timestamptz
)
RETURNS TABLE(outcome text,result_payload jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,saas
AS $f$
DECLARE authority_error text;
BEGIN
  authority_error:=saas.merchant_provider_profile_authority_error(
    p_store,p_principal,p_membership,p_plan,p_code,p_plan_version,p_now,false
  );
  IF authority_error IS NOT NULL THEN
    RETURN QUERY SELECT authority_error,NULL::jsonb;
    RETURN;
  END IF;
  RETURN QUERY SELECT 'found',saas.paytr_product_installment_settings_projection(p_store);
END
$f$;

CREATE FUNCTION saas.paytr_product_installment_admin_save(
  p_store uuid,p_principal uuid,p_membership uuid,p_plan uuid,p_code text,p_plan_version bigint,p_now timestamptz,
  p_operation uuid,p_expected_version bigint,p_enabled boolean,p_token text,p_profile uuid,p_credential_version bigint
)
RETURNS TABLE(outcome text,result_payload jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,saas
AS $f$
DECLARE
  authority_error text;
  operation saas.paytr_product_installment_operations%ROWTYPE;
  settings saas.paytr_product_installment_settings%ROWTYPE;
  account record;
  active_profile_id uuid;
  request_fingerprint text;
  result jsonb;
BEGIN
  IF p_operation IS NULL OR p_expected_version IS NULL OR p_expected_version NOT BETWEEN 0 AND 9007199254740990
    OR p_now IS NULL OR NOT isfinite(p_now) OR p_enabled IS NULL
    OR (p_profile IS NULL)<>(p_credential_version IS NULL)
    OR (p_credential_version IS NOT NULL AND p_credential_version NOT BETWEEN 1 AND 9007199254740991)
    OR (p_enabled AND p_profile IS NULL)
    OR (p_token IS NOT NULL AND (NOT p_enabled OR char_length(p_token)<>64 OR p_token !~ '^[0-9A-Fa-f]{64}$'))
  THEN
    RETURN QUERY SELECT 'invalid_input',NULL::jsonb;
    RETURN;
  END IF;
  authority_error:=saas.merchant_provider_profile_authority_error(
    p_store,p_principal,p_membership,p_plan,p_code,p_plan_version,p_now,true
  );
  IF authority_error IS NOT NULL THEN
    RETURN QUERY SELECT authority_error,NULL::jsonb;
    RETURN;
  END IF;

  request_fingerprint:=encode(sha256(convert_to(
    jsonb_build_array(p_expected_version,p_enabled,p_token,p_profile,p_credential_version)::text,'UTF8'
  )),'hex');
  PERFORM pg_advisory_xact_lock(hashtextextended('saas.paytr.product.installments.operation:'||p_operation::text,0));
  SELECT * INTO operation FROM saas.paytr_product_installment_operations WHERE operation_id=p_operation;
  IF FOUND THEN
    IF (operation.store_id,operation.principal_id,operation.fingerprint)
        IS DISTINCT FROM (p_store,p_principal,request_fingerprint)
    THEN
      RETURN QUERY SELECT 'operation_mismatch',NULL::jsonb;
    ELSE
      RETURN QUERY SELECT 'operation_replayed',operation.result_payload;
    END IF;
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('saas.paytr.product.installments.store:'||p_store::text,0));
  SELECT * INTO settings FROM saas.paytr_product_installment_settings WHERE store_id=p_store FOR UPDATE;
  IF COALESCE(settings.version,0)<>p_expected_version THEN
    RETURN QUERY SELECT 'version_conflict',NULL::jsonb;
    RETURN;
  END IF;

  -- Match the order used by PayTR authority revocation: authority, method, profile.
  PERFORM pg_advisory_xact_lock_shared(hashtextextended(
    'saas.merchant.provider.execution.authority:paytr_iframe:payment_processing:live',0
  ));
  SELECT method.profile_id INTO active_profile_id
  FROM saas.payment_methods AS method
  WHERE method.store_id=p_store AND method.kind='provider' AND method.state='active'
    AND method.provider_code='paytr_iframe'
  FOR SHARE;
  IF FOUND THEN
    PERFORM 1 FROM saas.merchant_provider_profiles
    WHERE store_id=p_store AND id=active_profile_id FOR SHARE;
  END IF;

  SELECT * INTO account FROM saas.paytr_product_installment_live_account(p_store);
  IF p_enabled THEN
    IF NOT FOUND OR active_profile_id IS DISTINCT FROM account.profile_id
      OR (p_profile,p_credential_version) IS DISTINCT FROM (account.profile_id,account.credential_version)
      OR (account.max_installment IN (0,2,3,6,9,12)) IS DISTINCT FROM true
    THEN
      RETURN QUERY SELECT 'paytr_ineligible',NULL::jsonb;
      RETURN;
    END IF;
    IF p_token IS NULL AND (
      (settings.profile_id,settings.credential_version,settings.merchant_id)
        IS DISTINCT FROM (account.profile_id,account.credential_version,account.merchant_id)
      OR settings.table_token IS NULL
    ) THEN
      RETURN QUERY SELECT 'invalid_input',NULL::jsonb;
      RETURN;
    END IF;
    settings.profile_id:=account.profile_id;
    settings.credential_version:=account.credential_version;
    settings.merchant_id:=account.merchant_id;
    settings.table_token:=COALESCE(p_token,settings.table_token);
  END IF;

  INSERT INTO saas.paytr_product_installment_settings(
    store_id,profile_id,credential_version,merchant_id,table_token,enabled,version,updated_at
  ) VALUES (
    p_store,settings.profile_id,settings.credential_version,settings.merchant_id,settings.table_token,
    p_enabled,p_expected_version+1,p_now
  )
  ON CONFLICT (store_id) DO UPDATE SET
    profile_id=EXCLUDED.profile_id,credential_version=EXCLUDED.credential_version,
    merchant_id=EXCLUDED.merchant_id,table_token=EXCLUDED.table_token,enabled=EXCLUDED.enabled,
    version=EXCLUDED.version,updated_at=greatest(saas.paytr_product_installment_settings.updated_at,p_now);

  result:=saas.paytr_product_installment_settings_projection(p_store);
  INSERT INTO saas.paytr_product_installment_operations VALUES (
    p_operation,p_store,p_principal,request_fingerprint,result,p_now
  );
  RETURN QUERY SELECT 'saved',result;
END
$f$;

CREATE FUNCTION saas.public_paytr_product_installment_config(p_hostname text,p_now timestamptz)
RETURNS TABLE(outcome text,result_payload jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,saas
AS $f$
DECLARE
  selected_store uuid;
  result jsonb;
BEGIN
  selected_store:=saas.storefront_public_store(p_hostname,p_now);
  IF selected_store IS NOT NULL THEN
    SELECT jsonb_build_object(
      'storeId',settings.store_id,'merchantId',account.merchant_id,
      'token',settings.table_token,'maxInstallment',account.max_installment
    ) INTO result
    FROM saas.paytr_product_installment_settings AS settings
    JOIN LATERAL saas.paytr_product_installment_live_account(settings.store_id) AS account
      ON (account.profile_id,account.credential_version,account.merchant_id)
          =(settings.profile_id,settings.credential_version,settings.merchant_id)
    WHERE settings.store_id=selected_store AND settings.enabled
      AND account.max_installment IN (0,2,3,6,9,12);
  END IF;
  RETURN QUERY SELECT 'found',result;
END
$f$;

REVOKE ALL ON FUNCTION
  saas.paytr_product_installment_live_account(uuid),
  saas.paytr_product_installment_settings_projection(uuid),
  saas.paytr_product_installment_admin_get(uuid,uuid,uuid,uuid,text,bigint,timestamptz),
  saas.paytr_product_installment_admin_save(uuid,uuid,uuid,uuid,text,bigint,timestamptz,uuid,bigint,boolean,text,uuid,bigint),
  saas.public_paytr_product_installment_config(text,timestamptz)
FROM PUBLIC,celebix_saas_identity,celebix_saas_app,celebix_saas_workflow,
  celebix_saas_host_resolver,celebix_saas_bootstrap,celebix_saas_observability,celebix_saas_migrator;

GRANT EXECUTE ON FUNCTION
  saas.paytr_product_installment_admin_get(uuid,uuid,uuid,uuid,text,bigint,timestamptz),
  saas.paytr_product_installment_admin_save(uuid,uuid,uuid,uuid,text,bigint,timestamptz,uuid,bigint,boolean,text,uuid,bigint)
TO celebix_saas_app;
GRANT EXECUTE ON FUNCTION saas.public_paytr_product_installment_config(text,timestamptz)
TO celebix_saas_host_resolver;

COMMIT;
