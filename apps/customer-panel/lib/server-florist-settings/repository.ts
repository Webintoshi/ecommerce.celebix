import "server-only";
import type { TenantContext } from "@celebix/saas-contracts";
import { catalogAuthority } from "../../../../packages/saas-data/src/catalog/validation.ts";
import {
  acquirePostgresClient,
  type PostgresPoolLike,
  type PostgresTimeoutOptions,
} from "../../../../packages/saas-data/src/postgres/pool.ts";
import {
  parseFloristSettings,
  type FloristSettingsUpdate,
  type StoredFloristSettings,
} from "../florist-settings.ts";

type Authority = Readonly<{ tenantContext: TenantContext; now: Date }>;

export interface FloristSettingsRepository {
  get(input: Authority): Promise<StoredFloristSettings>;
  save(input: Authority & FloristSettingsUpdate): Promise<StoredFloristSettings>;
}

export class FloristSettingsRepositoryError extends Error {
  constructor(readonly code: string) {
    super("florist_settings_repository_error");
    this.name = "FloristSettingsRepositoryError";
  }
}

const SETTINGS_GET = "SELECT outcome, result_payload FROM saas.merchant_florist_settings_get($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::text,$6::bigint,$7::timestamptz)";
const SETTINGS_SAVE = "SELECT outcome, result_payload FROM saas.merchant_florist_settings_save($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::text,$6::bigint,$7::timestamptz,$8::bigint,$9::jsonb)";

export function createPostgresFloristSettingsRepository({
  pool, timeouts,
}: Readonly<{ pool: PostgresPoolLike; timeouts: PostgresTimeoutOptions }>): FloristSettingsRepository {
  async function readOrWrite(input: Authority, update?: FloristSettingsUpdate): Promise<StoredFloristSettings> {
    const authority = catalogAuthority(input.tenantContext, input.now);
    const args: unknown[] = [
      authority.storeId, authority.principalId, authority.membershipId, authority.planId,
      authority.planCode, authority.planVersion, authority.now,
    ];
    if (update) args.push(update.expectedVersion, JSON.stringify(update.settings));
    const client = await acquirePostgresClient(pool, timeouts.poolCheckoutMs);
    let committing = false;
    let destroy = false;
    try {
      await client.query(update ? "BEGIN" : "BEGIN READ ONLY");
      await client.query(
        "SELECT pg_catalog.set_config('statement_timeout',$1,true),pg_catalog.set_config('lock_timeout',$2,true),pg_catalog.set_config('idle_in_transaction_session_timeout',$3,true)",
        [`${timeouts.statementMs}ms`, `${timeouts.lockMs}ms`, `${timeouts.idleTransactionMs}ms`],
      );
      await client.query("SET LOCAL ROLE celebix_saas_app");
      const result = await client.query(update ? SETTINGS_SAVE : SETTINGS_GET, args);
      const row = result.rows.length === 1 ? result.rows[0] : undefined;
      if (row?.outcome === "forbidden") throw new FloristSettingsRepositoryError("membership_denied");
      if (row?.outcome === "invalid_input" || row?.outcome === "version_conflict") {
        throw new FloristSettingsRepositoryError(row.outcome);
      }
      if (row?.outcome !== (update ? "updated" : "found")) throw new FloristSettingsRepositoryError("unavailable");
      const settings = parseFloristSettings(row?.result_payload);
      if (update && settings.version !== update.expectedVersion + 1) throw new FloristSettingsRepositoryError("unavailable");
      committing = true;
      await client.query("COMMIT");
      return settings;
    } catch (caught) {
      if (committing) destroy = true;
      else {
        try {
          await client.query("ROLLBACK");
        } catch {
          destroy = true;
        }
      }
      throw caught;
    } finally {
      client.release(destroy || undefined);
    }
  }

  return Object.freeze({
    get: (input: Authority) => readOrWrite(input),
    save: (input: Authority & FloristSettingsUpdate) => readOrWrite(input, input),
  });
}
