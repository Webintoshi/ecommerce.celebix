import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlatformCommerceService } from './service.ts';
import { commerceDigest, sealCommercePayload } from './security.ts';

const ORDER='c4973846-bd22-434e-9b3b-a7d73ff7780a', ATTEMPT='9c235982-90a8-4a54-8ea7-b69759cf282c';
const KEY=Buffer.alloc(32,31), FINGERPRINT='a'.repeat(64), SESSION='b'.repeat(64), TOKEN='f4c65fb6-8846-44eb-8d0b-02ec9b91f8ac';
const order={orderId:ORDER,storeId:'861db050-3883-4476-828b-af5cf9325b07',storeName:'Test mağazası',storeSlug:'test-magazasi',kind:'tool',offerId:'contact_widget',offerName:'İletişim balonu',term:'once',netCents:99000,vatBps:2000,vatCents:19800,totalCents:118800,currency:'TRY',status:'processing',createdAt:'2026-10-26T10:00:00Z',expiresAt:'2026-10-27T10:00:00Z',attempt:{attemptId:ATTEMPT,status:'initializing'}};
const buyer={id:ORDER,name:'Ada',surname:'Örnek',identityNumber:'74300864791',email:'buyer@example.test',gsmNumber:'+905551112233',registrationAddress:'Örnek Mahallesi No 1',city:'Ordu',country:'Turkey'};
const start={orderId:ORDER,sessionDigest:SESSION,attemptId:ATTEMPT,buyer,ip:'203.0.113.20'};
const provider={token:TOKEN,paymentPageUrl:`https://cpp.iyzipay.com/?token=${TOKEN}&lang=tr`,expiresAt:'2026-10-26T10:30:00Z',credentialFingerprint:FINGERPRINT};
const attempt=(status='initializing')=>({attemptId:ATTEMPT,status,requestDigest:'c'.repeat(64),sealedBuyer:sealCommercePayload({buyer,ip:start.ip,credentialFingerprint:FINGERPRINT},KEY,`buyer:${ATTEMPT}`),tokenDigest:null as string|null,sealedProvider:null as string|null,expiresAt:null as string|null});
const ready=()=>({...attempt('ready'),tokenDigest:commerceDigest(TOKEN),sealedProvider:sealCommercePayload(provider,KEY,`provider:${ATTEMPT}`),expiresAt:provider.expiresAt});
const config=(command:any,gateway:any)=>({command,gateway,dataKey:KEY,credentialFingerprint:FINGERPRINT,now:()=>new Date('2026-10-26T10:05:00Z')});

const licenseOrder = {...order, storeId:null, storeName:'Celebix', kind:'toshi_license', offerId:'toshi-annual-license',
 offerName:'Toshi Kullanım Bedeli', term:'annual', netCents:19203690, vatBps:2000, vatCents:3840738, totalCents:23044428};

test('public license checkout is storeless and only exposes the fixed annual offer', async () => {
 const input = {operationId:ATTEMPT, sessionDigest:SESSION, ipDigest:'d'.repeat(64)};
 const calls: unknown[] = [];
 const service = createPlatformCommerceService(config(async(action:string,args:unknown)=>{
  calls.push({action,args});
  return {outcome:'created',result_payload:{order:{...licenseOrder,status:'pending'},attempt:null}};
 },{}));
 const result = await service.execute('license_create',input);
 assert.equal(result.status,'created');
 if(result.status==='created') {
  assert.equal(result.order.storeId,null);
  assert.equal(result.order.kind,'toshi_license');
  assert.equal(result.order.totalCents,23044428);
  assert.equal(result.order.state,'created');
 }
 for(const invalid of [{...input,totalCents:100},{...input,storeId:ORDER},{...input,offerId:'toshi-500'},{...input,ipDigest:'forged'}]) {
  await assert.rejects(service.execute('license_create',invalid));
 }
 assert.deepEqual(calls,[{action:'license_create',args:input}]);
});

test('guest license initializes installments and settles the exact verified gross amount', async () => {
 const calls: {action:string,args:Record<string,unknown>}[] = [];
 const service = createPlatformCommerceService(config(async(action:string,args:Record<string,unknown>)=>{
  calls.push({action,args});
  if (action==='begin') return {outcome:'initialization_claimed',result_payload:{order:licenseOrder,attempt:{...attempt(), allowInstallments:true}}};
  if (action==='finish') return {outcome:'fulfilled',result_payload:{order:{...licenseOrder,status:'fulfilled'},attempt:{...ready(),allowInstallments:true}}};
  return {outcome:'found',result_payload:{order:licenseOrder,attempt:{...ready(),allowInstallments:true}}};
 }, {
  initialize:async(input:Record<string,unknown>)=>{
   assert.equal(input.allowInstallments,true);
   assert.equal(input.totalCents,23044428);
   return {status:'ready',...provider};
  },
  retrieve:async(input:Record<string,unknown>)=>{
   assert.equal(input.allowInstallments,true);
   return {status:'payment',paymentStatus:'approved',paymentId:'1267890',token:TOKEN,paidPriceCents:28000000,installmentCount:9,
    itemTransactions:[{itemId:ORDER,paymentTransactionId:'987654',priceCents:23044428,paidPriceCents:28000000}]};
  }
 }));
 assert.equal((await service.execute('start',start)).status,'ready');
 assert.deepEqual(await service.execute('callback',{attemptId:ATTEMPT,token:TOKEN}),{orderId:ORDER,state:'approved'});
 const settings = calls.find(call=>call.action==='finish')?.args;
 assert.equal(settings?.priceCents,23044428);
 assert.equal(settings?.paidPriceCents,28000000);
 assert.equal(settings?.installmentCount,9);
});

test('public test creates only a fixed one-credit order from exact server-attested fields without payment dispatch',async()=>{
 const input={operationId:ORDER,storeSelector:'test-magazasi',sessionDigest:SESSION,ipDigest:'d'.repeat(64)},calls:any[]=[];
 const selected={...order,kind:'toshi_credit',offerId:'toshi-test-1',offerName:'Toshi 1 Kredi',netCents:83,vatCents:17,totalCents:100,status:'pending',attempt:null};
 const service=createPlatformCommerceService(config(async(action:any,args:any)=>{calls.push({action,args});return{outcome:'created',result_payload:{order:selected,attempt:null}};},{initialize:async()=>assert.fail('must not call payment provider'),retrieve:async()=>assert.fail('must not retrieve')}));
 const result=await service.execute('public_test' as never,input);assert.equal((result as any).status,'created');assert.equal((result as any).order.totalCents,100);assert.equal((result as any).order.offerId,'toshi-test-1');
 assert.deepEqual(calls,[{action:'public_test',args:input}]);
 for(const bad of [{...input,storeId:ORDER},{...input,totalCents:1},{...input,offerId:'toshi-500'},{...input,storeSelector:'https://evil.test/'},{...input,ipDigest:'forged'}])await assert.rejects(service.execute('public_test' as never,bad));
 assert.equal(calls.length,1);
});
test('public test exposes only closed business rejections and rejects a wrong native offer',async()=>{
 const input={operationId:ORDER,storeSelector:'test-magazasi',sessionDigest:SESSION,ipDigest:'d'.repeat(64)};
 for(const code of ['store_unavailable','rate_limited','operation_mismatch']){
  const service=createPlatformCommerceService(config(async()=>({outcome:code,result_payload:null}),{}));
  assert.deepEqual(await service.execute('public_test' as never,input),{status:'rejected',code});
 }
 for(const selected of [order,{...order,kind:'toshi_credit',offerId:'toshi-test-1',netCents:1,vatCents:0,totalCents:1}]){
  const service=createPlatformCommerceService(config(async()=>({outcome:'created',result_payload:{order:selected,attempt:null}}),{}));
  await assert.rejects(service.execute('public_test' as never,input));
 }
});

test('a ready attempt resumes its own provider page without another initialize call',async()=>{
 let initialized=0;
 const service=createPlatformCommerceService(config(async()=>({outcome:'attempt_replayed',result_payload:{order,attempt:ready()}}),{initialize:async()=>{initialized++;throw Error('must not initialize');},retrieve:async()=>({status:'unknown'})}));
 assert.deepEqual(await service.execute('start',start),{status:'ready',paymentUrl:provider.paymentPageUrl});
 assert.equal(initialized,0);
});

test('an ambiguous provider initialization is recorded once and never automatically retried',async()=>{
 let initialized=0;const commands:any[]=[];
 const service=createPlatformCommerceService(config(async(action:any,args:any)=>{commands.push({action,args});return {outcome:action==='begin'?'initialization_claimed':'initialized',result_payload:{order,attempt:attempt()}};},{initialize:async()=>{initialized++;return{status:'unknown',code:'provider_unavailable'};},retrieve:async()=>({status:'unknown'})}));
 assert.deepEqual(await service.execute('start',start),{status:'unknown',code:'provider_unavailable'});
 assert.equal(initialized,1);
 assert.equal(commands[1].action,'initialized');assert.equal(commands[1].args.status,'unknown');
 assert.equal(JSON.stringify(commands).includes(buyer.identityNumber),false);
});

test('an unverified callback never settles a purchase or selects a latest order',async()=>{
 const commands:string[]=[];
 const service=createPlatformCommerceService(config(async(action:any)=>{commands.push(action);return{outcome:'found',result_payload:{order,attempt:ready()}};},{initialize:async()=>{throw Error();},retrieve:async()=>({status:'unknown',code:'provider_unavailable'})}));
 assert.deepEqual(await service.execute('callback',{attemptId:ATTEMPT,token:TOKEN}),{orderId:ORDER,state:'pending'});
 assert.deepEqual(commands,['lookup']);
});

test('signed approval is bound to the exact order, attempt and gross amount before native fulfillment',async()=>{
 const commands:any[]=[];
 const service=createPlatformCommerceService(config(async(action:any,args:any)=>{commands.push({action,args});return {outcome:action==='finish'?'fulfilled':'found',result_payload:{order:{...order,status:action==='finish'?'fulfilled':'processing'},attempt:ready()}};},{initialize:async()=>{throw Error();},retrieve:async()=>({status:'payment',paymentStatus:'approved',paymentId:'1267890',token:TOKEN,paidPriceCents:118800,installmentCount:1,itemTransactions:[{itemId:ORDER,paymentTransactionId:'987654',priceCents:118800,paidPriceCents:118800}]})}));
 assert.deepEqual(await service.execute('callback',{attemptId:ATTEMPT,token:TOKEN}),{orderId:ORDER,state:'approved'});
 const proof=commands[1].args;
 assert.equal(proof.orderId,ORDER);assert.equal(proof.attemptId,ATTEMPT);assert.equal(proof.tokenDigest,commerceDigest(TOKEN));
 assert.equal(proof.priceCents,118800);assert.equal(proof.paidPriceCents,118800);assert.equal(proof.currency,'TRY');assert.equal(proof.fraudStatus,1);
 assert.deepEqual(proof.itemTransactions,[{itemId:ORDER,transactionId:'987654',priceCents:118800,paidPriceCents:118800}]);
});

test('only a package or Toshi attempt authorized at creation opens installments', async () => {
 const packageOrder = {...order, kind:'package', offerId:'growth', term:'monthly'};
 const creditOrder = {...order, kind:'toshi_credit', offerId:'toshi-500'};
 for (const [selected, allowed] of [[packageOrder, true], [creditOrder, true], [order, false]] as const) {
  let authorized = false;
  const service = createPlatformCommerceService({
   ...config(async (action: string, args: Record<string, unknown>) => {
    if (action === 'begin') {
     assert.equal(args.allowInstallments, true);
     assert.equal(args.allowToshiInstallments, true);
    }
    return {outcome: action === 'begin' ? 'initialization_claimed' : 'initialized', result_payload: {order: selected, attempt: {...attempt(), allowInstallments: allowed}}};
   }, {initialize: async (input: Record<string, unknown>) => {
    authorized = input.allowInstallments === true;
    return {status:'ready', ...provider};
   }}),
   enablePackageInstallments:true,
   enableToshiInstallments:true,
  });
  assert.equal((await service.execute('start', start)).status, 'ready');
  assert.equal(authorized, allowed);
 }
});

for (const kind of ['package', 'toshi_credit'] as const) test(`${kind} callbacks settle the verified charged amount after installments are switched off`, async () => {
 const selectedOrder = kind === 'package' ? {...order, kind, offerId:'growth', term:'monthly'} : {...order, kind, offerId:'toshi-500'};
 const commands: Record<string, unknown>[] = [];
 const service = createPlatformCommerceService(config(async (action: string, args: Record<string, unknown>) => {
  if (action === 'finish') commands.push(args);
  return {outcome: action === 'finish' ? 'fulfilled' : 'found', result_payload: {
   order: {...selectedOrder, status: action === 'finish' ? 'fulfilled' : 'processing'}, attempt: {...ready(), allowInstallments: true}
  }};
 }, {retrieve: async (input: Record<string, unknown>) => {
  assert.equal(input.allowInstallments, true);
  return {status:'payment', paymentStatus:'approved', paymentId:'1267890', token:TOKEN, paidPriceCents:126400, installmentCount:3,
   itemTransactions:[{itemId:ORDER, paymentTransactionId:'987654', priceCents:118800, paidPriceCents:126400}]};
 }}));
 assert.deepEqual(await service.execute('callback', {attemptId:ATTEMPT, token:TOKEN}), {orderId:ORDER, state:'approved'});
 assert.equal(commands[0]?.priceCents, 118800);
 assert.equal(commands[0]?.paidPriceCents, 126400);
 assert.equal(commands[0]?.installmentCount, 3);
});

test('read returns only the public order and never the encrypted buyer, bank token or credential fingerprint',async()=>{
 const service=createPlatformCommerceService(config(async()=>({outcome:'found',result_payload:{order:{...order,status:'fulfilled'},attempt:ready()}}),{initialize:async()=>{throw Error();},retrieve:async()=>{throw Error();}}));
 const result=await service.execute('read',{orderId:ORDER,sessionDigest:SESSION});
 assert.equal(result.order.id,ORDER);assert.equal(result.order.state,'approved');
 for(const privateValue of [buyer.identityNumber,TOKEN,FINGERPRINT,'sealedBuyer','sealedProvider'])assert.equal(JSON.stringify(result).includes(privateValue),false);
});

test('rotated credentials and altered ciphertext cannot resume or settle a prior payment',async()=>{
 const corrupt={...ready(),sealedProvider:sealCommercePayload({...provider,credentialFingerprint:'d'.repeat(64)},KEY,`provider:${ATTEMPT}`)};
 const service=createPlatformCommerceService(config(async()=>({outcome:'attempt_replayed',result_payload:{order,attempt:corrupt}}),{initialize:async()=>{throw Error();},retrieve:async()=>{throw Error();}}));
 await assert.rejects(service.execute('start',start),/platform_commerce_unavailable/);
});

test('a verified callback recovers an ambiguous initialization without another initialize',async()=>{
 const commands:any[]=[];
 const service=createPlatformCommerceService(config(async(action:any,args:any)=>{commands.push({action,args});return{outcome:action==='finish'?'pending':'found',result_payload:{order,attempt:attempt('unknown')}};},{initialize:async()=>{throw Error('must not initialize');},retrieve:async()=>({status:'payment',paymentStatus:'pending',paymentId:'1267890',token:TOKEN,paidPriceCents:118800,installmentCount:1,itemTransactions:[{itemId:ORDER,paymentTransactionId:'987654',priceCents:118800,paidPriceCents:118800}]})}));
 assert.deepEqual(await service.execute('callback',{attemptId:ATTEMPT,token:TOKEN}),{orderId:ORDER,state:'pending'});
 assert.equal(typeof commands[1].args.sealedProvider,'string');
 assert.equal(commands[1].args.sealedProvider.includes(TOKEN),false);
});

test('a lost start response can resume the same ready payment from a scoped read',async()=>{
 let initialized=0;
 const service=createPlatformCommerceService(config(async()=>({outcome:'found',result_payload:{order,attempt:ready()}}),{initialize:async()=>{initialized++;throw Error();},retrieve:async()=>({status:'unknown',code:'provider_unavailable'})}));
 const result=await service.execute('read',{orderId:ORDER,sessionDigest:SESSION});
 assert.equal(result.order.paymentUrl,provider.paymentPageUrl);assert.equal(initialized,0);
});

for (const status of ['failed','fulfilled'] as const) test(`a late callback for a different pending attempt is reconciled when the order is ${status}`,async()=>{
 const commands:string[]=[];
 const service=createPlatformCommerceService(config(async(action:any)=>{commands.push(action);return{outcome:action==='finish'?'paid_review':'found',result_payload:{order:{...order,status:action==='finish'?'paid_review':status},attempt:ready()}};},{initialize:async()=>{throw Error();},retrieve:async()=>({status:'payment',paymentStatus:'approved',paymentId:'1267890',token:TOKEN,paidPriceCents:118800,installmentCount:1,itemTransactions:[{itemId:ORDER,paymentTransactionId:'987654',priceCents:118800,paidPriceCents:118800}]})}));
 assert.deepEqual(await service.execute('callback',{attemptId:ATTEMPT,token:TOKEN}),{orderId:ORDER,state:'review'});
 assert.deepEqual(commands,['lookup','finish']);
});

test('a valid webhook only acknowledges a bank-verified result and native settlement',async()=>{
 const calls:string[]=[];
 const service=createPlatformCommerceService({...config(async(action:any)=>{calls.push(action);return{outcome:action==='finish'?'fulfilled':'found',result_payload:{order:{...order,status:action==='finish'?'fulfilled':'processing'},attempt:ready()}};},{initialize:async()=>{throw Error();},retrieve:async()=>({status:'payment',paymentStatus:'approved',paymentId:'1267890',token:TOKEN,paidPriceCents:118800,installmentCount:1,itemTransactions:[{itemId:ORDER,paymentTransactionId:'987654',priceCents:118800,paidPriceCents:118800}]})}),verifyWebhook:()=>({attemptId:ATTEMPT,token:TOKEN})});
 assert.deepEqual(await service.execute('webhook',{body:'{}',signature:'a'.repeat(64)}),{ok:true});
 assert.deepEqual(calls,['lookup','finish']);
});

test('a webhook is not acknowledged during an uncertain bank retrieval so iyzico can retry',async()=>{
 const calls:string[]=[];
 const service=createPlatformCommerceService({...config(async(action:any)=>{calls.push(action);return{outcome:'found',result_payload:{order,attempt:ready()}};},{initialize:async()=>{throw Error();},retrieve:async()=>({status:'unknown',code:'provider_unavailable'})}),verifyWebhook:()=>({attemptId:ATTEMPT,token:TOKEN})});
 await assert.rejects(service.execute('webhook',{body:'{}',signature:'a'.repeat(64)}),/platform_commerce_unavailable/);
 assert.deepEqual(calls,['lookup']);
});

test('an invalid webhook signature cannot look up or settle a purchase',async()=>{
 let commands=0;
 const service=createPlatformCommerceService({...config(async()=>{commands++;throw Error();},{initialize:async()=>{throw Error();},retrieve:async()=>{throw Error();}}),verifyWebhook:()=>null});
 await assert.rejects(service.execute('webhook',{body:'{}',signature:'a'.repeat(64)}),/platform_commerce_unavailable/);
 assert.equal(commands,0);
});

test('credit purchase reads expose the fixed credit offer kind through the existing checkout flow',async()=>{
 const creditOrder={...order,kind:'toshi_credit',offerId:'toshi-500',offerName:'500 Toshi kredisi',netCents:24900,vatCents:4980,totalCents:29880,status:'fulfilled'};
 const service=createPlatformCommerceService(config(async()=>({outcome:'found',result_payload:{order:creditOrder,attempt:ready()}}),{initialize:async()=>{throw Error();},retrieve:async()=>{throw Error();}}));
 const result=await service.execute('read',{orderId:ORDER,sessionDigest:SESSION});
 assert.equal(result.order.kind,'toshi_credit');assert.equal(result.order.offerId,'toshi-500');assert.equal(result.order.totalCents,29880);assert.equal(result.order.state,'approved');
});
