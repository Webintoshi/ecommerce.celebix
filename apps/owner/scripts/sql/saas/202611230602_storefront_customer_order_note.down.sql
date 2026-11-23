BEGIN;
SET LOCAL ROLE celebix_saas_owner;

DROP FUNCTION saas.merchant_storefront_order_note_get(uuid,uuid,uuid,uuid,text,bigint,timestamptz,uuid);
DROP TRIGGER storefront_hosted_order_event_note ON saas.order_events;
DROP FUNCTION saas.storefront_hosted_order_event_note();
DROP FUNCTION saas.storefront_customer_order_note_value(jsonb);
DROP INDEX saas.storefront_hosted_checkout_order_note_idx;

COMMIT;
