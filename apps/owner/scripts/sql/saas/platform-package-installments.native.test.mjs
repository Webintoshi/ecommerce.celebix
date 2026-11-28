import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { applyBaseline } from '../../../../../tests/saas-phase3/admin-login-security/baseline.mjs';
import { startDisposablePostgres } from '../../../../../tests/saas-phase3/merchant-signup-profile/disposable-postgres.mjs';

const directory = import.meta.dirname;
const migration = '202611280510_platform_package_installments';
const toshiMigration = '202611290603_platform_toshi_installments';
const retirement = '202611030501_toshi_test_retirement.up.sql';
const { sql, stop } = startDisposablePostgres({ database: 'platform_package_installments' });
const read = (file) => readFileSync(path.join(directory, file), 'utf8');
const literal = (value) => `'${String(value).replaceAll("'", "''")}'`;
const json = (value) => `${literal(JSON.stringify(value))}::jsonb`;
const parse = (query) => JSON.parse(sql(query));
const digest = (value) => createHash('sha256').update(value).digest('hex');
const id = (suffix) => `51000000-0000-4000-8000-${String(suffix).padStart(12, '0')}`;
const principal = id(100);
const free = '00000000-0000-4000-8000-000000000007';
const starter = '00000000-0000-4000-8000-000000000008';
const professional = '00000000-0000-4000-8000-000000000010';
const seal = JSON.stringify({ v: 1, iv: 'A'.repeat(16), tag: 'A'.repeat(22), ciphertext: 'AA' });

function machine(action, args) {
  return parse(`SET ROLE celebix_saas_platform_operator;
    SELECT to_jsonb(result) FROM saas.platform_checkout_machine(${literal(action)},${json(args)}) result`);
}

function createOrder(store, operation, kind, offerId, term) {
  const paidPlan = kind === 'toshi_credit';
  const result = parse(`SET ROLE celebix_saas_app;
    SELECT to_jsonb(result) FROM saas.platform_checkout_create(
      '${id(store)}','${principal}','${id(store + 1000)}','${paidPlan ? professional : free}',
      '${paidPlan ? 'professional' : 'free_starter'}',${paidPlan ? 2 : 3},clock_timestamp(),
      '${id(operation)}',${json({ kind, offerId, term })},'${digest(`handoff-${operation}`)}'
    ) result`);
  assert.equal(result.outcome, 'created', JSON.stringify(result));
  return result.result_payload;
}

function newAttempt(order, operation) {
  const sessionDigest = digest(`session-${operation}`);
  assert.equal(machine('redeem', {
    orderId: order.orderId,
    handoffDigest: digest(`handoff-${operation}`),
    sessionDigest,
  }).outcome, 'redeemed');

  return {
    orderId: order.orderId,
    attemptId: id(operation + 10000),
    sessionDigest,
    requestDigest: digest(`request-${operation}`),
    sealedBuyer: seal,
  };
}

function recordHostedForm(attempt) {
  const { orderId, attemptId, requestDigest } = attempt;
  const result = machine('initialized', {
    orderId, attemptId, requestDigest,
    status: 'ready',
    tokenDigest: digest(`token-${attemptId}`),
    expiresAt: sql("SELECT saas.merchant_admin_timestamp(clock_timestamp()+interval '30 minutes')"),
    sealedProvider: seal,
  });
  assert.equal(result.outcome, 'initialized');
  return result;
}

function finishProof(order, attempt, options = {}) {
  const { orderId, attemptId } = attempt;
  const number = Number(attemptId.slice(-6));
  const priceCents = options.priceCents ?? order.totalCents;
  const paidPriceCents = options.paidPriceCents ?? priceCents;
  const proof = {
    orderId, attemptId, tokenDigest: digest(`token-${attemptId}`), status: 'approved',
    paymentId: String(number), conversationId: attemptId, basketId: orderId,
    priceCents, paidPriceCents, currency: 'TRY', fraudStatus: 1,
    itemTransactions: [{
      itemId: orderId, transactionId: String(number + 100000),
      priceCents, paidPriceCents: options.itemPaidPriceCents ?? paidPriceCents,
    }],
    ...('installmentCount' in options ? { installmentCount: options.installmentCount } : {}),
  };
  return { ...proof, proofDigest: digest(JSON.stringify(proof)) };
}

function seedStore(store, planId, planCode, version) {
  sql(`SET ROLE celebix_saas_owner;
    INSERT INTO saas.stores(id,name,slug,status,locale,currency,theme_key,created_at,updated_at)
    VALUES('${id(store)}','Fixture ${store}','installment-${store}','active','tr','TRY','starter',clock_timestamp(),clock_timestamp());
    INSERT INTO saas.memberships(id,principal_id,store_id,role,status,created_at,updated_at)
    VALUES('${id(store + 1000)}','${principal}','${id(store)}','store_owner','active',clock_timestamp(),clock_timestamp());
    INSERT INTO saas.subscriptions(id,store_id,plan_id,plan_code,plan_version,status,valid_from,created_at,updated_at)
    VALUES('${id(store + 2000)}','${id(store)}','${planId}','${planCode}',${version},'active',clock_timestamp(),clock_timestamp(),clock_timestamp());`);
}

function databaseFunctionHashes() {
  return parse(`SELECT jsonb_object_agg(p.proname,encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex'))
    FROM pg_proc p WHERE p.oid IN('saas.platform_checkout_machine(text,jsonb)'::regprocedure,
    'saas.platform_checkout_machine_projection281(uuid,uuid)'::regprocedure)`);
}

try {
  applyBaseline(sql, directory);
  const predecessorFiles = readdirSync(directory).filter((file) =>
    /^\d{12}/.test(file) && Number(file.slice(8, 12)) > 227 && Number(file.slice(8, 12)) < 510
    && /(?:\.up|\.seed|\.freeze|_grants)\.sql$/.test(file));
  let retired;
  for (const file of predecessorFiles.sort((a, b) => Number(a.slice(8, 12)) - Number(b.slice(8, 12)) || a.localeCompare(b))) {
    if (file === retirement) {
      sql(`SET ROLE celebix_saas_owner;
        INSERT INTO saas.stores(id,name,slug,status,locale,currency,theme_key,created_at,updated_at)
        VALUES('${id(9)}','Historical fixture','retired-toshi-test','active','tr','TRY','starter',clock_timestamp(),clock_timestamp());
        INSERT INTO saas.subscriptions(id,store_id,plan_id,plan_code,plan_version,status,valid_from,created_at,updated_at)
        VALUES('${id(2009)}','${id(9)}','${professional}','professional',2,'active',clock_timestamp(),clock_timestamp(),clock_timestamp());`);
      const sessionDigest = digest('retired-session');
      const result = parse(`SET ROLE celebix_saas_platform_operator;
        SELECT to_jsonb(result) FROM saas.platform_checkout_public_test_create(clock_timestamp(),'${id(209)}',
          'retired-toshi-test','${sessionDigest}','${digest('retired-ip')}') result`);
      assert.equal(result.outcome, 'created', JSON.stringify(result));
      retired = {
        orderId: result.result_payload.order.orderId,
        attemptId: id(10209),
        sessionDigest,
        requestDigest: digest('retired-request'),
        sealedBuyer: seal,
      };
    }
    sql(read(file));
  }
  assert.ok(retired, 'retired checkout fixture was not created');
  const predecessorHashes = databaseFunctionHashes();
  sql(`SET ROLE celebix_saas_owner;
    UPDATE saas.commercial_package_release_state SET assignments_enabled=true WHERE singleton;
    UPDATE saas.commercial248_release_state SET enabled=true WHERE singleton;
    INSERT INTO saas.principals(id,issuer,subject,email,email_verified,created_at,updated_at)
    VALUES('${principal}','https://installment.example.test','buyer510','buyer510@example.test',true,clock_timestamp(),clock_timestamp());`);

  seedStore(1, free, 'free_starter', 3);
  seedStore(2, free, 'free_starter', 3);
  seedStore(3, free, 'free_starter', 3);
  seedStore(4, professional, 'professional', 2);
  seedStore(5, free, 'free_starter', 3);
  seedStore(6, professional, 'professional', 2);
  seedStore(7, professional, 'professional', 2);
  seedStore(8, free, 'free_starter', 3);
  seedStore(10, professional, 'professional', 2);
  seedStore(11, free, 'free_starter', 3);

  const legacyOrder = createOrder(1, 200, 'package', starter, 'monthly');
  const legacy = newAttempt(legacyOrder, 200);
  assert.equal(machine('begin', legacy).outcome, 'initialization_claimed');
  recordHostedForm(legacy);

  sql(read(migration + '.up.sql'));
  sql(read(migration + '.down.sql'));
  assert.deepEqual(databaseFunctionHashes(), predecessorHashes);
  sql(read(migration + '.up.sql'));

  assert.equal(machine('lookup', { attemptId: legacy.attemptId }).result_payload.attempt.allowInstallments, false);
  assert.equal(machine('begin', { ...legacy, allowInstallments: true }).result_payload.attempt.allowInstallments, false);
  assert.equal(machine('finish', finishProof(legacyOrder, legacy, { installmentCount: 3 })).outcome, 'payment_mismatch');
  const legacyProof = finishProof(legacyOrder, legacy);
  assert.equal(machine('finish', legacyProof).outcome, 'fulfilled');
  assert.equal(machine('finish', legacyProof).outcome, 'operation_replayed');
  assert.equal(machine('finish', finishProof(legacyOrder, legacy, { installmentCount: 1 })).outcome, 'operation_replayed');

  const packageOrder = createOrder(2, 201, 'package', starter, 'annual');
  const packageAttempt = newAttempt(packageOrder, 201);
  assert.equal(machine('begin', { ...packageAttempt, allowInstallments: 'true' }).outcome, 'invalid_input');
  const claimed = machine('begin', { ...packageAttempt, allowInstallments: true });
  assert.equal(claimed.outcome, 'initialization_claimed');
  assert.equal(claimed.result_payload.attempt.allowInstallments, true);
  assert.equal(recordHostedForm(packageAttempt).result_payload.attempt.allowInstallments, true);
  assert.equal(machine('lookup', { attemptId: packageAttempt.attemptId }).result_payload.attempt.allowInstallments, true);
  assert.throws(() => sql(`SET ROLE celebix_saas_owner;UPDATE saas.platform_checkout_attempts
    SET allow_installments=false WHERE id='${packageAttempt.attemptId}'`), /PLATFORM_CHECKOUT281_ATTEMPT_IMMUTABLE/);

  const charged = packageOrder.totalCents + 12345;
  for (const invalid of [
    { paidPriceCents: charged },
    { installmentCount: 1, paidPriceCents: charged },
    { installmentCount: 5, paidPriceCents: charged },
    { installmentCount: '3', paidPriceCents: charged },
    { installmentCount: 3, paidPriceCents: packageOrder.totalCents - 1 },
    { installmentCount: 3, paidPriceCents: charged, itemPaidPriceCents: charged - 1 },
    { installmentCount: 3, priceCents: packageOrder.totalCents + 1, paidPriceCents: charged },
  ]) {
    assert.equal(machine('finish', finishProof(packageOrder, packageAttempt, invalid)).outcome, 'payment_mismatch');
  }
  const authorized = finishProof(packageOrder, packageAttempt, { installmentCount: 3, paidPriceCents: charged });
  assert.equal(machine('finish', authorized).outcome, 'fulfilled');
  assert.equal(machine('finish', authorized).outcome, 'operation_replayed');
  assert.equal(machine('finish', finishProof(packageOrder, packageAttempt, {
    installmentCount: 6, paidPriceCents: charged,
  })).outcome, 'operation_mismatch');
  assert.equal(machine('finish', finishProof(packageOrder, packageAttempt, {
    installmentCount: 3, paidPriceCents: charged + 1,
  })).outcome, 'operation_mismatch');
  assert.equal(sql(`SELECT plan_code FROM saas.subscriptions WHERE store_id='${id(2)}' AND status='active'`), 'starter');
  assert.deepEqual(parse(`SELECT jsonb_agg(jsonb_build_object('proof',payload,'items',provider_items))
    FROM saas.platform_checkout_audit JOIN saas.platform_checkout_attempts ON attempt_id=saas.platform_checkout_attempts.id
    WHERE attempt_id='${packageAttempt.attemptId}' AND action='finish'`), [{ proof: authorized, items: authorized.itemTransactions }]);
  assert.deepEqual(parse(`SELECT jsonb_agg(jsonb_build_object('billed',p.amount_cents,'credited',r.amount_cents))
    FROM saas.platform_billing_periods p JOIN saas.platform_receipts r ON r.period_id=p.id
    WHERE p.store_id='${id(2)}'`), [{ billed: packageOrder.totalCents, credited: packageOrder.totalCents }]);

  const toolOrder = createOrder(3, 202, 'tool', 'contact_widget', 'once');
  const creditOrder = createOrder(4, 203, 'toshi_credit', 'toshi-500', 'once');
  for (const [singleOrder, operation] of [[toolOrder, 202], [creditOrder, 203]]) {
    const single = newAttempt(singleOrder, operation);
    assert.equal(machine('begin', { ...single, allowInstallments: true }).result_payload.attempt.allowInstallments, false);
    recordHostedForm(single);
    assert.equal(machine('finish', finishProof(singleOrder, single, { installmentCount: 2 })).outcome, 'payment_mismatch');
    assert.equal(machine('finish', finishProof(singleOrder, single, { paidPriceCents: singleOrder.totalCents + 1 })).outcome, 'payment_mismatch');
    assert.equal(machine('finish', finishProof(singleOrder, single)).outcome, 'fulfilled');
  }

  const noSurcharge = createOrder(5, 204, 'package', starter, 'monthly');
  const enabled = newAttempt(noSurcharge, 204);
  assert.equal(machine('begin', { ...enabled, allowInstallments: true }).outcome, 'initialization_claimed');
  recordHostedForm(enabled);
  assert.equal(machine('finish', finishProof(noSurcharge, enabled, { installmentCount: 2 })).outcome, 'fulfilled');
  assert.throws(() => sql(read(migration + '.down.sql')), /PLATFORM_PACKAGE_INSTALLMENTS510_USED/);
  console.log('Package installments, applied/repeated settlement, legacy single charge, tool and Toshi cases passed.');

  const legacyToshiOrder = createOrder(6, 205, 'toshi_credit', 'toshi-500', 'once');
  const legacyToshiAttempt = newAttempt(legacyToshiOrder, 205);
  assert.equal(machine('begin', legacyToshiAttempt).outcome, 'initialization_claimed');
  recordHostedForm(legacyToshiAttempt);

  const packageInstallmentHashes = databaseFunctionHashes();
  sql(read(toshiMigration + '.up.sql'));
  sql(read(toshiMigration + '.down.sql'));
  assert.deepEqual(databaseFunctionHashes(), packageInstallmentHashes);
  sql(read(toshiMigration + '.up.sql'));
  assert.equal(databaseFunctionHashes().platform_checkout_machine_projection281,
    packageInstallmentHashes.platform_checkout_machine_projection281);

  assert.equal(machine('begin', { ...retired, allowToshiInstallments: true }).outcome, 'checkout_expired');
  assert.equal(sql(`SELECT count(*) FROM saas.platform_checkout_attempts WHERE order_id='${retired.orderId}'`), '0');
  assert.equal(machine('begin', { ...legacyToshiAttempt, allowToshiInstallments: true })
    .result_payload.attempt.allowInstallments, false);
  assert.equal(machine('finish', finishProof(legacyToshiOrder, legacyToshiAttempt, { installmentCount: 3 })).outcome, 'payment_mismatch');
  assert.equal(machine('finish', finishProof(legacyToshiOrder, legacyToshiAttempt)).outcome, 'fulfilled');

  const creditPlan = createOrder(7, 206, 'toshi_credit', 'toshi-500', 'once');
  const creditAttempt = newAttempt(creditPlan, 206);
  assert.equal(machine('begin', { ...creditAttempt, allowToshiInstallments: 'true' }).outcome, 'invalid_input');
  const creditClaim = machine('begin', { ...creditAttempt, allowToshiInstallments: true });
  assert.equal(creditClaim.outcome, 'initialization_claimed');
  assert.equal(creditClaim.result_payload.attempt.allowInstallments, true);
  assert.equal(recordHostedForm(creditAttempt).result_payload.attempt.allowInstallments, true);

  const creditCharged = creditPlan.totalCents + 1720;
  const creditProof = finishProof(creditPlan, creditAttempt, {
    installmentCount: 3, paidPriceCents: creditCharged,
  });
  assert.equal(machine('finish', finishProof(creditPlan, creditAttempt, {
    installmentCount: 1, paidPriceCents: creditCharged,
  })).outcome, 'payment_mismatch');
  assert.equal(machine('finish', finishProof(creditPlan, creditAttempt, {
    installmentCount: 3, paidPriceCents: creditCharged, itemPaidPriceCents: creditCharged + 1,
  })).outcome, 'payment_mismatch');
  assert.equal(machine('finish', finishProof(creditPlan, creditAttempt, {
    installmentCount: 3, paidPriceCents: creditPlan.totalCents - 1,
  })).outcome, 'payment_mismatch');
  const pending = { ...creditProof, status: 'pending', fraudStatus: 0, proofDigest: digest('pending-toshi') };
  assert.equal(machine('finish', pending).outcome, 'pending');
  assert.equal(sql(`SELECT count(*) FROM saas.toshi_credit_ledger WHERE checkout_order_id='${creditPlan.orderId}'`), '0');
  assert.equal(machine('finish', creditProof).outcome, 'fulfilled');
  assert.equal(machine('finish', creditProof).outcome, 'operation_replayed');
  assert.equal(machine('finish', finishProof(creditPlan, creditAttempt, {
    installmentCount: 6, paidPriceCents: creditCharged,
  })).outcome, 'operation_mismatch');
  assert.deepEqual(parse(`SELECT jsonb_agg(balance_delta) FROM saas.toshi_credit_ledger
    WHERE checkout_order_id='${creditPlan.orderId}' AND event='purchase'`), [500]);
  assert.equal(sql(`SELECT balance FROM saas.toshi_credit_wallets WHERE store_id='${id(7)}'`), '500');
  assert.deepEqual(parse(`SELECT jsonb_agg(jsonb_build_object('base',payload->'priceCents','paid',payload->'paidPriceCents',
      'installments',payload->'installmentCount','items',provider_items))
    FROM saas.platform_checkout_audit JOIN saas.platform_checkout_attempts ON attempt_id=saas.platform_checkout_attempts.id
    WHERE attempt_id='${creditAttempt.attemptId}' AND action='finish' AND payload->>'status'='approved'`),
    [{ base: creditPlan.totalCents, paid: creditCharged, installments: 3, items: creditProof.itemTransactions }]);

  const postMigrationTool = createOrder(8, 207, 'tool', 'contact_widget', 'once');
  const postMigrationToolAttempt = newAttempt(postMigrationTool, 207);
  const singleTool = machine('begin', { ...postMigrationToolAttempt, allowToshiInstallments: true, allowInstallments: true });
  assert.equal(singleTool.outcome, 'initialization_claimed');
  assert.equal(singleTool.result_payload.attempt.allowInstallments, false);
  recordHostedForm(postMigrationToolAttempt);
  assert.equal(machine('finish', finishProof(postMigrationTool, postMigrationToolAttempt, {
    installmentCount: 3,
  })).outcome, 'payment_mismatch');
  assert.equal(machine('finish', finishProof(postMigrationTool, postMigrationToolAttempt)).outcome, 'fulfilled');
  const packageFlagCredit = createOrder(10, 208, 'toshi_credit', 'toshi-500', 'once');
  const packageFlagCreditAttempt = newAttempt(packageFlagCredit, 208);
  assert.equal(machine('begin', { ...packageFlagCreditAttempt, allowInstallments: true })
    .result_payload.attempt.allowInstallments, false);

  const creditFlagPackage = createOrder(11, 210, 'package', starter, 'monthly');
  const creditFlagPackageAttempt = newAttempt(creditFlagPackage, 210);
  assert.equal(machine('begin', { ...creditFlagPackageAttempt, allowToshiInstallments: true })
    .result_payload.attempt.allowInstallments, false);

  assert.throws(() => sql(read(toshiMigration + '.down.sql')), /PLATFORM_TOSHI_INSTALLMENTS603_USED/);
  console.log('Toshi installments, genuine credit amount, immutable paid proof, legacy/retired policy and duplicate settlement passed.');
} finally {
  stop();
}
