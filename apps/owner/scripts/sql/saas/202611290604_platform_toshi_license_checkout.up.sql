BEGIN;
SET LOCAL ROLE celebix_saas_owner;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(hashtextextended('saas.platform-toshi-license-checkout.release604', 0));

CREATE TABLE saas.platform_toshi_license_orders (
  id uuid PRIMARY KEY,
  operation_id uuid NOT NULL UNIQUE,
  session_digest text NOT NULL UNIQUE CHECK (session_digest ~ '^[a-f0-9]{64}$'),
  ip_digest text NOT NULL CHECK (ip_digest ~ '^[a-f0-9]{64}$'),
  offer_id text NOT NULL,
  offer_name text NOT NULL,
  term text NOT NULL CHECK (term = 'annual'),
  net_cents bigint NOT NULL CHECK (net_cents > 0),
  vat_bps integer NOT NULL CHECK (vat_bps = 2000),
  vat_cents bigint NOT NULL CHECK (vat_cents = round(net_cents::numeric * vat_bps / 10000)),
  total_cents bigint NOT NULL CHECK (total_cents = net_cents + vat_cents),
  currency text NOT NULL CHECK (currency = 'TRY'),
  status text NOT NULL CHECK (status IN ('pending','processing','failed','fulfilled')),
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at = created_at + interval '24 hours'),
  paid_at timestamptz,
  paid_attempt_id uuid,
  activation_status text CHECK (activation_status IN ('pending_manual','activated')),
  CHECK ((status = 'fulfilled') = (paid_at IS NOT NULL)),
  CHECK ((paid_at IS NULL AND paid_attempt_id IS NULL AND activation_status IS NULL)
    OR (paid_at IS NOT NULL AND paid_attempt_id IS NOT NULL AND activation_status IS NOT NULL))
);
CREATE INDEX platform_toshi_license_created604 ON saas.platform_toshi_license_orders (created_at);
CREATE INDEX platform_toshi_license_ip604 ON saas.platform_toshi_license_orders (ip_digest,created_at);

CREATE TABLE saas.platform_toshi_license_attempts (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES saas.platform_toshi_license_orders (id),
  request_digest text NOT NULL CHECK (request_digest ~ '^[a-f0-9]{64}$'),
  status text NOT NULL CHECK (status IN ('initializing','ready','pending','unknown','failed','approved','paid_review')),
  sealed_buyer jsonb NOT NULL,
  token_digest text UNIQUE CHECK (token_digest ~ '^[a-f0-9]{64}$'),
  sealed_provider jsonb,
  expires_at timestamptz,
  provider_payment_id text UNIQUE CHECK (provider_payment_id ~ '^[1-9][0-9]{0,63}$'),
  charged_cents bigint CHECK (charged_cents > 0),
  installment_count integer CHECK (installment_count IN (1,2,3,6,9,12)),
  provider_items jsonb,
  code text,
  created_at timestamptz NOT NULL,
  UNIQUE (order_id,id)
);

CREATE UNIQUE INDEX platform_toshi_license_one_open604 ON saas.platform_toshi_license_attempts (order_id)
  WHERE status IN ('initializing','ready','pending','unknown');
ALTER TABLE saas.platform_toshi_license_orders ADD CONSTRAINT platform_toshi_license_paid_attempt604
  FOREIGN KEY (id,paid_attempt_id) REFERENCES saas.platform_toshi_license_attempts (order_id,id);

CREATE TABLE saas.platform_toshi_license_payment_proofs (
  attempt_id uuid NOT NULL REFERENCES saas.platform_toshi_license_attempts(id),
  proof_digest text NOT NULL CHECK (proof_digest ~ '^[a-f0-9]{64}$'),
  payload jsonb NOT NULL CHECK (pg_column_size(payload) <= 16384),
  created_at timestamptz NOT NULL,
  PRIMARY KEY (attempt_id,proof_digest)
);
CREATE TRIGGER platform_toshi_license_proof_immutable604 BEFORE UPDATE OR DELETE
  ON saas.platform_toshi_license_payment_proofs FOR EACH ROW EXECUTE FUNCTION saas.platform_append_only();

DO $security$
DECLARE
  target text;
BEGIN
  FOREACH target IN ARRAY ARRAY['platform_toshi_license_orders','platform_toshi_license_attempts','platform_toshi_license_payment_proofs']
  LOOP
    EXECUTE format('ALTER TABLE saas.%I ENABLE ROW LEVEL SECURITY', target);
    EXECUTE format('ALTER TABLE saas.%I FORCE ROW LEVEL SECURITY', target);
    EXECUTE format('CREATE POLICY license_owner604 ON saas.%I TO celebix_saas_owner USING (true) WITH CHECK (true)', target);
    EXECUTE format('REVOKE ALL ON saas.%I FROM PUBLIC,celebix_saas_app,celebix_saas_platform_operator', target);
  END LOOP;
END
$security$;

CREATE FUNCTION saas.platform_toshi_license_projection604(p_order uuid,p_attempt uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = pg_catalog,saas AS $projection$
  SELECT jsonb_build_object(
    'order',jsonb_build_object('orderId',o.id,'storeId',NULL,'storeName','Celebix','kind','toshi_license',
      'offerId',o.offer_id,'offerName',o.offer_name,'term',o.term,'netCents',o.net_cents,'vatBps',o.vat_bps,
      'vatCents',o.vat_cents,'totalCents',o.total_cents,'currency',o.currency,'status',o.status,
      'expiresAt',saas.merchant_admin_timestamp(o.expires_at)),
    'attempt',(SELECT jsonb_build_object(
      'attemptId',a.id,'status',a.status,'requestDigest',a.request_digest,'sealedBuyer',a.sealed_buyer,
      'tokenDigest',a.token_digest,'sealedProvider',a.sealed_provider,'allowInstallments',true,
      'expiresAt',CASE WHEN a.expires_at IS NOT NULL THEN saas.merchant_admin_timestamp(a.expires_at) END)
      FROM saas.platform_toshi_license_attempts a
      WHERE a.order_id=o.id AND (p_attempt IS NULL OR a.id=p_attempt)
      ORDER BY (a.id=o.paid_attempt_id) DESC NULLS LAST, a.created_at DESC, a.id LIMIT 1))
  FROM saas.platform_toshi_license_orders o WHERE o.id=p_order
$projection$;

CREATE FUNCTION saas.platform_toshi_license_checkout(p_action text,p_args jsonb)
RETURNS TABLE(outcome text,result_payload jsonb)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog,saas AS $checkout$
DECLARE
  moment timestamptz := date_trunc('milliseconds',clock_timestamp());
  o saas.platform_toshi_license_orders;
  a saas.platform_toshi_license_attempts;
  token text;
  state text;
  payment_id text;
  items jsonb;
  prior jsonb;
  charged bigint;
  installments integer;
  provider_expiry timestamptz;
  proof jsonb;
  reply text;
BEGIN
  IF p_args IS NULL OR jsonb_typeof(p_args)<>'object' OR pg_column_size(p_args)>131072
    OR p_action IS NULL OR p_action NOT IN ('license_create','read','begin','initialized','lookup','finish')
    OR EXISTS (SELECT 1 FROM jsonb_each(p_args) field WHERE field.value='null'::jsonb
      AND NOT (p_action='finish' AND field.key IN ('paymentId','fraudStatus')))
  THEN RETURN QUERY SELECT 'invalid_input',NULL::jsonb; RETURN; END IF;

  IF p_action='license_create' THEN
    IF saas.catalog_onboarding_json_exact(p_args,ARRAY['operationId','sessionDigest','ipDigest'],ARRAY[]::text[]) IS DISTINCT FROM true
      OR jsonb_typeof(p_args->'sessionDigest')<>'string' OR jsonb_typeof(p_args->'ipDigest')<>'string'
      OR p_args->>'sessionDigest' !~ '^[a-f0-9]{64}$' OR p_args->>'ipDigest' !~ '^[a-f0-9]{64}$'
    THEN RETURN QUERY SELECT 'invalid_input',NULL::jsonb; RETURN; END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended('saas.platform-toshi-license-checkout.quota604', 0));
    SELECT * INTO o FROM saas.platform_toshi_license_orders WHERE operation_id=(p_args->>'operationId')::uuid;
    IF FOUND THEN
      IF o.session_digest<>p_args->>'sessionDigest' OR o.expires_at<=moment
      THEN RETURN QUERY SELECT 'operation_mismatch',NULL::jsonb;
      ELSE RETURN QUERY SELECT 'operation_replayed',saas.platform_toshi_license_projection604(o.id); END IF;
      RETURN;
    END IF;
    IF EXISTS (SELECT 1 FROM saas.platform_toshi_license_orders WHERE session_digest=p_args->>'sessionDigest')
    THEN RETURN QUERY SELECT 'operation_mismatch',NULL::jsonb; RETURN; END IF;
    IF (SELECT count(*) FROM saas.platform_toshi_license_orders WHERE created_at>moment-interval '1 hour')>=300
      OR (SELECT count(*) FROM saas.platform_toshi_license_orders
          WHERE ip_digest=p_args->>'ipDigest' AND created_at>moment-interval '15 minutes')>=30
    THEN RETURN QUERY SELECT 'rate_limited',NULL::jsonb; RETURN; END IF;

    INSERT INTO saas.platform_toshi_license_orders
      (id,operation_id,session_digest,ip_digest,offer_id,offer_name,term,net_cents,vat_bps,vat_cents,total_cents,currency,status,created_at,expires_at)
    VALUES (gen_random_uuid(),(p_args->>'operationId')::uuid,p_args->>'sessionDigest',p_args->>'ipDigest',
      'toshi-annual-license','Toshi Kullanım Bedeli','annual',19203690,2000,3840738,23044428,'TRY','pending',moment,moment+interval '24 hours')
    RETURNING * INTO o;
    RETURN QUERY SELECT 'created',saas.platform_toshi_license_projection604(o.id);
    RETURN;
  END IF;

  IF p_action='lookup' THEN
    IF saas.catalog_onboarding_json_exact(p_args,ARRAY['attemptId'],ARRAY[]::text[]) IS DISTINCT FROM true
    THEN RETURN QUERY SELECT 'invalid_input',NULL::jsonb; RETURN; END IF;
    SELECT * INTO a FROM saas.platform_toshi_license_attempts WHERE id=(p_args->>'attemptId')::uuid;
    IF NOT FOUND THEN RETURN QUERY SELECT 'not_found',NULL::jsonb;
    ELSE RETURN QUERY SELECT 'found',saas.platform_toshi_license_projection604(a.order_id,a.id); END IF;
    RETURN;
  END IF;

  IF p_action IN ('read','begin') THEN
    IF (p_action='read' AND saas.catalog_onboarding_json_exact(p_args,ARRAY['orderId','sessionDigest'],ARRAY[]::text[]) IS DISTINCT FROM true)
      OR (p_action='begin' AND saas.catalog_onboarding_json_exact(p_args,
        ARRAY['orderId','sessionDigest','attemptId','requestDigest','sealedBuyer'],ARRAY['allowInstallments','allowToshiInstallments']) IS DISTINCT FROM true)
      OR (p_args ? 'allowInstallments' AND jsonb_typeof(p_args->'allowInstallments')<>'boolean')
      OR (p_args ? 'allowToshiInstallments' AND jsonb_typeof(p_args->'allowToshiInstallments')<>'boolean')
    THEN RETURN QUERY SELECT 'invalid_input',NULL::jsonb; RETURN; END IF;
    SELECT * INTO o FROM saas.platform_toshi_license_orders
      WHERE id=(p_args->>'orderId')::uuid AND session_digest=p_args->>'sessionDigest' AND expires_at>moment;
    IF NOT FOUND THEN RETURN QUERY SELECT 'not_found',NULL::jsonb; RETURN; END IF;
    IF p_action='read' THEN RETURN QUERY SELECT 'found',saas.platform_toshi_license_projection604(o.id); RETURN; END IF;

    IF p_args->>'requestDigest' !~ '^[a-f0-9]{64}$' OR saas.platform_checkout_seal_valid281(p_args->'sealedBuyer') IS DISTINCT FROM true
    THEN RETURN QUERY SELECT 'invalid_input',NULL::jsonb; RETURN; END IF;
    SELECT * INTO o FROM saas.platform_toshi_license_orders WHERE id=o.id FOR UPDATE;
    IF o.status='fulfilled' THEN RETURN QUERY SELECT 'already_completed',saas.platform_toshi_license_projection604(o.id); RETURN; END IF;
    SELECT * INTO a FROM saas.platform_toshi_license_attempts WHERE id=(p_args->>'attemptId')::uuid;
    IF FOUND THEN
      IF a.order_id<>o.id OR a.request_digest<>p_args->>'requestDigest'
      THEN RETURN QUERY SELECT 'operation_mismatch',NULL::jsonb;
      ELSE RETURN QUERY SELECT 'attempt_replayed',saas.platform_toshi_license_projection604(o.id,a.id); END IF;
      RETURN;
    END IF;
    SELECT * INTO a FROM saas.platform_toshi_license_attempts
      WHERE order_id=o.id AND status IN ('initializing','ready','pending','unknown');
    IF FOUND THEN RETURN QUERY SELECT 'attempt_in_progress',saas.platform_toshi_license_projection604(o.id,a.id); RETURN; END IF;
    IF (SELECT count(*) FROM saas.platform_toshi_license_attempts
        WHERE order_id=o.id AND created_at>moment-interval '15 minutes')>=5
    THEN RETURN QUERY SELECT 'rate_limited',saas.platform_toshi_license_projection604(o.id); RETURN; END IF;

    INSERT INTO saas.platform_toshi_license_attempts (id,order_id,request_digest,status,sealed_buyer,created_at)
    VALUES ((p_args->>'attemptId')::uuid,o.id,p_args->>'requestDigest','initializing',p_args->'sealedBuyer',moment)
    RETURNING * INTO a;
    UPDATE saas.platform_toshi_license_orders SET status='processing' WHERE id=o.id;
    RETURN QUERY SELECT 'initialization_claimed',saas.platform_toshi_license_projection604(o.id,a.id);
    RETURN;
  END IF;

  SELECT * INTO o FROM saas.platform_toshi_license_orders WHERE id=(p_args->>'orderId')::uuid FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'not_found',NULL::jsonb; RETURN; END IF;
  SELECT * INTO a FROM saas.platform_toshi_license_attempts WHERE id=(p_args->>'attemptId')::uuid AND order_id=o.id FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'not_found',NULL::jsonb; RETURN; END IF;
  state := p_args->>'status';
  token := p_args->>'tokenDigest';

  IF p_action='initialized' THEN
    IF saas.catalog_onboarding_json_exact(p_args,ARRAY['orderId','attemptId','requestDigest','status'],
       ARRAY['tokenDigest','sealedProvider','expiresAt','code']) IS DISTINCT FROM true
      OR state NOT IN ('ready','failed','unknown')
      OR p_args->>'requestDigest' !~ '^[a-f0-9]{64}$'
      OR (p_args ? 'code' AND (state='ready' OR p_args->>'code' NOT IN
        ('provider_unavailable','provider_rejected','invalid_request','provider_amount_limit')))
    THEN RETURN QUERY SELECT 'invalid_input',NULL::jsonb; RETURN; END IF;
    IF a.request_digest<>p_args->>'requestDigest' THEN RETURN QUERY SELECT 'operation_mismatch',NULL::jsonb; RETURN; END IF;
    IF o.status='fulfilled' AND a.id<>o.paid_attempt_id
    THEN RETURN QUERY SELECT 'already_completed',NULL::jsonb; RETURN; END IF;
    IF state='ready' THEN
      provider_expiry := (p_args->>'expiresAt')::timestamptz;
      IF token IS NULL OR token !~ '^[a-f0-9]{64}$' OR provider_expiry IS NULL OR NOT isfinite(provider_expiry)
        OR provider_expiry<=moment OR provider_expiry>moment+interval '1 hour'
        OR saas.platform_checkout_seal_valid281(p_args->'sealedProvider') IS DISTINCT FROM true
      THEN RETURN QUERY SELECT 'invalid_input',NULL::jsonb; RETURN; END IF;
    ELSIF p_args ?| ARRAY['tokenDigest','sealedProvider','expiresAt'] THEN
      RETURN QUERY SELECT 'invalid_input',NULL::jsonb; RETURN;
    END IF;
    IF a.status<>'initializing' THEN
      IF (a.status=state AND a.token_digest IS NOT DISTINCT FROM token)
        OR (a.status IN ('approved','paid_review','pending') AND (token IS NULL OR a.token_digest=token))
      THEN RETURN QUERY SELECT 'operation_replayed',saas.platform_toshi_license_projection604(o.id,a.id);
      ELSE RETURN QUERY SELECT 'operation_mismatch',NULL::jsonb; END IF;
      RETURN;
    END IF;
    UPDATE saas.platform_toshi_license_attempts
      SET status=state,token_digest=token,sealed_provider=p_args->'sealedProvider',expires_at=provider_expiry,code=p_args->>'code'
      WHERE id=a.id;
    IF state='failed' AND o.status<>'fulfilled' THEN UPDATE saas.platform_toshi_license_orders SET status='failed' WHERE id=o.id; END IF;
    RETURN QUERY SELECT 'initialized',saas.platform_toshi_license_projection604(o.id,a.id);
    RETURN;
  END IF;

  -- The owner gateway verifies the payment signature before submitting this proof.
  IF saas.catalog_onboarding_json_exact(p_args,
      ARRAY['orderId','attemptId','tokenDigest','status','paymentId','conversationId','basketId','priceCents','paidPriceCents',
        'currency','fraudStatus','proofDigest','itemTransactions'],ARRAY['sealedProvider','installmentCount']) IS DISTINCT FROM true
    OR state NOT IN ('approved','pending','failed') OR token !~ '^[a-f0-9]{64}$' OR p_args->>'proofDigest' !~ '^[a-f0-9]{64}$'
    OR p_args->>'basketId'<>o.id::text OR p_args->>'conversationId'<>a.id::text OR p_args->>'currency'<>o.currency
    OR jsonb_typeof(p_args->'priceCents')<>'number' OR p_args->>'priceCents' !~ '^[1-9][0-9]{0,14}$'
    OR (p_args->>'priceCents')::bigint<>o.total_cents
    OR jsonb_typeof(p_args->'paidPriceCents')<>'number' OR p_args->>'paidPriceCents' !~ '^[1-9][0-9]{0,14}$'
    OR (p_args ? 'installmentCount' AND (jsonb_typeof(p_args->'installmentCount')<>'number'
      OR p_args->>'installmentCount' !~ '^(1|2|3|6|9|12)$'))
    OR jsonb_typeof(p_args->'itemTransactions')<>'array'
  THEN RETURN QUERY SELECT 'payment_mismatch',NULL::jsonb; RETURN; END IF;

  charged := (p_args->>'paidPriceCents')::bigint;
  installments := coalesce((p_args->>'installmentCount')::integer,1);
  payment_id := p_args->>'paymentId';
  items := p_args->'itemTransactions';
  IF charged<o.total_cents OR (installments=1 AND charged<>o.total_cents)
    OR (state='failed' AND (payment_id IS NOT NULL OR p_args->'fraudStatus'<>'-1'::jsonb
      OR items<>'[]'::jsonb OR installments<>1))
    OR (state<>'failed' AND (payment_id IS NULL OR jsonb_typeof(p_args->'paymentId')<>'string' OR payment_id !~ '^[1-9][0-9]{0,63}$'
      OR p_args->'fraudStatus'<>CASE WHEN state='approved' THEN '1'::jsonb ELSE '0'::jsonb END
      OR jsonb_array_length(items)<>1))
  THEN RETURN QUERY SELECT 'payment_mismatch',NULL::jsonb; RETURN; END IF;

  IF state<>'failed' AND (
    saas.catalog_onboarding_json_exact(items->0,ARRAY['itemId','transactionId','priceCents','paidPriceCents'],ARRAY[]::text[]) IS DISTINCT FROM true
    OR items->0->>'itemId'<>o.id::text OR jsonb_typeof(items->0->'transactionId')<>'string'
    OR items->0->>'transactionId' !~ '^[1-9][0-9]{0,63}$' OR items->0->'priceCents' IS DISTINCT FROM p_args->'priceCents'
    OR items->0->'paidPriceCents' IS DISTINCT FROM p_args->'paidPriceCents')
  THEN RETURN QUERY SELECT 'payment_mismatch',NULL::jsonb; RETURN; END IF;

  IF (a.token_digest IS NOT NULL AND a.token_digest<>token)
    OR (a.token_digest IS NULL AND (a.status NOT IN ('initializing','unknown')
      OR saas.platform_checkout_seal_valid281(p_args->'sealedProvider') IS DISTINCT FROM true))
  THEN RETURN QUERY SELECT 'payment_mismatch',NULL::jsonb; RETURN; END IF;

  proof := p_args-'sealedProvider';
  SELECT payload INTO prior FROM saas.platform_toshi_license_payment_proofs
    WHERE attempt_id=a.id AND proof_digest=p_args->>'proofDigest';
  IF FOUND THEN
    IF prior IS DISTINCT FROM proof THEN RETURN QUERY SELECT 'operation_mismatch',NULL::jsonb;
    ELSE RETURN QUERY SELECT 'operation_replayed',saas.platform_toshi_license_projection604(o.id,a.id); END IF;
    RETURN;
  END IF;
  IF a.status IN ('approved','paid_review') THEN
    IF state='approved' AND a.provider_payment_id=payment_id AND a.provider_items=items AND a.installment_count=installments
    THEN RETURN QUERY SELECT 'operation_replayed',saas.platform_toshi_license_projection604(o.id,a.id);
    ELSE RETURN QUERY SELECT 'operation_mismatch',NULL::jsonb; END IF;
    RETURN;
  END IF;
  IF payment_id IS NOT NULL AND a.provider_payment_id IS NOT NULL
    AND (a.provider_payment_id<>payment_id OR a.charged_cents<>charged OR a.installment_count<>installments OR a.provider_items<>items)
  THEN RETURN QUERY SELECT 'operation_mismatch',NULL::jsonb; RETURN; END IF;
  IF payment_id IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('saas.platform-toshi-license-checkout.payment604:'||payment_id,0));
    IF EXISTS (SELECT 1 FROM saas.platform_toshi_license_attempts WHERE provider_payment_id=payment_id AND id<>a.id)
    THEN RETURN QUERY SELECT 'payment_id_used',NULL::jsonb; RETURN; END IF;
  END IF;

  reply := state;
  IF state='approved' AND o.status='fulfilled' THEN
    state := 'paid_review';
    reply := 'paid_review';
  ELSIF state='approved' THEN
    UPDATE saas.platform_toshi_license_orders SET status='fulfilled',paid_at=moment,paid_attempt_id=a.id,
      activation_status='pending_manual' WHERE id=o.id;
    reply := 'fulfilled';
  ELSIF state='failed' AND o.status<>'fulfilled' AND NOT EXISTS (
    SELECT 1 FROM saas.platform_toshi_license_attempts WHERE order_id=o.id AND id<>a.id AND status IN ('initializing','ready','pending','unknown')
  ) THEN
    UPDATE saas.platform_toshi_license_orders SET status='failed' WHERE id=o.id;
  END IF;

  UPDATE saas.platform_toshi_license_attempts SET status=state,
    token_digest=coalesce(token_digest,token),sealed_provider=coalesce(sealed_provider,p_args->'sealedProvider'),
    provider_payment_id=coalesce(provider_payment_id,payment_id),charged_cents=CASE WHEN payment_id IS NULL THEN charged_cents ELSE charged END,
    installment_count=CASE WHEN payment_id IS NULL THEN installment_count ELSE installments END,
    provider_items=CASE WHEN payment_id IS NULL THEN provider_items ELSE items END
    WHERE id=a.id;
  INSERT INTO saas.platform_toshi_license_payment_proofs (attempt_id,proof_digest,payload,created_at)
    VALUES (a.id,p_args->>'proofDigest',proof,moment);
  RETURN QUERY SELECT reply,saas.platform_toshi_license_projection604(o.id,a.id);
EXCEPTION WHEN invalid_text_representation OR datetime_field_overflow OR invalid_datetime_format
  OR numeric_value_out_of_range OR check_violation OR foreign_key_violation OR unique_violation OR not_null_violation
THEN RETURN QUERY SELECT 'invalid_input',NULL::jsonb;
END
$checkout$;

REVOKE ALL ON FUNCTION saas.platform_toshi_license_projection604(uuid,uuid) FROM PUBLIC,celebix_saas_app,celebix_saas_platform_operator;
REVOKE ALL ON FUNCTION saas.platform_toshi_license_checkout(text,jsonb) FROM PUBLIC,celebix_saas_app,celebix_saas_platform_operator;
GRANT EXECUTE ON FUNCTION saas.platform_toshi_license_checkout(text,jsonb) TO celebix_saas_platform_operator;
COMMIT;
