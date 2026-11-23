BEGIN;
SET LOCAL ROLE celebix_saas_owner;

CREATE INDEX storefront_hosted_checkout_order_note_idx
  ON saas.storefront_hosted_checkout_sessions(store_id, order_id, event_id)
  WHERE delivery_snapshot ? 'note';

CREATE FUNCTION saas.storefront_customer_order_note_value(p_value jsonb)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, saas
AS $function$
  SELECT CASE
    WHEN jsonb_typeof(p_value) = 'string'
      AND note = btrim(note)
      AND octet_length(note) BETWEEN 1 AND 500
      AND replace(note, chr(10), '') !~ '[[:cntrl:]]'
      AND note !~ ('[' || chr(127) || '-' || chr(159) || ']')
    THEN note
  END
  FROM (SELECT p_value #>> '{}' AS note) AS value
$function$;

CREATE FUNCTION saas.storefront_hosted_order_event_note()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, saas
AS $function$
DECLARE
  customer_note text;
BEGIN
  SELECT saas.storefront_customer_order_note_value(session.delivery_snapshot->'note')
    INTO customer_note
    FROM saas.storefront_hosted_checkout_sessions AS session
    WHERE session.store_id = NEW.store_id AND session.order_id = NEW.order_id
      AND session.event_id = NEW.id AND session.delivery_snapshot ? 'note'
    ORDER BY session.created_at DESC, session.id
    LIMIT 1;
  IF customer_note IS NOT NULL THEN
    NEW.payload := NEW.payload || jsonb_build_object('note', customer_note);
  END IF;
  RETURN NEW;
END
$function$;

CREATE TRIGGER storefront_hosted_order_event_note
  BEFORE INSERT ON saas.order_events
  FOR EACH ROW WHEN (
    NEW.event_type = 'order_created' AND NEW.actor_membership_id IS NULL
    AND NEW.payload->>'paymentKind' = 'hosted_card'
  )
  EXECUTE FUNCTION saas.storefront_hosted_order_event_note();

CREATE FUNCTION saas.merchant_storefront_order_note_get(
  p_store_id uuid, p_principal_id uuid, p_membership_id uuid, p_plan_id uuid,
  p_plan_code text, p_plan_version bigint, p_now timestamptz, p_order_id uuid
)
RETURNS TABLE(outcome text, result_payload jsonb)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, saas
AS $function$
DECLARE
  authority_error text;
  customer_note text;
BEGIN
  authority_error := saas.merchant_action_authority_error(
    p_store_id, p_principal_id, p_membership_id, p_plan_id,
    p_plan_code, p_plan_version, p_now, 'orders', 'orders.read'
  );
  IF authority_error IS NOT NULL THEN
    RETURN QUERY SELECT authority_error, NULL::jsonb;
    RETURN;
  END IF;

  SELECT COALESCE(
    saas.storefront_customer_order_note_value(event.payload->'note'),
    (
      SELECT saas.storefront_customer_order_note_value(session.delivery_snapshot->'note')
      FROM saas.storefront_hosted_checkout_sessions AS session
      WHERE session.store_id = event.store_id AND session.order_id = event.order_id
        AND session.event_id = event.id AND session.status = 'captured'
        AND session.delivery_snapshot ? 'note'
      ORDER BY session.created_at DESC, session.id
      LIMIT 1
    )
  )
  INTO customer_note
  FROM saas.orders AS selected_order
  JOIN saas.order_events AS event
    ON event.store_id = selected_order.store_id AND event.order_id = selected_order.id
  WHERE selected_order.store_id = p_store_id AND selected_order.id = p_order_id
    AND selected_order.source = 'storefront'
    AND event.event_type = 'order_created' AND event.actor_membership_id IS NULL
  ORDER BY event.created_at, event.id
  LIMIT 1;
  IF customer_note IS NULL THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::jsonb;
  ELSE
    RETURN QUERY SELECT 'found'::text, jsonb_build_object('customerNote', customer_note);
  END IF;
END
$function$;

REVOKE ALL ON FUNCTION saas.storefront_customer_order_note_value(jsonb) FROM PUBLIC, celebix_saas_app;
REVOKE ALL ON FUNCTION saas.storefront_hosted_order_event_note() FROM PUBLIC, celebix_saas_app;
REVOKE ALL ON FUNCTION saas.merchant_storefront_order_note_get(uuid,uuid,uuid,uuid,text,bigint,timestamptz,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION saas.merchant_storefront_order_note_get(uuid,uuid,uuid,uuid,text,bigint,timestamptz,uuid) TO celebix_saas_app;

COMMIT;
