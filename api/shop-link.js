import { Pool } from '@neondatabase/serverless';
import crypto from 'node:crypto';
import tokenUtils from './shop-token.js';
const { encryptShopId } = tokenUtils;
const uuid = s => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
function validPassword(p, stored) {
  if (typeof p !== 'string' || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  return !!salt && /^[0-9a-f]{128}$/i.test(hash || '') && crypto.timingSafeEqual(crypto.scryptSync(p, salt, 64), Buffer.from(hash, 'hex'));
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({ok:false,error:'Method not allowed'});
  const {userId,shopId,password}=req.body||{};
  if(!uuid(userId)||!uuid(shopId))return res.status(400).json({ok:false,error:'Invalid request'});
  const pool=new Pool({connectionString:process.env.DATABASE_URL});
  try{
    const {rows}=await pool.query(`SELECT u.passwordhash FROM users u JOIN userroles ur ON ur.userid=u.id JOIN roles r ON r.id=ur.roleid WHERE u.id=$1 AND u.active=TRUE AND r.roletype='Administrator' LIMIT 1`,[userId]);
    if(!rows.length||!validPassword(password,rows[0].passwordhash))return res.status(403).json({ok:false,error:'Administrator authentication failed'});
    const {rows:shops}=await pool.query('SELECT id FROM vendors WHERE id=$1',[shopId]);
    if(!shops.length)return res.status(404).json({ok:false,error:'Shop not found'});
    return res.status(200).json({ok:true,token:encryptShopId(shopId)});
  }catch(e){console.error('shop-link',e);return res.status(500).json({ok:false,error:'Unable to create shop link'});}
  finally{await pool.end();}
}
