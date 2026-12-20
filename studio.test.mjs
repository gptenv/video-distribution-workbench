import test from 'node:test';
import assert from 'node:assert/strict';
import {audit,plan,compareReleases,pack} from './core.mjs';
import worker from './worker.mjs';
const version='v1',hash='a'.repeat(64);
const input={version,assets:[{id:'video',role:'video',version,sha256:hash,bytes:10,mime:'video/mp4'},{id:'caption',role:'captions',locale:'en',version,sha256:hash,bytes:5},{id:'thumb',role:'thumbnail',version,sha256:hash,bytes:8}],variants:[{platform:'web',locale:'en',title:'Demo',description:'Example',publishAt:'2026-12-21T12:00:00Z',approval:{approved:true,version},rightsConfirmed:true,assetIds:['video','caption','thumb']}],policies:{web:{captionLocale:true,videoMime:'video/mp4'}}};
test('reviews metadata and plans delivery',()=>{
 assert.equal(audit(input).gate,'ready-for-review');assert.equal(plan(input).items.length,1);
 const v=structuredClone(input);v.variants[0].approval.version='v0';v.assets[1].locale='fr';
 assert.ok(audit(v).variants[0].issues.some(x=>x.code==='approval'));assert.ok(audit(v).variants[0].issues.some(x=>x.code==='caption-locale'));
});
test('compares changed asset hashes even when review findings match',()=>{
 const v=structuredClone(input);v.assets[0].sha256='b'.repeat(64);assert.equal(compareReleases(input,v).changed.length,1);
});
test('verified capsule and free preview',async()=>{
 const r=await pack(input,true);assert.ok(r.capsule.verified);
 const response=await worker.fetch(new Request('https://example.com/v1/preview',{method:'POST',body:JSON.stringify(input)}));assert.equal(response.status,200);
});
