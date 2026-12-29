// Save as lib/session.js. Signed session cookie, no new API route.
import crypto from 'node:crypto';
const NAME='cfl_session';
const secret=()=>{if(!process.env.SESSION_SECRET)throw Error('SESSION_SECRET missing');return process.env.SESSION_SECRET;};
const sign=s=>crypto.createHmac('sha256',secret()).update(s).digest('base64url');
export function issueSession(res,userId,remember=false){
 const ttl=remember?30*86400:8*3600;
 const payload=Buffer.from(JSON.stringify({sub:userId,exp:Math.floor(Date.now()/1000)+ttl})).toString('base64url');
 res.setHeader('Set-Cookie',`${NAME}=${payload}.${sign(payload)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${ttl}`);
}
export function clearSession(res){res.setHeader('Set-Cookie',`${NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);}
export function readSession(req){
 const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(NAME+'='))?.slice(NAME.length+1);
 if(!raw)return null;
 const [payload,mac,...extra]=raw.split('.');if(!payload||!mac||extra.length)return null;
 const expected=sign(payload),a=Buffer.from(mac),b=Buffer.from(expected);
 if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return null;
 try{const data=JSON.parse(Buffer.from(payload,'base64url').toString());if(!/^[0-9a-f-]{36}$/i.test(data.sub)||!Number.isInteger(data.exp)||data.exp<=Date.now()/1000)return null;return data.sub;}catch{return null;}
}
