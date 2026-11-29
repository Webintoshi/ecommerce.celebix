import 'server-only';
import { platformTransaction } from '../platform/database.ts';
import { readPlatformCommerceConfig } from './config.ts';
import { createPlatformIyzicoGateway } from './iyzico.ts';
import { createPlatformCommerceHttpHandler } from './http.ts';
import { createPlatformCommerceService, type NativeCommerceResult } from './service.ts';
import { verifyPlatformIyzicoHppWebhook } from './webhook.ts';

let handler: ((request: Request) => Promise<Response>) | undefined;
export async function executeNativePlatformCommerceCommand(client:{query(text:string,values:unknown[]):Promise<{rows:Record<string,unknown>[]}>},action:string,args:Record<string,unknown>,now=new Date()):Promise<NativeCommerceResult>{
  const guest = 'SELECT outcome,result_payload FROM saas.platform_toshi_license_checkout($1::text,$2::jsonb)';
  const values = [action, JSON.stringify(args)];
  async function native(sql: string, parameters: unknown[]): Promise<NativeCommerceResult> {
    const {rows} = await client.query(sql, parameters);
    const raw = rows[0];
    if (rows.length !== 1 || !raw || Object.keys(raw).sort().join() !== 'outcome,result_payload' || typeof raw.outcome !== 'string')
      throw Error('platform_commerce_unavailable');
    return raw as unknown as NativeCommerceResult;
  }
  let row = action === 'public_test'
    ? await native('SELECT outcome,result_payload FROM saas.platform_checkout_public_test_create($1::timestamptz,$2::uuid,$3::text,$4::text,$5::text)', [now,args.operationId,args.storeSelector,args.sessionDigest,args.ipDigest])
    : await native(action === 'license_create'
      ? guest : 'SELECT outcome,result_payload FROM saas.platform_checkout_machine($1::text,$2::jsonb)', values);
  if (row.outcome === 'not_found' && row.result_payload === null && ['read','begin','initialized','lookup','finish'].includes(action))
    row = await native(guest, values);
  const businessRejections = action === 'public_test' ? ['store_unavailable','rate_limited','operation_mismatch']
    : action === 'license_create' ? ['rate_limited','operation_mismatch'] : [];
  if (!row.result_payload && (row.result_payload !== null || !businessRejections.includes(row.outcome)))
    throw Error('platform_commerce_unavailable');
  return row;
}
function resolveHandler() {
  if (handler) return handler;
  const config = readPlatformCommerceConfig();
  if (!config) return null;
  const service = createPlatformCommerceService({
    gateway: createPlatformIyzicoGateway(config.gateway), dataKey: config.dataKey,
    enablePackageInstallments: config.enablePackageInstallments,
    enableToshiInstallments: config.enableToshiInstallments,
    credentialFingerprint: config.credentialFingerprint, now: () => new Date(),
    verifyWebhook: input => verifyPlatformIyzicoHppWebhook({...input,secretKey:config.gateway.secretKey}),
    command: (action,args) => platformTransaction(true,client=>executeNativePlatformCommerceCommand(client,action,args)),
  });
  handler = createPlatformCommerceHttpHandler({ key: config.bridgeKey, now: () => new Date(), execute: (action,payload) => service.execute(action,payload) });
  return handler;
}
export async function handlePlatformCommerceRequest(request: Request): Promise<Response> {
  try {
    const resolved = resolveHandler();
    if (resolved) return await resolved(request);
  } catch { /* A partial configuration cannot activate financial execution. */ }
  return Response.json({ok:false,error:'service_unavailable'},{status:503,headers:{'cache-control':'no-store, max-age=0','x-content-type-options':'nosniff'}});
}
