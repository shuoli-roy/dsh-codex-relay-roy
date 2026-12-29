import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {isRetryNotice,createRetryNoticeState,observeRetryNotice} from '../codex-retry-notice.mjs';
const contract=JSON.parse(fs.readFileSync(new URL('./fixtures/codex-protocol-contract.json',import.meta.url),'utf8'));
test('official 0.156.1 model list supports the implemented pagination and visibility fields',()=>{assert.equal(contract.codexVersion,'0.156.1');const params=contract.schemas.ModelListParams.properties;assert.ok(params.cursor.type.includes('string'));assert.ok(params.limit.type.includes('integer'));assert.ok(params.includeHidden.type.includes('boolean'));assert.ok(contract.schemas.ModelListResponse.properties.data);assert.ok(contract.schemas.ModelListResponse.properties.nextCursor);});
test('real official ErrorNotification ownership + willRetry are required and drive safe projection',()=>{
 const schema=contract.schemas.ErrorNotification;for(const name of ['error','threadId','turnId','willRetry'])assert.ok(schema.required.includes(name));
 const message={method:'error',params:{error:{message:'No English retry prose required'},threadId:'T',turnId:'U',willRetry:true}};
 assert.equal(isRetryNotice(message),true);const state=createRetryNoticeState('S','T');assert.ok(observeRetryNotice(state,message,'U',{warn:()=>{}}));
 assert.equal(isRetryNotice({...message,params:{...message.params,willRetry:false}}),false);
});
