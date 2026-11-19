import type { TenantContext } from "@celebix/saas-contracts";

import { acquirePostgresClient, type PostgresPoolLike, type PostgresTimeoutOptions } from "../postgres/pool.ts";
import { providerAuthority } from "../provider-execution/canonical.ts";
import { MerchantProviderProfileRepositoryError } from "../provider-execution/errors.ts";
import { commerceDate, commerceHostname, commerceUuid } from "../storefront-commerce/validation.ts";

export type PaytrProductInstallmentSettings = Readonly<{
  enabled: boolean;
  version: number;
  eligible: boolean;
  tokenConfigured: boolean;
  profileId: string | null;
  credentialVersion: number | null;
}>;

export type PaytrProductInstallmentPublicConfig = Readonly<{
  storeId: string;
  merchantId: string;
  token: string;
  maxInstallment: number;
}>;

type AdminAuthority = Readonly<{ tenantContext: TenantContext; now: Date }>;
type SaveSettingsInput = AdminAuthority & Readonly<{
  operationId: string;
  expectedVersion: number;
  enabled: boolean;
  token: string | null;
  profileId: string | null;
  credentialVersion: number | null;
}>;

export interface PaytrProductInstallmentAdminRepository {
  settings(input: AdminAuthority): Promise<PaytrProductInstallmentSettings>;
  saveSettings(input: SaveSettingsInput): Promise<PaytrProductInstallmentSettings>;
}

export interface PaytrProductInstallmentPublicRepository {
  getForHost(input: Readonly<{ hostname: string; now: Date }>): Promise<PaytrProductInstallmentPublicConfig | null>;
}

export class PaytrProductInstallmentError extends Error {
  constructor(readonly code: string) {
    super("paytr_product_installments_failed");
    this.name = "PaytrProductInstallmentError";
  }
}

type Role = "celebix_saas_app" | "celebix_saas_host_resolver";
type Options = Readonly<{ pool: PostgresPoolLike; role: Role; timeouts: PostgresTimeoutOptions }>;
const TOKEN = /^[0-9a-fA-F]{64}$/u;
const MERCHANT_ID = /^[1-9][0-9]{0,9}$/u;
const CAPS = new Set([0, 2, 3, 6, 9, 12]);
const KNOWN_FAILURES = new Set([
  "invalid_input", "unauthenticated", "membership_denied", "permission_denied", "store_inactive",
  "feature_not_enabled", "durable_authority_invalid", "version_conflict", "operation_mismatch",
  "paytr_ineligible", "unavailable",
]);

function fail(code = "unavailable"): never {
  throw new PaytrProductInstallmentError(code);
}

function checked<T>(parse: () => T, errorCode: string): T {
  try { return parse(); }
  catch { return fail(errorCode); }
}

function integer(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function tokenValid(value: unknown): value is string {
  return typeof value === "string" && value.length === 64 && TOKEN.test(value);
}

function fields(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail();
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== keys.length || keys.some(key => !Object.hasOwn(record, key))) fail();
  return record;
}

function authority(input: AdminAuthority): unknown[] {
  try {
    const a = providerAuthority(input.tenantContext, input.now);
    return [a.storeId, a.principalId, a.membershipId, a.planId, a.planCode, a.planVersion, a.now];
  } catch (caught) {
    return fail(caught instanceof MerchantProviderProfileRepositoryError ? caught.code : "invalid_input");
  }
}

function parseSettings(value: unknown): PaytrProductInstallmentSettings {
  const { enabled, version, eligible, tokenConfigured, profileId, credentialVersion } = fields(value, [
    "enabled", "version", "eligible", "tokenConfigured", "profileId", "credentialVersion",
  ]);
  if (typeof enabled !== "boolean" || typeof eligible !== "boolean" || typeof tokenConfigured !== "boolean"
    || !integer(version, 0) || (profileId === null) !== (credentialVersion === null)
    || (credentialVersion !== null && !integer(credentialVersion, 1))
    || (profileId === null && (eligible || tokenConfigured)) || (enabled && !tokenConfigured)
    || (tokenConfigured && version === 0)) fail();
  return Object.freeze({
    enabled,
    version,
    eligible,
    tokenConfigured,
    profileId: profileId === null ? null : checked(() => commerceUuid(profileId), "unavailable"),
    credentialVersion,
  });
}

export class PostgresPaytrProductInstallmentRepository
  implements PaytrProductInstallmentAdminRepository, PaytrProductInstallmentPublicRepository {
  private readonly options: Options;

  constructor(options: Options) {
    const timeoutKeys = ["poolCheckoutMs", "statementMs", "lockMs", "idleTransactionMs"] as const;
    if (!options?.pool || typeof options.pool.connect !== "function"
      || (options.role !== "celebix_saas_app" && options.role !== "celebix_saas_host_resolver")
      || !options.timeouts || timeoutKeys.some(key => !integer(options.timeouts[key], 1, 60_000))) fail();
    this.options = Object.freeze({ ...options, timeouts: Object.freeze({ ...options.timeouts }) });
  }

  private async rpc(role: Role, readOnly: boolean, text: string, values: unknown[], allowed: readonly string[]): Promise<unknown> {
    if (role !== this.options.role) fail();
    const { pool, timeouts } = this.options;
    let client;
    try { client = await acquirePostgresClient(pool, timeouts.poolCheckoutMs); }
    catch { return fail(); }

    let committing = false;
    try {
      await client.query(readOnly ? "BEGIN READ ONLY" : "BEGIN");
      await client.query(
        "SELECT pg_catalog.set_config('statement_timeout',$1,true),pg_catalog.set_config('lock_timeout',$2,true),pg_catalog.set_config('idle_in_transaction_session_timeout',$3,true)",
        [`${timeouts.statementMs}ms`, `${timeouts.lockMs}ms`, `${timeouts.idleTransactionMs}ms`],
      );
      await client.query(`SET LOCAL ROLE ${role}`);
      const result = await client.query(text, values);
      if (result.rowCount !== 1 || result.rows.length !== 1) fail();
      const { outcome, result_payload } = fields(result.rows[0], ["outcome", "result_payload"]);
      if (typeof outcome !== "string" || !allowed.includes(outcome)) {
        fail(typeof outcome === "string" && KNOWN_FAILURES.has(outcome) ? outcome : "unavailable");
      }
      committing = true;
      await client.query("COMMIT");
      try { client.release(); } catch {}
      return result_payload;
    } catch (caught) {
      let destroy = committing;
      if (!committing) {
        try { await client.query("ROLLBACK"); }
        catch { destroy = true; }
      }
      try { client.release(destroy || undefined); } catch {}
      if (caught instanceof PaytrProductInstallmentError) throw caught;
      return fail();
    }
  }

  async settings(input: AdminAuthority): Promise<PaytrProductInstallmentSettings> {
    const result = await this.rpc(
      "celebix_saas_app", true,
      "SELECT outcome,result_payload FROM saas.paytr_product_installment_admin_get($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::text,$6::bigint,$7::timestamptz)",
      authority(input), ["found"],
    );
    return parseSettings(result);
  }

  async saveSettings(input: SaveSettingsInput): Promise<PaytrProductInstallmentSettings> {
    const { expectedVersion, enabled, token, profileId, credentialVersion } = input;
    if (!integer(expectedVersion, 0, Number.MAX_SAFE_INTEGER - 1) || typeof enabled !== "boolean"
      || (profileId === null) !== (credentialVersion === null) || (enabled && profileId === null)
      || (credentialVersion !== null && !integer(credentialVersion, 1))
      || (token !== null && (!enabled || !tokenValid(token)))) fail("invalid_input");
    const profile = profileId === null ? null : checked(() => commerceUuid(profileId), "invalid_input");
    const operation = checked(() => commerceUuid(input.operationId), "invalid_input");
    const result = parseSettings(await this.rpc(
      "celebix_saas_app", false,
      "SELECT outcome,result_payload FROM saas.paytr_product_installment_admin_save($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::text,$6::bigint,$7::timestamptz,$8::uuid,$9::bigint,$10::boolean,$11::text,$12::uuid,$13::bigint)",
      [...authority(input), operation, expectedVersion, enabled, token, profile, credentialVersion], ["saved", "operation_replayed"],
    ));
    if (result.version !== expectedVersion + 1 || result.enabled !== enabled
      || (enabled && (!result.eligible || result.profileId !== profile || result.credentialVersion !== credentialVersion))) fail();
    return result;
  }

  async getForHost(input: Readonly<{ hostname: string; now: Date }>): Promise<PaytrProductInstallmentPublicConfig | null> {
    const result = await this.rpc(
      "celebix_saas_host_resolver", true,
      "SELECT outcome,result_payload FROM saas.public_paytr_product_installment_config($1::text,$2::timestamptz)",
      checked(() => [commerceHostname(input.hostname), commerceDate(input.now)], "invalid_input"), ["found"],
    );
    if (result === null) return null;
    const { storeId, merchantId, token, maxInstallment } = fields(result, ["storeId", "merchantId", "token", "maxInstallment"]);
    if (typeof merchantId !== "string" || merchantId.trim() !== merchantId || !MERCHANT_ID.test(merchantId)
      || !tokenValid(token) || typeof maxInstallment !== "number" || !CAPS.has(maxInstallment)) fail();
    return Object.freeze({ storeId: checked(() => commerceUuid(storeId), "unavailable"), merchantId, token, maxInstallment });
  }
}
