// Save as api/manage-vendor.js. MVP read uses existing login identity; writes verify password.
import { Pool } from '@neondatabase/serverless';
import crypto from 'node:crypto';
const uuid = s => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
function validPassword(p, stored) {
  if (typeof p !== 'string' || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  return !!salt && /^[0-9a-f]{128}$/i.test(hash || '') && crypto.timingSafeEqual(crypto.scryptSync(p, salt, 64), Buffer.from(hash, 'hex'));
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (!['GET','PATCH'].includes(req.method)) return res.status(405).json({ok:false,error:'Method not allowed'});
  const b=req.body || {}, userId=req.method==='GET'?req.query?.userId:b.userId;
  if(typeof userId !== 'string' || !userId.trim()) return res.status(400).json({ok:false,error:'Missing signed-in user ID'});
  let pool,db;
  try {
    pool=new Pool({connectionString:process.env.DATABASE_URL});db=await pool.connect();
    const {rows:accounts}=await db.query(`SELECT u.vendorid,u.passwordhash,r.roletype FROM users u JOIN userroles ur ON ur.userid=u.id JOIN roles r ON r.id=ur.roleid WHERE u.id::text=$1 AND u.active=TRUE AND r.roletype IN ('Vendor','Admin')`,[userId]);
    if(!accounts.length)return res.status(403).json({ok:false,error:'Vendor or admin required'});
    const admin=accounts.some(a=>a.roletype==='Admin');
    const vendorId=admin && uuid(req.method==='GET'?req.query?.vendorId:b.vendorId) ? (req.method==='GET'?req.query.vendorId:b.vendorId) : accounts.find(a=>a.roletype==='Vendor')?.vendorid;
    if(!uuid(vendorId))return res.status(400).json({ok:false,error:'Vendor required'});
    if(req.method==='PATCH' && !validPassword(b.currentPassword,accounts[0].passwordhash))return res.status(401).json({ok:false,error:'Incorrect password'});
    if(req.method==='PATCH') {
      const name=String(b.businessName||'').trim(),phone=String(b.phone||'').trim();
      if(!name||name.length>100||phone.length>20)return res.status(400).json({ok:false,error:'Invalid business name or phone'});
      await db.query('UPDATE vendors SET businessname=$1,phone=$2,lastupdated=NOW() WHERE id=$3',[name,phone,vendorId]);
    }
    const {rows:vendors}=await db.query(`SELECT v.id,v.businessname AS "businessName",v.phone,v.emailaddress AS "email",v.hourstart AS "hourStart",v.hourend AS "hourEnd",v.estimatedwaitminutes AS "wait",b.boothnumber AS "booth",b.locationdescription AS "location" FROM vendors v LEFT JOIN booths b ON b.id=v.boothid WHERE v.id=$1`,[vendorId]);
    if(!vendors.length)return res.status(404).json({ok:false,error:'Shop not found'});
    const {rows:orders}=await db.query(`SELECT o.id,o.status,o.totalamount AS "totalAmount",o.createdat AS "createdAt",u.firstname||' '||u.lastname AS "studentName" FROM orders o JOIN users u ON u.id=o.userid WHERE o.vendorid=$1 AND o.status<>'Draft' ORDER BY o.createdat DESC LIMIT 500`,[vendorId]);
    const {rows:items}=await db.query(`SELECT oi.orderid AS "orderId",mi.itemname AS "itemName",oi.quantity FROM orderitems oi JOIN orders o ON o.id=oi.orderid JOIN menuitems mi ON mi.id=oi.itemid WHERE o.vendorid=$1 AND o.status<>'Draft'`,[vendorId]);
    const {rows:cuisines}=await db.query(`SELECT DISTINCT c.id,c.cuisinetype AS name FROM vendormenucategories vm JOIN menucuisinetype c ON c.id=vm.cuisinecategoryid WHERE vm.vendorid=$1 ORDER BY name`,[vendorId]);
    return res.status(200).json({ok:true,vendor:vendors[0],cuisines,orders:orders.map(o=>({...o,items:items.filter(i=>i.orderId===o.id)}))});
  }catch(e){console.error('manage-vendor',e);return res.status(500).json({ok:false,error:'Vendor management unavailable'});}finally{if(db)db.release();if(pool)await pool.end();}
}
