import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { applyBaseline } from '../../../../../tests/saas-phase3/admin-login-security/baseline.mjs';
import { startDisposablePostgres } from '../../../../../tests/saas-phase3/merchant-signup-profile/disposable-postgres.mjs';

const dir = import.meta.dirname;
const read = file => readFileSync(path.join(dir, file), 'utf8');
const up = '202611190509_paytr_product_installments.up.sql';
const down = up.replace('.up.', '.down.');
const assertions = up.replace('.up.', '_assertions.');
const precedents = [
  'storefront_public_store(text,timestamptz)',
  'merchant_provider_execution_authority_visible(text,text,text,integer,text)',
  'merchant_provider_profile_authority_error(uuid,uuid,uuid,uuid,text,bigint,timestamptz,boolean)',
  'storefront_payment_methods_projection(uuid)',
  'provider_payment_method_config_valid(text,jsonb)',
];
const pg = startDisposablePostgres({ database: 'paytr_product_installments509' });
const { sql } = pg;
const owned = query => sql('SET ROLE celebix_saas_owner;' + query);
const rows = query => JSON.parse(sql(query));
const lit = value => value === null ? 'NULL' : "'" + String(value).replaceAll("'", "''") + "'";
const json = value => lit(JSON.stringify(value)) + '::jsonb';
const id = n => '50900000-0000-4000-8000-' + String(n).padStart(12, '0');
const plan = '00000000-0000-4000-8000-000000000010';
const now = '2026-11-19T00:00:00.000Z';
const tokenA = 'aB'.repeat(32);
const tokenB = 'Cd'.repeat(32);
const digest = 'sha256:' + 'e'.repeat(64);
const sealed = {
  algorithm: 'A256GCM', ciphertext: 'AA', iv: 'AAAAAAAAAAAAAAAA',
  keyId: 'installments-fixture', tag: 'AAAAAAAAAAAAAAAAAAAAAA', version: 1,
};
const methodConfig = (environment, installmentMode = 'all', maxInstallment = 0) => ({
  environment, locale: 'tr', threeDSecure: 'provider_managed', installmentMode, maxInstallment,
});
const fixture = (n, environment) => ({
  store: id(n), principal: id(n + 1), membership: id(n + 2),
  slug: 'paytr-' + n, host: 'paytr-' + n + '.example.test', profile: id(n + 3), method: id(n + 4),
  subscription: id(n + 5), domain: id(n + 6), merchantId: String(90000 + n), environment,
});
const a = fixture(10, 'live');
const b = fixture(20, 'live');
const test = fixture(30, 'test');
const editor = { ...a, principal: id(101), membership: id(102) };
const otherAdmin = { ...a, principal: id(103), membership: id(104) };
const auth = tenant => [tenant.store, tenant.principal, tenant.membership, plan, 'professional', 2, now].map(lit).join(',');
const readAdmin = tenant => rows(
  'BEGIN READ ONLY;SET LOCAL ROLE celebix_saas_app; SELECT to_jsonb(r) FROM saas.paytr_product_installment_admin_get('
    + auth(tenant) + ') r;COMMIT;',
);
const save = (tenant, expectation, overrides = {}) => {
  const args = {
    operationId: randomUUID(), version: expectation, enabled: true,
    token: tokenA, profile: tenant.profile, credentialVersion: 1, ...overrides,
  };
  const values = [args.operationId, args.version, args.enabled, args.token, args.profile, args.credentialVersion].map(lit).join(',');
  return rows('SET ROLE celebix_saas_app; SELECT to_jsonb(r) FROM saas.paytr_product_installment_admin_save('
    + auth(tenant) + ',' + values + ') r');
};
const publicRead = hostname => rows(
  'BEGIN READ ONLY;SET LOCAL ROLE celebix_saas_host_resolver; SELECT to_jsonb(r) FROM saas.public_paytr_product_installment_config('
    + lit(hostname) + ',' + lit(now) + ') r; COMMIT;',
);
const expectedSettings = (tenant, specials = {}) => ({
  enabled: false, eligible: tenant.environment === 'live', version: 0, tokenConfigured: false,
  profileId: tenant.environment === 'live' ? tenant.profile : null,
  credentialVersion: tenant.environment === 'live' ? 1 : null,
  ...specials,
});
const expectedPublic = (tenant, token, maxInstallment = 0) => ({
  outcome: 'found', result_payload: { storeId: tenant.store, merchantId: tenant.merchantId, token, maxInstallment },
});
const unavailable = { outcome: 'found', result_payload: null };
const definitions = () => rows(`SELECT jsonb_object_agg(s.signature,to_jsonb(p))
  FROM unnest(ARRAY[${precedents.map(signature => lit('saas.' + signature)).join(',')}]) AS s(signature)
  JOIN pg_catalog.pg_proc p ON p.oid=to_regprocedure(s.signature)`);
let checks = 0;
const check = (name, assertion) => {
  assertion();
  console.log('PASS ' + ++checks + ' ' + name);
};

try {
  applyBaseline(sql, dir);
  const forward = readdirSync(dir)
    .filter(file => /^\d{12}/.test(file) && Number(file.slice(8,12)) > 227 && Number(file.slice(8,12)) < 509
      && /(?:\.up|\.seed|\.freeze|_grants)\.sql$/.test(file))
    .sort((left, right) => Number(left.slice(8,12)) - Number(right.slice(8,12)) || left.localeCompare(right));
  for (const name of forward) sql(read(name));
  const previous = definitions();

  check('admission preserves the existing hosted checkout and authority definitions and role grants', () => {
    assert.equal(Object.keys(previous).length, precedents.length);
    sql(read(up));
    sql(read(assertions));
    assert.deepEqual(definitions(), previous);
    assert.throws(() => sql(read(down)), /PAYTR_PRODUCT_INSTALLMENTS509_DOWN_OPT_IN_REQUIRED/);
    sql("SET celebix.allow_paytr_product_installments509_down='on';" + read(down));
    assert.deepEqual(definitions(), previous);
    sql(read(up));
    sql(read(assertions));
    assert.throws(() => sql("SET ROLE celebix_saas_app;SELECT * FROM saas.public_paytr_product_installment_config('x.test',now());"), /permission denied/);
    assert.throws(() => sql("SET ROLE celebix_saas_host_resolver;SELECT * FROM saas.paytr_product_installment_settings"), /permission denied/);
  });

  for (const environment of ['live', 'test']) {
    owned(`INSERT INTO saas.merchant_provider_execution_authorities(
      provider_code,capability,environment,adapter_version,evidence_digest,readiness,enabled,approved_at
    ) VALUES('paytr_iframe','payment_processing',${lit(environment)},1,${lit(digest)},
      ${lit(environment === 'live' ? 'production_ready' : 'sandbox_ready')},true,${lit(now)})
    ON CONFLICT(provider_code,environment) DO UPDATE SET enabled=true,adapter_version=EXCLUDED.adapter_version,
      evidence_digest=EXCLUDED.evidence_digest,readiness=EXCLUDED.readiness,approved_at=EXCLUDED.approved_at;`);
  }
  for (const tenant of [a,b,test]) {
    owned(`INSERT INTO saas.stores(id,name,slug,status,locale,currency,theme_key,created_at,updated_at)
      VALUES('${tenant.store}','Installments fixture','${tenant.slug}','active','tr','TRY','starter',now(),now());
    INSERT INTO saas.principals(id,issuer,subject,email,email_verified,created_at,updated_at)
      VALUES('${tenant.principal}','fixture','${tenant.principal}','${tenant.host}@example.test',true,now(),now());
    INSERT INTO saas.memberships(id,principal_id,store_id,role,status,created_at,updated_at)
      VALUES('${tenant.membership}','${tenant.principal}','${tenant.store}','store_owner','active',now(),now());
    INSERT INTO saas.subscriptions(id,store_id,plan_id,plan_code,plan_version,status,valid_from,created_at,updated_at)
      VALUES('${tenant.subscription}','${tenant.store}','${plan}','professional',2,'active','2026-01-01','2026-01-01','2026-01-01');
    INSERT INTO saas.store_domains(id,store_id,hostname,hostname_type,status,is_primary,verified_at,created_at,updated_at,version)
      VALUES('${tenant.domain}','${tenant.store}','${tenant.host}','platform_subdomain','active',true,'2026-01-01','2026-01-01','2026-01-01',1);
    INSERT INTO saas.merchant_provider_profiles(
      id,store_id,provider_code,capability,public_config,masked_account_reference,sealed_credentials,credential_digest,
      credential_key_id,credential_schema_version,credential_version,status,version,last_validated_at,created_at,updated_at,
      execution_environment,execution_adapter_version,execution_evidence_digest,validation_environment,validation_adapter_version
    ) VALUES('${tenant.profile}','${tenant.store}','paytr_iframe','payment_processing',
      ${json({ environment: tenant.environment, merchantId: tenant.merchantId })},'fixture-***',
      ${json(sealed)},repeat('7',64),'installments-fixture',1,1,'active',1,'${now}','${now}','${now}',
      '${tenant.environment}',1,'${digest}','${tenant.environment}',1);
    INSERT INTO saas.payment_methods(id,store_id,kind,profile_id,provider_code,label,state,position,config,version,created_at,updated_at)
      VALUES('${tenant.method}','${tenant.store}','provider','${tenant.profile}','paytr_iframe','Hosted fixture','active',9100,
      ${json(methodConfig(tenant.environment))},1,'${now}','${now}');`);
  }
  for (const [actor, role] of [[editor,'editor'],[otherAdmin,'admin']]) {
    owned(`INSERT INTO saas.principals(id,issuer,subject,email,email_verified,created_at,updated_at)
      VALUES('${actor.principal}','fixture','${actor.principal}','${actor.principal}@example.test',true,now(),now());
    INSERT INTO saas.memberships(id,principal_id,store_id,role,status,created_at,updated_at)
      VALUES('${actor.membership}','${actor.principal}','${actor.store}','${role}','active',now(),now());`);
  }

  check('a live approved checkout is off by default; sandbox and unknown hosts stay unavailable', () => {
    assert.deepEqual(readAdmin(a), { outcome: 'found', result_payload: expectedSettings(a) });
    assert.deepEqual(readAdmin(test), { outcome: 'found', result_payload: expectedSettings(test) });
    assert.deepEqual(publicRead(a.host), unavailable);
    assert.deepEqual(publicRead('unknown.example.test'), unavailable);
    assert.deepEqual(publicRead(test.host), unavailable);
    assert.equal(save(test, 0).outcome, 'paytr_ineligible');
    assert.equal(save(a, 0, { profile: b.profile }).outcome, 'paytr_ineligible');
    assert.equal(save(a, 0, { token: tokenA + '\n' }).outcome, 'invalid_input');
    assert.equal(save(a, 0, { token: null }).outcome, 'invalid_input');
  });

  const operationId = randomUUID();
  check('tenant authorization, exact operation replay and optimistic concurrency', () => {
    assert.equal(save({ ...a, membership: b.membership }, 0).outcome, 'membership_denied');
    assert.equal(save(editor, 0).outcome, 'permission_denied');
    const changed = save(a, 0, { operationId });
    const expected = expectedSettings(a, { enabled: true, version: 1, tokenConfigured: true });
    assert.deepEqual(changed, { outcome: 'saved', result_payload: expected });
    assert.deepEqual(save(a, 0, { operationId }), { outcome: 'operation_replayed', result_payload: expected });
    assert.equal(save(otherAdmin, 0, { operationId }).outcome, 'operation_mismatch');
    assert.equal(save(b, 0, { operationId }).outcome, 'operation_mismatch');
    assert.equal(save(a, 0, { operationId, token: tokenB }).outcome, 'operation_mismatch');
    assert.equal(save(a, 0).outcome, 'version_conflict');
    assert.deepEqual(publicRead(a.host), expectedPublic(a, tokenA));
    assert.deepEqual(publicRead(b.host), unavailable);
    assert.equal(save(b, 0, { token: tokenB }).outcome, 'saved');
    assert.deepEqual(publicRead(b.host), expectedPublic(b, tokenB));
    assert.deepEqual(publicRead(a.host), expectedPublic(a, tokenA));
  });

  check('honors the current checkout cap and permits disabling during single-payment mode', () => {
    const changeMode = (mode, cap) => owned("UPDATE saas.payment_methods SET config="
      + json(methodConfig('live', mode, cap)) + " WHERE id=" + lit(a.method));
    changeMode('limited', 6);
    assert.deepEqual(publicRead(a.host), expectedPublic(a, tokenA, 6));
    changeMode('single_payment', 0);
    assert.deepEqual(publicRead(a.host), unavailable);
    assert.deepEqual(readAdmin(a).result_payload, expectedSettings(a, {
      enabled: true, eligible: false, version: 1, tokenConfigured: true,
    }));
    assert.equal(save(a, 1, { token: null }).outcome, 'paytr_ineligible');
    assert.equal(save(a, 1, { enabled: false, token: null }).outcome, 'saved');
    changeMode('all', 0);
    assert.deepEqual(publicRead(a.host), unavailable);
    assert.equal(save(a, 2, { token: null }).outcome, 'saved');
    assert.deepEqual(publicRead(a.host), expectedPublic(a, tokenA));
  });

  check('emergency disable, account changes and execution authority revocation suppress table immediately', () => {
    owned(`UPDATE saas.payment_methods SET state='emergency_disabled',emergency_reason='Fixture emergency' WHERE id='${a.method}';`);
    assert.deepEqual(publicRead(a.host), unavailable);
    assert.deepEqual(publicRead(b.host), expectedPublic(b, tokenB));
    owned(`UPDATE saas.payment_methods SET state='active',emergency_reason=NULL WHERE id='${a.method}';`);
    owned(`UPDATE saas.merchant_provider_profiles SET credential_version=2 WHERE id='${a.profile}';`);
    owned(`UPDATE saas.payment_methods SET state='active',emergency_reason=NULL WHERE id='${a.method}';`);
    assert.deepEqual(publicRead(a.host), unavailable);
    assert.equal(save(a, 3, { credentialVersion: 2, token: null }).outcome, 'invalid_input');
    assert.equal(save(a, 3, { credentialVersion: 2, token: tokenB }).outcome, 'saved');
    assert.deepEqual(publicRead(a.host), expectedPublic(a, tokenB));
    owned(`UPDATE saas.merchant_provider_profiles SET public_config=${json({ environment: 'live', merchantId: '123456' })}
      WHERE id='${a.profile}';`);
    assert.deepEqual(publicRead(a.host), unavailable);
    owned(`UPDATE saas.merchant_provider_execution_authorities SET enabled=false WHERE provider_code='paytr_iframe' AND environment='live';`);
    assert.deepEqual(publicRead(b.host), unavailable);
    assert.throws(() => sql("SET celebix.allow_paytr_product_installments509_down='on';" + read(down)), /PAYTR_PRODUCT_INSTALLMENTS509_DATA_EXISTS/);
  });
} finally {
  pg.stop();
}
