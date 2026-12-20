import {pack} from '../core.mjs';
const $=id=>document.getElementById(id);
function act(f){return async()=>{try{await f()}catch(e){$('status').textContent=e.message}}}
function read(){return JSON.parse($('input').value)}
function save(s){const b=Uint8Array.from(atob(s),c=>c.charCodeAt(0)),u=URL.createObjectURL(new Blob([b],{type:'application/zip'}));const a=document.createElement('a');a.href=u;a.download='video-distribution-evidence.zip';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
$('sample').onclick=()=>{
 const version='v1',hash='a'.repeat(64);
 const assets=[{id:'video',role:'video',version,sha256:hash,bytes:1000,mime:'video/mp4'},{id:'captions-en',role:'captions',locale:'en',version,sha256:hash,bytes:100},{id:'thumb',role:'thumbnail',version,sha256:hash,bytes:200}];
 const variants=[{platform:'web',locale:'en',title:'Demo release',description:'Synthetic example',publishAt:'2026-12-21T12:00:00Z',approval:{approved:true,version},rightsConfirmed:true,assetIds:['video','captions-en','thumb']}];
 $('input').value=JSON.stringify({version,assets,variants,policies:{web:{roles:['video','captions','thumbnail'],videoMime:'video/mp4',captionLocale:true,titleMax:100}}},null,2);
};
$('file').onchange=act(async()=>{const f=$('file').files[0];if(!f||f.size>262144)throw Error('Manifest exceeds limit');$('input').value=await f.text()});
$('local').onclick=act(async()=>{const r=await pack(read(),false,3);$('status').textContent=JSON.stringify(r.report,null,2);save(r.zipBase64)});
async function post(path,session){const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json',...(session?{'stripe-checkout-session':session}:{})},body:JSON.stringify(read())});const j=await r.json();if(!r.ok)throw Error(j.error||'Request failed');return j}
$('checkout').onclick=act(async()=>{const r=await post('/v1/checkout');$('pay').href=r.checkoutUrl;$('pay').hidden=false;$('session').value=r.sessionId});
$('verify').onclick=act(async()=>{const r=await post('/v1/stripe-report',$('session').value);save(r.zipBase64)});
$('sample').click();
