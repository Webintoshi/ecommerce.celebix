import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { applyBaseline } from '../../../../../tests/saas-phase3/admin-login-security/baseline.mjs';
import { startDisposablePostgres } from '../../../../../tests/saas-phase3/merchant-signup-profile/disposable-postgres.mjs';

const directory = import.meta.dirname;
const migration = '202611290604_platform_toshi_license_checkout';
const postgres = startDisposablePostgres({ database: 'toshi_license_checkout' });
const { sql } = postgres;
const read = (file) => readFileSync(path.join(directory, file), 'utf8');
const literal = (value) => `'${String(value).replaceAll("'", "''")}'`;
const json = (value) => `${literal(JSON.stringify(value))}::jsonb`;
const digest = (value) => createHash('sha256').update(value).digest('hex');
const id = (suffix) => `60400000-0000-4000-8000-${String(suffix).padStart(12, '0')}`;
const seal = JSON.stringify({ v: 1, iv: 'A'.repeat(16), tag: 'A'.repeat(22), ciphertext: 'AA' });
const total = 23044428;
const charged = 24050528;

function machineQuery(action, args) {
  return `SET ROLE celebix_saas_platform_operator;
  SELECT to_jsonb(r) FROM saas.platform_toshi_license_checkout(${literal(action)},${json(args)}) r`;
}

function machine(action, args) {
  return JSON.parse(sql(machineQuery(action, args)));
}

function parallelMachine(action, args) {
  return new Promise((resolve, reject) => {
    const processEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
      !key.startsWith('PG') && !key.endsWith('DATABASE_URL') && !['LD_PRELOAD', 'DYLD_INSERT_LIBRARIES'].includes(key)));
    const client = spawn(path.join(postgres.bin, 'psql'), [
      '-h', postgres.socket, '-p', String(postgres.port), '-U', 'postgres', '-d', postgres.database, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1',
    ], { env: processEnv });
    let output = '', errors = '';
    client.stdout.on('data', (chunk) => { output += chunk; });
    client.stderr.on('data', (chunk) => { errors += chunk; });
    const timeout = setTimeout(() => client.kill('SIGTERM'), 15_000);
    client.on('close', (code) => {
      clearTimeout(timeout);
      if (code !== 0) { reject(new Error(errors || 'isolated PostgreSQL client failed')); return; }
      try { resolve(JSON.parse(output.trim())); } catch (error) { reject(error); }
    });
    client.on('error', (error) => { clearTimeout(timeout); reject(error); });
    client.stdin.end(machineQuery(action, args));
  });
}

function createInput(number, ip = 'same-ip') {
  return { operationId: id(number), sessionDigest: digest(`session-${number}`), ipDigest: digest(ip) };
}

function beginInput(order, input, number) {
  return {
    orderId: order.orderId, sessionDigest: input.sessionDigest, attemptId: id(number),
    requestDigest: digest(`request-${number}`), sealedBuyer: seal, allowInstallments: true, allowToshiInstallments: true,
  };
}

function initializeInput(begin, state = 'ready') {
  return {
    orderId: begin.orderId, attemptId: begin.attemptId, requestDigest: begin.requestDigest, status: state,
    ...(state === 'ready' ? {
      tokenDigest: digest(`token-${begin.attemptId}`),
      sealedProvider: seal,
      expiresAt: sql("SELECT saas.merchant_admin_timestamp(clock_timestamp() + interval '30 minutes')"),
    } : { code: state === 'unknown' ? 'provider_unavailable' : 'provider_amount_limit' }),
  };
}

function paymentProof(begin, paymentId, overrides = {}) {
  const {
    status = 'approved', priceCents = total, paidPriceCents = charged, installmentCount = 3,
    itemPaidPriceCents = paidPriceCents, ...rest
  } = overrides;
  const proof = {
    orderId: begin.orderId, attemptId: begin.attemptId, tokenDigest: digest(`token-${begin.attemptId}`),
    status, paymentId, conversationId: begin.attemptId, basketId: begin.orderId, priceCents, paidPriceCents,
    currency: 'TRY', fraudStatus: status === 'approved' ? 1 : status === 'pending' ? 0 : -1, installmentCount,
    itemTransactions: paymentId ? [{
      itemId: begin.orderId, transactionId: '999123', priceCents, paidPriceCents: itemPaidPriceCents,
    }] : [],
    ...rest,
  };
  return { ...proof, proofDigest: digest(JSON.stringify(proof)) };
}

function existingStoresSnapshot() {
  return sql(`SELECT jsonb_build_object(
    'tenantOrders',(SELECT count(*) FROM saas.platform_checkout_orders),
    'tenantAttempts',(SELECT count(*) FROM saas.platform_checkout_attempts),
    'wallet',(SELECT count(*) FROM saas.toshi_credit_ledger),
    'subscriptions',(SELECT count(*) FROM saas.subscriptions),
    'machine',encode(sha256(convert_to(pg_get_functiondef('saas.platform_checkout_machine(text,jsonb)'::regprocedure),'UTF8')),'hex'))`);
}

try {
  applyBaseline(sql, directory);
  const predecessors = readdirSync(directory).filter((file) =>
    /^\d{12}/.test(file) && Number(file.slice(8, 12)) > 227 && Number(file.slice(8, 12)) < 604
    && /(?:\.up|\.seed|\.freeze|_grants)\.sql$/.test(file));
  for (const file of predecessors.sort((a, b) => Number(a.slice(8, 12)) - Number(b.slice(8, 12)) || a.localeCompare(b))) {
    sql(read(file));
  }
  const baseline = existingStoresSnapshot();
  sql(read(migration + '.up.sql'));
  sql(read(migration + '.down.sql'));
  assert.equal(sql("SELECT to_regprocedure('saas.platform_toshi_license_checkout(text,jsonb)') IS NULL"), 't');
  sql(read(migration + '.up.sql'));

  assert.equal(sql(`SELECT p.prosecdef AND pg_get_userbyid(p.proowner)='celebix_saas_owner'
    AND p.proacl::text='{celebix_saas_owner=X/celebix_saas_owner,celebix_saas_platform_operator=X/celebix_saas_owner}'
    FROM pg_proc p WHERE p.oid='saas.platform_toshi_license_checkout(text,jsonb)'::regprocedure`), 't');
  assert.throws(() => sql(`SET ROLE celebix_saas_app;
    SELECT saas.platform_toshi_license_checkout('license_create','{}'::jsonb)`), /permission denied/);
  for (const table of ['orders', 'attempts', 'payment_proofs']) {
    assert.throws(() => sql(`SET ROLE celebix_saas_platform_operator;
      SELECT * FROM saas.platform_toshi_license_${table}`), /permission denied/);
  }

  const input = createInput(10);
  assert.equal(machine('license_create', { ...input, totalCents: 100 }).outcome, 'invalid_input');
  const opened = machine('license_create', input);
  assert.equal(opened.outcome, 'created');
  assert.equal(opened.result_payload.attempt, null);
  const order = opened.result_payload.order;
  assert.deepEqual(order, {
    orderId: order.orderId, storeId: null, storeName: 'Celebix', kind: 'toshi_license',
    offerId: 'toshi-annual-license', offerName: 'Toshi Kullanım Bedeli', term: 'annual',
    netCents: 19203690, vatBps: 2000, vatCents: 3840738, totalCents: total, currency: 'TRY', status: 'pending',
    expiresAt: order.expiresAt,
  });
  assert.equal(sql(`SELECT expires_at-created_at=interval '24 hours' FROM saas.platform_toshi_license_orders WHERE id='${order.orderId}'`), 't');
  assert.equal(machine('license_create', { ...input, ipDigest: digest('ip-changed') }).result_payload.order.orderId, order.orderId);
  assert.equal(machine('license_create', { ...input, sessionDigest: digest('wrong') }).outcome, 'operation_mismatch');
  assert.equal(machine('license_create', { ...input, operationId: id(11) }).outcome, 'operation_mismatch');
  assert.deepEqual(machine('read', { orderId: order.orderId, sessionDigest: digest('wrong') }), {
    outcome: 'not_found', result_payload: null,
  });
  assert.equal(machine('lookup', { attemptId: id(999) }).outcome, 'not_found');
  assert.equal(machine('lookup', { tokenDigest: digest('token') }).outcome, 'invalid_input');

  const begin = beginInput(order, input, 110);
  const attempts = await Promise.all([parallelMachine('begin', begin), parallelMachine('begin', begin)]);
  assert.deepEqual(attempts.map((result) => result.outcome).sort(), ['attempt_replayed','initialization_claimed']);
  assert.equal(attempts[0].result_payload.attempt.allowInstallments, true);
  assert.equal(machine('begin', { ...begin, attemptId: id(111) }).outcome, 'attempt_in_progress');
  const unknown = initializeInput(begin, 'unknown');
  assert.equal(machine('initialized', unknown).outcome, 'initialized');
  assert.equal(machine('begin', { ...begin, attemptId: id(111) }).outcome, 'attempt_in_progress');
  assert.equal(machine('finish', paymentProof(begin, '604123')).outcome, 'payment_mismatch');

  const pending = paymentProof(begin, '604123', { status: 'pending', sealedProvider: seal });
  assert.equal(machine('finish', pending).outcome, 'pending');
  assert.equal(sql(`SELECT paid_at IS NULL FROM saas.platform_toshi_license_orders WHERE id='${order.orderId}'`), 't');

  for (const overrides of [
    { installmentCount: 7 }, { installmentCount: 1 }, { paidPriceCents: total - 1 },
    { priceCents: total + 1 }, { itemPaidPriceCents: charged + 1 }, { tokenDigest: digest('wrong') },
  ]) {
    assert.equal(machine('finish', paymentProof(begin, '604123', overrides)).outcome, 'payment_mismatch');
  }
  const proof = paymentProof(begin, '604123');
  const settled = await Promise.all([parallelMachine('finish', proof), parallelMachine('finish', proof)]);
  assert.deepEqual(settled.map((result) => result.outcome).sort(), ['fulfilled','operation_replayed']);
  assert.equal(machine('read', { orderId: order.orderId, sessionDigest: input.sessionDigest }).result_payload.order.status, 'fulfilled');
  assert.equal(machine('finish', paymentProof(begin, '604123', { installmentCount: 6 })).outcome, 'operation_mismatch');
  assert.equal(machine('begin', { ...begin, attemptId: id(112) }).outcome, 'already_completed');
  assert.deepEqual(JSON.parse(sql(`SELECT jsonb_build_object('base',o.total_cents,'paid',a.charged_cents,
    'count',a.installment_count,'reference',a.provider_payment_id,'activation',o.activation_status)
    FROM saas.platform_toshi_license_orders o JOIN saas.platform_toshi_license_attempts a ON a.id=o.paid_attempt_id
    WHERE o.id='${order.orderId}'`)), { base: total, paid: charged, count: 3, reference: '604123', activation: 'pending_manual' });
  assert.equal(sql(`SELECT count(*) FROM saas.platform_toshi_license_payment_proofs WHERE attempt_id='${begin.attemptId}'`), '2');

  const second = createInput(12);
  const secondOrder = machine('license_create', second).result_payload.order;
  const secondAttempt = beginInput(secondOrder, second, 112);
  assert.equal(machine('begin', secondAttempt).outcome, 'initialization_claimed');
  assert.equal(machine('initialized', { ...initializeInput(secondAttempt, 'failed'), code: 'unknown_code' }).outcome, 'invalid_input');
  assert.equal(machine('initialized', initializeInput(secondAttempt, 'failed')).outcome, 'initialized');
  assert.equal(sql(`SELECT code FROM saas.platform_toshi_license_attempts WHERE id='${secondAttempt.attemptId}'`), 'provider_amount_limit');
  const retry = beginInput(secondOrder, second, 113);
  assert.equal(machine('begin', retry).outcome, 'initialization_claimed');
  assert.equal(machine('initialized', initializeInput(retry)).outcome, 'initialized');
  assert.equal(machine('finish', paymentProof(retry, '604123')).outcome, 'payment_id_used');
  assert.equal(machine('finish', paymentProof(retry, '604124', { paidPriceCents: total, installmentCount: 1 })).outcome, 'fulfilled');
  const lateInput = createInput(14, 'late-ip');
  const lateOrder = machine('license_create', lateInput).result_payload.order;
  const firstLateAttempt = beginInput(lateOrder, lateInput, 114);
  assert.equal(machine('begin', firstLateAttempt).outcome, 'initialization_claimed');
  assert.equal(machine('initialized', initializeInput(firstLateAttempt)).outcome, 'initialized');
  assert.equal(machine('finish', paymentProof(firstLateAttempt, null, {
    status: 'failed', paidPriceCents: total, installmentCount: 1,
  })).outcome, 'failed');
  const secondLateAttempt = beginInput(lateOrder, lateInput, 115);
  assert.equal(machine('begin', secondLateAttempt).outcome, 'initialization_claimed');
  assert.equal(machine('finish', paymentProof(firstLateAttempt, '604125')).outcome, 'fulfilled');
  assert.deepEqual(machine('initialized', initializeInput(secondLateAttempt)), {
    outcome: 'already_completed', result_payload: null,
  });
  assert.equal(machine('finish', paymentProof(secondLateAttempt, '604126', { sealedProvider: seal })).outcome, 'paid_review');
  assert.equal(machine('read', { orderId: lateOrder.orderId, sessionDigest: lateInput.sessionDigest }).result_payload.attempt.attemptId,
    firstLateAttempt.attemptId);

  const retryInput = createInput(13, 'other-ip');
  const retryOrder = machine('license_create', retryInput).result_payload.order;
  for (let i = 0; i < 5; i++) {
    const retryAttempt = beginInput(retryOrder, retryInput, 200 + i);
    assert.equal(machine('begin', retryAttempt).outcome, 'initialization_claimed');
    assert.equal(machine('initialized', initializeInput(retryAttempt, 'failed')).outcome, 'initialized');
  }
  assert.equal(machine('begin', beginInput(retryOrder, retryInput, 205)).outcome, 'rate_limited');
  assert.equal(machine('begin', beginInput(retryOrder, retryInput, 204)).outcome, 'attempt_replayed');
  for (let i = 0; i < 28; i++) assert.equal(machine('license_create', createInput(300 + i)).outcome, 'created');
  assert.equal(machine('license_create', createInput(400)).outcome, 'rate_limited');
  assert.equal(machine('license_create', createInput(401, 'different-ip')).outcome, 'created');
  assert.equal(machine('license_create', input).outcome, 'operation_replayed');
  assert.throws(() => sql(read(migration + '.down.sql')), /PLATFORM_TOSHI_LICENSE_CHECKOUT604_USED/);
  assert.equal(existingStoresSnapshot(), baseline);
  console.log('Guest Toshi license purchase, rate limits, callback replay, paid evidence and tenant isolation passed.');
} finally {
  postgres.stop();
}
