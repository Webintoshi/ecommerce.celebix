import "server-only";

import { isIP } from "node:net";
import { isPublicCatalogFeedAddress, validateCatalogFeedUrl } from "../catalog-import/feed-authority.ts";
import {
  CatalogFeedError,
  type CatalogFeedFetcherDependencies,
  readCatalogFeedBody,
  requestPinnedCatalogFeed,
  resolveCatalogFeedAddresses,
} from "../catalog-import/feed-fetcher.ts";
import { parsePusulaCatalog, type PusulaCatalog } from "../pusula/catalog.ts";

const MAX_BYTES = 10 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 10_000;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/u;

export type PusulaConnection = Readonly<{ baseUrl: string; username: string; password: string }>;
export type PusulaConnectionErrorCode =
  | "pusula_connection_invalid"
  | "pusula_credentials_rejected"
  | "pusula_service_unavailable"
  | "pusula_invalid_response"
  | "pusula_response_too_large";

export class PusulaConnectionError extends Error {
  constructor(readonly code: PusulaConnectionErrorCode) { super(code); }
}

function fail(code: PusulaConnectionErrorCode): never {
  throw new PusulaConnectionError(code);
}

function requestDetails(connection: PusulaConnection): { url: string; authorization: string } {
  try {
    const base = new URL(connection.baseUrl);
    if (base.search || base.hash || base.username || base.password || base.protocol !== "https:") {
      return fail("pusula_connection_invalid");
    }
    base.pathname = `${base.pathname.replace(/\/+$/u, "")}/api/Product`;
    const url = validateCatalogFeedUrl(base.href);
    const { username, password } = connection;
    if (!username || username.length > 128 || username.includes(":") || CONTROL.test(username)
      || !password || password.length > 512 || CONTROL.test(password)) return fail("pusula_connection_invalid");
    return { url, authorization: `Basic ${Buffer.from(`${username}:${password}`, "utf8").toString("base64")}` };
  } catch { return fail("pusula_connection_invalid"); }
}

async function readCatalog(
  details: { url: string; authorization: string },
  signal: AbortSignal,
  deps: CatalogFeedFetcherDependencies,
): Promise<PusulaCatalog> {
  const addresses = await (deps.lookup ?? resolveCatalogFeedAddresses)(new URL(details.url).hostname);
  if (addresses.length === 0 || addresses.length > 32 || addresses.some(({ address, family }) =>
    isIP(address) !== family || !isPublicCatalogFeedAddress(address))) return fail("pusula_connection_invalid");
  if (signal.aborted) return fail("pusula_service_unavailable");

  const selected = addresses[0]!;
  const response = await (deps.request ?? requestPinnedCatalogFeed)({
    url: details.url,
    ...selected,
    signal,
    headers: { authorization: details.authorization, accept: "application/json", "user-agent": "Celebix-Pusula/1.0" },
  });
  try {
    if (response.status === 401 || response.status === 403) return fail("pusula_credentials_rejected");
    if (response.status !== 200) return fail("pusula_service_unavailable");
    if (!/^application\/(?:json|[a-z0-9!#$&^_.+-]+\+json)(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?$/iu.test(response.headers.get("content-type") ?? "")) {
      return fail("pusula_invalid_response");
    }
    const raw = await readCatalogFeedBody(response, MAX_BYTES);
    try { return parsePusulaCatalog(JSON.parse(raw)); }
    catch { return fail("pusula_invalid_response"); }
  } finally {
    response.discard?.();
  }
}

export async function fetchPusulaCatalog(
  connection: PusulaConnection,
  dependencies: CatalogFeedFetcherDependencies = {},
): Promise<PusulaCatalog> {
  const details = requestDetails(connection);
  const timeoutMs = dependencies.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > DEFAULT_TIMEOUT_MS) return fail("pusula_connection_invalid");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await Promise.race([
      readCatalog(details, controller.signal, dependencies),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener("abort", () => reject(new PusulaConnectionError("pusula_service_unavailable")), { once: true });
      }),
    ]);
  } catch (error) {
    if (error instanceof PusulaConnectionError) throw error;
    if (error instanceof CatalogFeedError) {
      return fail(error.code === "catalog_feed_response_too_large" ? "pusula_response_too_large" : "pusula_invalid_response");
    }
    return fail("pusula_service_unavailable");
  } finally {
    clearTimeout(timeout);
  }
}
