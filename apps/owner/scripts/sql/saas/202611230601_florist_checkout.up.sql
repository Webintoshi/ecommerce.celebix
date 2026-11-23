BEGIN;
SET LOCAL ROLE celebix_saas_owner;
SET LOCAL search_path=pg_catalog,saas;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

CREATE OR REPLACE FUNCTION saas.florist_time_valid(p_value jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,saas AS $function$
  SELECT coalesce(jsonb_typeof(p_value)='string' AND (p_value #>> '{}') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$',false)
$function$;

CREATE OR REPLACE FUNCTION saas.florist_settings_valid(p_config jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,saas AS $function$
DECLARE slot jsonb; last_end text;
BEGIN
  IF jsonb_typeof(p_config) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_config->'enabled') IS DISTINCT FROM 'boolean'
    OR jsonb_typeof(p_config->'orderDays') IS DISTINCT FROM 'number'
    OR NOT saas.florist_time_valid(p_config->'sameDayCutoff')
    OR jsonb_typeof(p_config->'windows') IS DISTINCT FROM 'array'
  THEN RETURN false; END IF;
  IF (SELECT count(*) FROM jsonb_object_keys(p_config))<>4
    OR (p_config->>'orderDays') !~ '^([1-9]|[12][0-9]|30)$'
    OR jsonb_array_length(p_config->'windows') NOT BETWEEN 1 AND 12
  THEN RETURN false; END IF;
  FOR slot IN SELECT value FROM jsonb_array_elements(p_config->'windows') LOOP
    IF jsonb_typeof(slot) IS DISTINCT FROM 'object'
      OR NOT saas.florist_time_valid(slot->'start')
      OR NOT saas.florist_time_valid(slot->'end')
      OR jsonb_typeof(slot->'capacity') IS DISTINCT FROM 'number'
    THEN RETURN false; END IF;
    IF (SELECT count(*) FROM jsonb_object_keys(slot))<>3
      OR (slot->>'capacity') !~ '^([1-9][0-9]{0,1}|[1-4][0-9]{2}|500)$'
      OR (slot->>'start') >= (slot->>'end')
      OR (slot->>'start') < last_end
    THEN RETURN false; END IF;
    last_end:=slot->>'end';
  END LOOP;
  RETURN true;
END $function$;

CREATE OR REPLACE FUNCTION saas.florist_delivery_valid(p_choice jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,saas AS $function$
DECLARE field text; content text; limit_chars integer;
BEGIN
  IF jsonb_typeof(p_choice) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_choice->'date') IS DISTINCT FROM 'string'
    OR (p_choice->>'date') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    OR NOT saas.florist_time_valid(p_choice->'start')
    OR NOT saas.florist_time_valid(p_choice->'end')
    OR (p_choice->>'start') >= (p_choice->>'end')
  THEN RETURN false; END IF;
  IF to_char((p_choice->>'date')::date,'YYYY-MM-DD') <> p_choice->>'date'
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_choice) key
      WHERE key NOT IN ('date','start','end','recipientPhone','cardMessage','cardSignature','hideSender','courierNote'))
    OR (p_choice ? 'hideSender' AND jsonb_typeof(p_choice->'hideSender') IS DISTINCT FROM 'boolean')
    OR (p_choice->'hideSender'='true'::jsonb AND p_choice ? 'cardSignature')
    OR (p_choice ? 'recipientPhone' AND (
      jsonb_typeof(p_choice->'recipientPhone') IS DISTINCT FROM 'string'
      OR (p_choice->>'recipientPhone') !~ '^\+[1-9][0-9]{8,14}$'
    ))
  THEN RETURN false; END IF;
  FOREACH field IN ARRAY ARRAY['cardMessage','cardSignature','courierNote'] LOOP
    IF NOT p_choice ? field THEN CONTINUE; END IF;
    content:=p_choice->>field;
    limit_chars:=CASE field WHEN 'cardMessage' THEN 500 WHEN 'cardSignature' THEN 120 ELSE 300 END;
    IF jsonb_typeof(p_choice->field) IS DISTINCT FROM 'string'
      OR char_length(content) NOT BETWEEN 1 AND limit_chars
      OR btrim(content,E' \n')<>content
      OR (field='cardSignature' AND strpos(content,E'\n')>0)
      OR replace(content,E'\n','') ~ '[[:cntrl:]]'
    THEN RETURN false; END IF;
  END LOOP;
  RETURN true;
EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
  RETURN false;
END $function$;

CREATE TABLE IF NOT EXISTS saas.florist_settings(
  store_id uuid PRIMARY KEY REFERENCES saas.stores(id) ON DELETE CASCADE,
  config jsonb NOT NULL CHECK(saas.florist_settings_valid(config)),
  version bigint NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),
  updated_at timestamptz NOT NULL CHECK(isfinite(updated_at))
);
CREATE TABLE IF NOT EXISTS saas.florist_bookings(
  store_id uuid NOT NULL REFERENCES saas.stores(id) ON DELETE CASCADE,
  operation_id uuid NOT NULL,
  session_id uuid,
  order_id uuid,
  delivery_date date NOT NULL CHECK(isfinite(delivery_date)),
  starts_at time without time zone NOT NULL,
  ends_at time without time zone NOT NULL,
  snapshot jsonb NOT NULL CHECK(saas.florist_delivery_valid(snapshot)),
  status text NOT NULL CHECK(status IN('held','booked','released')),
  booked_at timestamptz NOT NULL CHECK(isfinite(booked_at)),
  PRIMARY KEY(store_id,operation_id),
  UNIQUE(store_id,session_id),
  UNIQUE(store_id,order_id),
  FOREIGN KEY(store_id,session_id) REFERENCES saas.storefront_hosted_checkout_sessions(store_id,id)
    ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY(store_id,order_id) REFERENCES saas.orders(store_id,id)
    ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  CHECK(starts_at<ends_at),
  CHECK((status<>'held' OR (session_id IS NOT NULL AND order_id IS NULL))
    AND (status<>'booked' OR order_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS florist_bookings_active_day ON saas.florist_bookings(store_id,delivery_date,starts_at,ends_at)
  WHERE status IN('held','booked');

CREATE TABLE IF NOT EXISTS saas.florist_checkout_routine_backup(
  signature text PRIMARY KEY,
  original_definition text NOT NULL,
  installed_definition text NOT NULL
);
ALTER TABLE saas.florist_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE saas.florist_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE saas.florist_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE saas.florist_bookings FORCE ROW LEVEL SECURITY;
ALTER TABLE saas.florist_checkout_routine_backup ENABLE ROW LEVEL SECURITY;
ALTER TABLE saas.florist_checkout_routine_backup FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS florist_settings_owner ON saas.florist_settings;
CREATE POLICY florist_settings_owner ON saas.florist_settings TO celebix_saas_owner USING(true) WITH CHECK(true);
DROP POLICY IF EXISTS florist_bookings_owner ON saas.florist_bookings;
CREATE POLICY florist_bookings_owner ON saas.florist_bookings TO celebix_saas_owner USING(true) WITH CHECK(true);
DROP POLICY IF EXISTS florist_checkout_routine_backup_owner ON saas.florist_checkout_routine_backup;
CREATE POLICY florist_checkout_routine_backup_owner ON saas.florist_checkout_routine_backup TO celebix_saas_owner USING(true) WITH CHECK(true);
REVOKE ALL ON saas.florist_settings,saas.florist_bookings,saas.florist_checkout_routine_backup FROM PUBLIC,
  celebix_saas_identity,celebix_saas_app,celebix_saas_workflow,celebix_saas_host_resolver,
  celebix_saas_bootstrap,celebix_saas_observability,celebix_saas_migrator;

CREATE OR REPLACE FUNCTION saas.merchant_florist_settings_get(
  p_store_id uuid,p_principal_id uuid,p_membership_id uuid,p_plan_id uuid,p_plan_code text,p_plan_version bigint,p_now timestamptz
) RETURNS TABLE(outcome text,result_payload jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,saas AS $function$
DECLARE result jsonb;
BEGIN
  IF saas.merchant_action_authority_error(p_store_id,p_principal_id,p_membership_id,p_plan_id,p_plan_code,p_plan_version,p_now,
      'catalog','catalog_admin.read') IS NOT NULL
  THEN RETURN QUERY SELECT 'forbidden',NULL::jsonb; RETURN; END IF;
  SELECT config||jsonb_build_object('version',version) INTO result FROM saas.florist_settings WHERE store_id=p_store_id;
  RETURN QUERY SELECT 'found',coalesce(result,
    '{"enabled":false,"orderDays":7,"sameDayCutoff":"14:00","windows":[{"start":"09:00","end":"13:00","capacity":10},{"start":"13:00","end":"18:00","capacity":10}],"version":0}'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION saas.merchant_florist_settings_save(
  p_store_id uuid,p_principal_id uuid,p_membership_id uuid,p_plan_id uuid,p_plan_code text,p_plan_version bigint,p_now timestamptz,
  p_expected_version bigint,p_settings jsonb
) RETURNS TABLE(outcome text,result_payload jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,saas AS $function$
DECLARE saved saas.florist_settings%ROWTYPE;
BEGIN
  IF saas.merchant_action_authority_error(p_store_id,p_principal_id,p_membership_id,p_plan_id,p_plan_code,p_plan_version,p_now,
      'catalog','catalog_admin.manage') IS NOT NULL
  THEN RETURN QUERY SELECT 'forbidden',NULL::jsonb; RETURN; END IF;
  IF p_expected_version IS NULL OR p_expected_version NOT BETWEEN 0 AND 9007199254740990
    OR p_now IS NULL OR NOT isfinite(p_now) OR NOT saas.florist_settings_valid(p_settings)
  THEN RETURN QUERY SELECT 'invalid_input',NULL::jsonb; RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('saas.florist.settings:'||p_store_id::text,0));
  SELECT * INTO saved FROM saas.florist_settings WHERE store_id=p_store_id;
  IF saved.version=p_expected_version+1 AND saved.config=p_settings THEN
    RETURN QUERY SELECT 'updated',saved.config||jsonb_build_object('version',saved.version); RETURN;
  END IF;
  IF coalesce(saved.version,0)<>p_expected_version THEN
    RETURN QUERY SELECT 'version_conflict',NULL::jsonb; RETURN;
  END IF;
  INSERT INTO saas.florist_settings(store_id,config,version,updated_at)
  VALUES(p_store_id,p_settings,p_expected_version+1,p_now)
  ON CONFLICT(store_id) DO UPDATE SET config=EXCLUDED.config,version=EXCLUDED.version,
    updated_at=greatest(saas.florist_settings.updated_at,EXCLUDED.updated_at)
  RETURNING * INTO saved;
  RETURN QUERY SELECT 'updated',saved.config||jsonb_build_object('version',saved.version);
END $function$;

CREATE OR REPLACE FUNCTION saas.florist_slot_status(
  p_store_id uuid,p_local_now timestamp without time zone,p_date date,p_start text,p_end text,p_capacity integer,p_cutoff text
) RETURNS text LANGUAGE sql STABLE SET search_path=pg_catalog,saas AS $function$
  SELECT CASE WHEN p_date=p_local_now::date
    AND p_local_now::time>=least(p_start::time,p_cutoff::time) THEN 'closed'
  WHEN (SELECT count(*) FROM saas.florist_bookings booking
    WHERE booking.store_id=p_store_id AND booking.delivery_date=p_date AND booking.status IN('held','booked')
      AND booking.starts_at<p_end::time AND booking.ends_at>p_start::time)>=p_capacity THEN 'full'
  ELSE 'available' END
$function$;

CREATE OR REPLACE FUNCTION saas.florist_slot_selectable(p_store_id uuid,p_now timestamptz,p_choice jsonb)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path=pg_catalog,saas AS $function$
DECLARE settings jsonb; slot jsonb; local_now timestamp; selected_date date;
BEGIN
  SELECT config INTO settings FROM saas.florist_settings WHERE store_id=p_store_id;
  IF settings->'enabled' IS DISTINCT FROM 'true'::jsonb THEN RETURN p_choice IS NULL; END IF;
  IF p_now IS NULL OR NOT isfinite(p_now) OR NOT saas.florist_delivery_valid(p_choice) THEN RETURN false; END IF;
  local_now:=p_now AT TIME ZONE 'Europe/Istanbul';
  selected_date:=(p_choice->>'date')::date;
  IF selected_date<local_now::date OR selected_date>=local_now::date+(settings->>'orderDays')::integer
  THEN RETURN false; END IF;
  SELECT value INTO slot FROM jsonb_array_elements(settings->'windows')
  WHERE value->>'start'=p_choice->>'start' AND value->>'end'=p_choice->>'end';
  RETURN FOUND AND saas.florist_slot_status(p_store_id,local_now,selected_date,slot->>'start',slot->>'end',
    (slot->>'capacity')::integer,settings->>'sameDayCutoff')='available';
END $function$;

CREATE OR REPLACE FUNCTION saas.public_florist_schedule(p_hostname text,p_now timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,saas AS $function$
DECLARE selected_store uuid; settings jsonb; local_now timestamp; result jsonb;
BEGIN
  IF p_now IS NULL OR NOT isfinite(p_now) THEN RETURN NULL; END IF;
  selected_store:=saas.storefront_public_store(p_hostname,p_now);
  IF selected_store IS NULL THEN RETURN NULL; END IF;
  SELECT config INTO settings FROM saas.florist_settings WHERE store_id=selected_store;
  IF settings->'enabled' IS DISTINCT FROM 'true'::jsonb THEN RETURN NULL; END IF;
  local_now:=p_now AT TIME ZONE 'Europe/Istanbul';
  SELECT jsonb_build_object('days',jsonb_agg(jsonb_build_object('date',to_char(days.delivery_date,'YYYY-MM-DD'),'slots',(
    SELECT jsonb_agg(jsonb_build_object('start',slot->>'start','end',slot->>'end','status',
      saas.florist_slot_status(selected_store,local_now,days.delivery_date,slot->>'start',slot->>'end',
        (slot->>'capacity')::integer,settings->>'sameDayCutoff')) ORDER BY position)
    FROM jsonb_array_elements(settings->'windows') WITH ORDINALITY AS windows(slot,position)
  )) ORDER BY days.delivery_date)) INTO result
  FROM (SELECT local_now::date+offset_days AS delivery_date
    FROM generate_series(0,(settings->>'orderDays')::integer-1) series(offset_days)) days;
  RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION saas.florist_claim_slot(
  p_store_id uuid,p_operation_id uuid,p_session_id uuid,p_order_id uuid,p_now timestamptz,p_choice jsonb
) RETURNS boolean LANGUAGE plpgsql SET search_path=pg_catalog,saas AS $function$
BEGIN
  PERFORM pg_advisory_xact_lock_shared(hashtextextended('saas.florist.settings:'||p_store_id::text,0));
  IF p_choice IS NOT NULL THEN
    IF NOT saas.florist_delivery_valid(p_choice) THEN RETURN false; END IF;
    -- A revised window can overlap prior bookings. Serialize by store and date.
    PERFORM pg_advisory_xact_lock(hashtextextended('saas.florist.day:'||p_store_id::text||':'||(p_choice->>'date'),0));
  END IF;
  IF NOT saas.florist_slot_selectable(p_store_id,p_now,p_choice) THEN RETURN false; END IF;
  IF p_choice IS NULL THEN RETURN true; END IF;
  INSERT INTO saas.florist_bookings(
    store_id,operation_id,session_id,order_id,delivery_date,starts_at,ends_at,snapshot,status,booked_at
  ) VALUES(
    p_store_id,p_operation_id,p_session_id,p_order_id,(p_choice->>'date')::date,(p_choice->>'start')::time,
    (p_choice->>'end')::time,p_choice,CASE WHEN p_session_id IS NULL THEN 'booked' ELSE 'held' END,p_now
  );
  RETURN true;
END $function$;

CREATE OR REPLACE FUNCTION saas.florist_hosted_checkout_terminal()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,saas AS $function$
BEGIN
  -- An unknown provider result retains the booking until reconciliation.
  UPDATE saas.florist_bookings
  SET status=CASE WHEN NEW.status='captured' THEN 'booked' ELSE 'released' END,
    order_id=CASE WHEN NEW.status='captured' THEN NEW.order_id END
  WHERE store_id=NEW.store_id AND session_id=NEW.id AND status='held';
  RETURN NEW;
END $function$;
CREATE OR REPLACE TRIGGER florist_hosted_checkout_terminal
  AFTER UPDATE OF status ON saas.storefront_hosted_checkout_sessions
  FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN('captured','expired','failed','cancelled','stock_conflict'))
  EXECUTE FUNCTION saas.florist_hosted_checkout_terminal();

CREATE OR REPLACE FUNCTION saas.florist_cancelled_order_release()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,saas AS $function$
BEGIN
  UPDATE saas.florist_bookings SET status='released'
  WHERE store_id=NEW.store_id AND order_id=NEW.id AND status='booked';
  RETURN NEW;
END $function$;
CREATE OR REPLACE TRIGGER florist_cancelled_order_release
  AFTER UPDATE OF status ON saas.orders
  FOR EACH ROW WHEN (NEW.status='cancelled' AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION saas.florist_cancelled_order_release();

CREATE OR REPLACE FUNCTION saas.merchant_florist_order_get(
  p_store_id uuid,p_principal_id uuid,p_membership_id uuid,p_plan_id uuid,p_plan_code text,p_plan_version bigint,p_now timestamptz,p_order_id uuid
) RETURNS TABLE(outcome text,result_payload jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,saas AS $function$
DECLARE result jsonb;
BEGIN
  IF saas.merchant_action_authority_error(p_store_id,p_principal_id,p_membership_id,p_plan_id,p_plan_code,p_plan_version,p_now,
      'orders','orders.read') IS NOT NULL
  THEN RETURN QUERY SELECT 'forbidden',NULL::jsonb; RETURN; END IF;
  SELECT snapshot INTO result FROM saas.florist_bookings WHERE store_id=p_store_id AND order_id=p_order_id;
  RETURN QUERY SELECT CASE WHEN result IS NULL THEN 'not_found' ELSE 'found' END,result;
END $function$;

-- Extend the currently installed engines without replacing unrelated validation,
-- pricing, promotion, loyalty, customer, receipt or callback implementations.
DO $patch$
DECLARE
  patch record;
  definition text;
  updated text;
  prior saas.florist_checkout_routine_backup%ROWTYPE;
  validator constant text:='saas.storefront_delivery_valid(jsonb)';
BEGIN
  FOR patch IN SELECT * FROM (VALUES
    (validator,
      $anchor$  SELECT p_delivery IS NOT NULL$anchor$,
      $new$  SELECT CASE WHEN jsonb_typeof(p_delivery)='object'
    THEN (NOT p_delivery ? 'florist' OR saas.florist_delivery_valid(p_delivery->'florist'))
      AND saas.storefront_delivery_valid_without_florist(p_delivery-'florist')
    ELSE false END
$new$),
    ('saas.public_storefront_checkout_prepare_quote_v4(text,timestamptz,text,jsonb,bigint,jsonb,uuid,jsonb,jsonb)',
      $anchor$ SELECT *INTO prepared FROM saas.storefront_hosted_checkout_customer_prepare_v2(scope.store_id,p_now,'[]'::jsonb,p_delivery,gen_random_uuid(),false);$anchor$,
      $new$ IF NOT saas.florist_slot_selectable(scope.store_id,p_now,p_delivery->'florist')
 THEN RETURN QUERY SELECT 'delivery_unavailable',NULL::jsonb; RETURN; END IF;
 SELECT *INTO prepared FROM saas.storefront_hosted_checkout_customer_prepare_v2(scope.store_id,p_now,'[]'::jsonb,p_delivery,gen_random_uuid(),false);$new$),
    ('saas.public_checkout_complete_v2(text,timestamptz,text,jsonb,jsonb,uuid,text,bigint,jsonb,text,uuid,uuid,uuid,uuid,uuid,text,text,timestamptz,uuid,text,text,timestamptz,text[])',
      $anchor$  INSERT INTO saas.orders(id,store_id,order_number,source,customer_name,customer_email,customer_phone,currency,$anchor$,
      $new$  IF NOT saas.florist_claim_slot(v_store_id,p_operation_id,NULL,p_order_id,p_now,p_delivery->'florist') THEN
    v_rollback_outcome:='delivery_unavailable';
    RAISE EXCEPTION USING ERRCODE='P6F01',MESSAGE='FLORIST_DELIVERY_UNAVAILABLE';
  END IF;
  INSERT INTO saas.orders(id,store_id,order_number,source,customer_name,customer_email,customer_phone,currency,$new$),
    ('saas.storefront_hosted_checkout_authority_projection(text,timestamptz,text,jsonb,bigint,jsonb,uuid)',
      $anchor$'delivery',p_delivery,'items'$anchor$,
      $new$'delivery',p_delivery-'florist','items'$new$),
    ('saas.public_storefront_hosted_checkout_begin_v2(text,timestamptz,text,jsonb,bigint,jsonb,uuid,text,uuid,text,uuid,text,uuid,uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,text,jsonb,jsonb,text)',
      $anchor$    INSERT INTO saas.storefront_hosted_checkout_sessions($anchor$,
      $new$    IF NOT saas.florist_claim_slot(v_store_id,p_operation_id,p_session_id,NULL,p_now,p_delivery->'florist') THEN
      RAISE EXCEPTION USING ERRCODE='P6F01',MESSAGE='FLORIST_DELIVERY_UNAVAILABLE';
    END IF;
    INSERT INTO saas.storefront_hosted_checkout_sessions($new$)
  ) AS patches(signature,anchor,replacement) LOOP
    definition:=pg_get_functiondef(patch.signature::regprocedure);
    SELECT * INTO prior FROM saas.florist_checkout_routine_backup WHERE signature=patch.signature;
    IF FOUND THEN
      IF prior.installed_definition IS DISTINCT FROM definition THEN
        RAISE EXCEPTION 'FLORIST_INSTALLED_ROUTINE_DRIFT: %',patch.signature;
      END IF;
      CONTINUE;
    END IF;
    IF length(definition)-length(replace(definition,patch.anchor,''))<>length(patch.anchor) THEN
      RAISE EXCEPTION 'FLORIST_PREDECESSOR_ANCHOR_MISMATCH: %',patch.signature;
    END IF;
    IF patch.signature=validator THEN
      EXECUTE replace(definition,'CREATE OR REPLACE FUNCTION saas.storefront_delivery_valid(',
        'CREATE FUNCTION saas.storefront_delivery_valid_without_florist(');
      updated:=left(definition,strpos(definition,patch.anchor)-1)||patch.replacement||
        substring(definition FROM strpos(definition,patch.anchor)+strpos(substring(definition FROM strpos(definition,patch.anchor)),'$function$')-1);
    ELSE
      updated:=replace(definition,patch.anchor,patch.replacement);
    END IF;
    IF patch.signature LIKE 'saas.public_storefront_hosted_checkout_begin_v2(%' THEN
      IF length(updated)-length(replace(updated,
        $anchor$  EXCEPTION WHEN unique_violation OR check_violation OR foreign_key_violation$anchor$,''))
        <>length($anchor$  EXCEPTION WHEN unique_violation OR check_violation OR foreign_key_violation$anchor$)
      THEN RAISE EXCEPTION 'FLORIST_HOSTED_EXCEPTION_ANCHOR_MISMATCH'; END IF;
      updated:=replace(updated,$anchor$  EXCEPTION WHEN unique_violation OR check_violation OR foreign_key_violation$anchor$,
        $new$  EXCEPTION WHEN SQLSTATE 'P6F01' THEN
    RETURN QUERY SELECT 'delivery_unavailable',NULL::jsonb; RETURN;
  WHEN unique_violation OR check_violation OR foreign_key_violation$new$);
    END IF;
    EXECUTE updated;
    INSERT INTO saas.florist_checkout_routine_backup
    VALUES(patch.signature,definition,pg_get_functiondef(patch.signature::regprocedure));
  END LOOP;
END $patch$;

REVOKE ALL ON FUNCTION saas.storefront_delivery_valid_without_florist(jsonb),saas.florist_time_valid(jsonb),
  saas.florist_settings_valid(jsonb),saas.florist_delivery_valid(jsonb),saas.florist_slot_selectable(uuid,timestamptz,jsonb),
  saas.florist_slot_status(uuid,timestamp,date,text,text,integer,text),saas.florist_claim_slot(uuid,uuid,uuid,uuid,timestamptz,jsonb),
  saas.florist_hosted_checkout_terminal(),saas.florist_cancelled_order_release(),
  saas.public_florist_schedule(text,timestamptz),saas.merchant_florist_settings_get(uuid,uuid,uuid,uuid,text,bigint,timestamptz),
  saas.merchant_florist_settings_save(uuid,uuid,uuid,uuid,text,bigint,timestamptz,bigint,jsonb),
  saas.merchant_florist_order_get(uuid,uuid,uuid,uuid,text,bigint,timestamptz,uuid)
FROM PUBLIC,celebix_saas_identity,celebix_saas_app,celebix_saas_workflow,celebix_saas_host_resolver,
  celebix_saas_bootstrap,celebix_saas_observability,celebix_saas_migrator;
GRANT EXECUTE ON FUNCTION saas.public_florist_schedule(text,timestamptz) TO celebix_saas_host_resolver;
GRANT EXECUTE ON FUNCTION saas.merchant_florist_settings_get(uuid,uuid,uuid,uuid,text,bigint,timestamptz),
  saas.merchant_florist_settings_save(uuid,uuid,uuid,uuid,text,bigint,timestamptz,bigint,jsonb),
  saas.merchant_florist_order_get(uuid,uuid,uuid,uuid,text,bigint,timestamptz,uuid) TO celebix_saas_app;
COMMIT;
