import {zipSync,strToU8} from 'fflate';
import {buildVerifiedMediaCapsule} from './media-capsule.mjs';
import {bytesToBase64,decodeLoafText,decodeLoafVisualShards} from './binary-formats.mjs';
const roles=new Set(['video','captions','thumbnail','audio']);
const str=(s,n=200)=>typeof s==='string'&&s.trim()&&s.length<=n?s.trim():null;
const id=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(s);
const key=v=>JSON.stringify([v.platform,v.locale]);
function instant(s){if(typeof s!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/.test(s))return null;return Number.isFinite(Date.parse(s))?s:null}
export function audit(input,limit=50){
 if(!Array.isArray(input?.assets)||!Array.isArray(input.variants)||!input.variants.length||input.variants.length>limit||input.assets.length>250)throw Error('Invalid asset or variant count');
 if(new TextEncoder().encode(JSON.stringify(input)).length>262144)throw Error('Manifest exceeds 256 KiB');
 const version=str(input.version,80);if(!version)throw Error('Provide a release version');
 const assets=new Map();
 for(const a of input.assets){if(!id(a?.id)||assets.has(a.id)||!roles.has(a.role))throw Error('Invalid or duplicate asset');assets.set(a.id,a)}
 const results=[],seen=new Set(),used=new Set();
 for(const v of input.variants){
  if(!v||!id(v.platform)||!id(v.locale)||seen.has(key(v)))throw Error('Invalid or duplicate platform/locale variant');seen.add(key(v));
  const issues=[],flag=(code,detail)=>issues.push({code,detail});
  const policy=input.policies?.[v.platform]??{},required=policy.roles??['video','captions','thumbnail'];
  if(!Array.isArray(required)||required.some(r=>!roles.has(r)))throw Error('Invalid required roles');
  if(!str(v.title,500))flag('title','Title is missing.');
  if(!str(v.description,10000))flag('description','Description is missing.');
  for(const [field,max] of [['title',policy.titleMax],['description',policy.descriptionMax]]){
   if(max!==undefined&&(!Number.isInteger(max)||max<1))throw Error('Invalid metadata limit');
   if(max&&typeof v[field]==='string'&&Array.from(v[field]).length>max)flag(field+'-length','Exceeds configured character limit.');
  }
  if(!instant(v.publishAt))flag('schedule','Provide an ISO timestamp with a timezone.');
  if(v.approval?.approved!==true||v.approval?.version!==version)flag('approval','Approval is missing or refers to a different release.');
  if(v.rightsConfirmed!==true)flag('rights','Rights confirmation is missing.');
  if(!Array.isArray(v.assetIds)||v.assetIds.length>20)throw Error('Invalid variant asset IDs');
  const present=new Set(),langs=new Set();
  for(const aid of v.assetIds){
   if(used.has(aid+'|'+key(v)))flag('duplicate-asset','Repeated asset '+String(aid).slice(0,80));used.add(aid+'|'+key(v));
   const a=assets.get(aid);if(!a){flag('missing-asset','Unknown asset '+String(aid).slice(0,80));continue}
   present.add(a.role);
   if(!/^[a-fA-F0-9]{64}$/.test(a.sha256??''))flag('hash','Invalid SHA-256 for '+aid);
   if(!Number.isSafeInteger(a.bytes)||a.bytes<=0)flag('size','Invalid byte size for '+aid);
   if(a.version!==version)flag('asset-version','Stale asset '+aid);
   if(a.role==='captions'){langs.add(a.locale);if(!str(a.locale,80)||a.locale!==v.locale)flag('caption-locale','Caption locale differs for '+aid)}
   if(a.role==='video'&&policy.videoMime&&a.mime!==policy.videoMime)flag('video-mime','Video MIME differs from configured policy.');
  }
  for(const role of required)if(!present.has(role))flag('missing-role','Missing '+role+'.');
  if(policy.captionLocale===true&&!langs.has(v.locale))flag('caption-locale','No captions for the variant locale.');
  results.push({platform:v.platform,locale:v.locale,state:issues.length?'review':'ready-for-review',issues});
 }
 return {schema:'video-distribution-review-v1',version,variants:results,gate:results.some(v=>v.issues.length)?'review':'ready-for-review',limitations:['Checks supplied metadata only. Asset hashes, permissions, approvals and platform acceptance are not independently verified.','Policies are caller-configured. No uploads or publishing actions are performed.']};
}
export function plan(input,limit=50){
 const report=audit(input,limit);
 return {version:report.version,items:report.variants.map((v,i)=>({...v,title:input.variants[i].title,description:input.variants[i].description,publishAt:input.variants[i].publishAt,assetIds:input.variants[i].assetIds})),gate:report.gate};
}
function stable(v){if(Array.isArray(v))return v.map(stable);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])]));return v}
function snapshots(input){
 const assets=new Map(input.assets.map(a=>[a.id,a]));
 return new Map(input.variants.map(v=>[key(v),JSON.stringify(stable({variant:v,assets:v.assetIds.map(id=>assets.get(id)??null)}))]));
}
export function compareReleases(before,after){
 const a=audit(before),b=audit(after),old=new Map(a.variants.map(v=>[key(v),v])),current=new Map(b.variants.map(v=>[key(v),v]));
 const x=snapshots(before),y=snapshots(after);
 const added=[...current].filter(([k])=>!old.has(k)).map(([,v])=>v),removed=[...old].filter(([k])=>!current.has(k)).map(([,v])=>v);
 const changed=[...current].filter(([k,v])=>old.has(k)&&(x.get(k)!==y.get(k)||JSON.stringify(old.get(k))!==JSON.stringify(v))).map(([k,v])=>({before:old.get(k),after:v}));
 return {added,removed,changed,limitations:['Compares supplied variant and referenced asset metadata. It does not inspect asset bytes.']};
}
export async function pack(input,carrier=true,limit=50){
 const report=audit(input,limit),delivery=plan(input,limit),json=JSON.stringify(report,null,2);
 const cell=v=>{let s=String(v??'');if(/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const csv=[['platform','locale','state','issues'],...report.variants.map(v=>[v.platform,v.locale,v.state,v.issues.map(x=>x.code).join('|')])].map(r=>r.map(cell).join(',')).join('\r\n');
 const files={'review.json':strToU8(json),'delivery-plan.json':strToU8(JSON.stringify(delivery,null,2)),'summary.csv':strToU8(csv)};let capsule=null;
 if(carrier){
  const format=input.format??'pngspeak';
  const r=await buildVerifiedMediaCapsule({format,title:'Video distribution review',files:[{path:'distribution/review.json',dataBase64:bytesToBase64(strToU8(json))},{path:'distribution/plan.json',dataBase64:bytesToBase64(files['delivery-plan.json'])}]});
  files['distribution.loaf']=strToU8(r.loaf.text);
  for(const s of r.carrier.shards)files['carrier-'+s.index+(format==='pngspeak'?'.png':'.gif')]=Uint8Array.from(atob(s.dataBase64),c=>c.charCodeAt(0));
  capsule={verified:r.verified,format,shards:r.carrier.totalShards};
 }
 return {report,capsule,zipBase64:bytesToBase64(zipSync(files))};
}
export async function verifyCarrier(input){
 if(input?.format==='loaf')return decodeLoafText(input.text);
 if(!['pngspeak','gptgif'].includes(input?.format)||!Array.isArray(input.shards)||input.shards.length>8)throw Error('Invalid carrier');
 return decodeLoafVisualShards(input.shards.map(dataBase64=>({dataBase64})),input.format);
}
