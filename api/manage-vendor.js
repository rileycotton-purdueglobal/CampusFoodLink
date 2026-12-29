// Save as api/manage-vendor.js. MVP read uses existing login identity; writes verify password.
import { Pool } from '@neondatabase/serverless';
import crypto from 'node:crypto';
import { decryptShopToken, encryptShopId } from '../lib/shop-token.js';

const uuid = s => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
function validPassword(p, stored) {
  if (typeof p !== 'string' || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  return !!salt && /^[0-9a-f]{128}$/i.test(hash || '') && crypto.timingSafeEqual(crypto.scryptSync(p, salt, 64), Buffer.from(hash, 'hex'));
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (!['GET','PATCH','POST'].includes(req.method)) return res.status(405).json({ok:false,error:'Method not allowed'});
  const b=req.body || {}, userId=req.method==='GET'?req.query?.userId:b.userId;
  if(typeof userId !== 'string' || !userId.trim()) return res.status(400).json({ok:false,error:'Missing signed-in user ID'});
  let pool,db,tx=false;
  try {
    pool=new Pool({connectionString:process.env.DATABASE_URL});db=await pool.connect();
    const {rows:accounts}=await db.query(`SELECT u.vendorid,u.passwordhash,r.roletype FROM users u JOIN userroles ur ON ur.userid=u.id JOIN roles r ON r.id=ur.roleid WHERE u.id=$1 AND u.active=TRUE AND r.roletype IN ('Vendor','Administrator')`,[userId]);
      if(!accounts.length)return res.status(403).json({ok:false,error:'Vendor or administrator required'});
      const isAdmin=accounts.some(a=>a.roletype==='Administrator');
      const shopToken=req.method==='GET'?req.query?.shop:b.shop;
        if(shopToken && (req.method==='GET'?req.query?.vendorId:b.vendorId))return res.status(400).json({ok:false,error:'Conflicting shop selectors'});
        let selectedVendorId;
        try { selectedVendorId=shopToken?decryptShopToken(shopToken):undefined; }catch{return res.status(400).json({ok:false,error:'Invalid shop token'});}
        if(b.action==='issueShopToken' && req.method==='POST'){
          if(!isAdmin)return res.status(403).json({ok:false,error:'Administrator required'});
          if(!uuid(b.vendorId))return res.status(400).json({ok:false,error:'Invalid shop ID'});
          if(!validPassword(b.currentPassword,accounts[0].passwordhash))return res.status(401).json({ok:false,error:'Incorrect password'});
          const {rows:exists}=await db.query('SELECT id FROM vendors WHERE id=$1',[b.vendorId]);
          if(!exists.length)return res.status(404).json({ok:false,error:'Shop not found'});
          return res.status(200).json({ok:true,shop:encryptShopId(b.vendorId)});
        }
      let vendorId=accounts.find(a=>a.roletype==='Vendor')?.vendorid;
      if(selectedVendorId){
        if(!isAdmin)return res.status(403).json({ok:false,error:'Administrator required for shop selection'});
        if(!uuid(selectedVendorId))return res.status(400).json({ok:false,error:'Invalid shop ID'});
        vendorId=selectedVendorId;
      }
      if(!vendorId)return res.status(403).json({ok:false,error:'No shop assigned'});
      // Administrator reads and all writes require password verification.
      const password=b.currentPassword;
      if((selectedVendorId||req.method!=='GET')&&!validPassword(password,accounts[0].passwordhash))return res.status(401).json({ok:false,error:'Incorrect password'});
    if(req.method==='PATCH') {
      const name=String(b.businessName||'').trim(),phone=String(b.phone||'').trim();
      const hourStart=String(b.hourStart||'').trim(),hourEnd=String(b.hourEnd||'').trim();
      if(!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(hourStart)||!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(hourEnd))return res.status(400).json({ok:false,error:'Invalid shop hours'});
      if(!name||name.length>100||phone.length>20)return res.status(400).json({ok:false,error:'Invalid business name or phone'});
      await db.query('UPDATE vendors SET businessname=$1,phone=$2,hourstart=$3,hourend=$4,lastupdated=NOW() WHERE id=$5',[name,phone,hourStart,hourEnd,vendorId]);
    }
    if(req.method==='POST' && b.action!=='read') {
      const action=b.action, cuisineId=b.cuisineId;
      if(!['assignCuisine','removeCuisine'].includes(action) || !uuid(cuisineId))
        return res.status(400).json({ok:false,error:'Invalid cuisine request'});
      await db.query('BEGIN');tx=true;
      const {rows:valid}=await db.query('SELECT id FROM menucuisinetype WHERE id=$1',[cuisineId]);
      if(!valid.length){await db.query('ROLLBACK');tx=false;return res.status(400).json({ok:false,error:'Cuisine type not found'});}
      if(action==='assignCuisine') {
        // Current junction requires a food category alongside each cuisine.
        // Apply the shop cuisine across food categories already offered by this shop.
        const {rows:food}=await db.query(`SELECT DISTINCT menucategoryid AS id FROM menuitems WHERE vendorid=$1
          UNION SELECT DISTINCT foodcategoryid AS id FROM vendormenucategories WHERE vendorid=$1`,[vendorId]);
        if(!food.length){await db.query('ROLLBACK');tx=false;return res.status(409).json({ok:false,error:'Add a menu item with a food category before assigning cuisine'});}
        for(const category of food)await db.query(`INSERT INTO vendormenucategories(vendorid,foodcategoryid,cuisinecategoryid)
          VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,[vendorId,category.id,cuisineId]);
      }else{
        await db.query('DELETE FROM vendormenucategories WHERE vendorid=$1 AND cuisinecategoryid=$2',[vendorId,cuisineId]);
      }
      await db.query('COMMIT');tx=false;
    }
    const {rows:vendors}=await db.query(`SELECT v.id,v.businessname AS "businessName",v.phone,v.emailaddress AS "email",v.hourstart AS "hourStart",v.hourend AS "hourEnd",v.estimatedwaitminutes AS "wait",b.boothnumber AS "booth",b.locationdescription AS "location" FROM vendors v LEFT JOIN booths b ON b.id=v.boothid WHERE v.id=$1`,[vendorId]);
    if(!vendors.length)return res.status(404).json({ok:false,error:'Shop not found'});
    const {rows:orders}=await db.query(`SELECT o.id,o.status,o.totalamount AS "totalAmount",o.createdat AS "createdAt",u.firstname||' '||u.lastname AS "studentName" FROM orders o JOIN users u ON u.id=o.userid WHERE o.vendorid=$1 AND o.status<>'Draft' ORDER BY o.createdat DESC LIMIT 500`,[vendorId]);
    const {rows:items}=await db.query(`SELECT oi.orderid AS "orderId",mi.itemname AS "itemName",oi.quantity FROM orderitems oi JOIN orders o ON o.id=oi.orderid JOIN menuitems mi ON mi.id=oi.itemid WHERE o.vendorid=$1 AND o.status<>'Draft'`,[vendorId]);
    const {rows:cuisines}=await db.query(`SELECT DISTINCT c.id,c.cuisinetype AS name FROM vendormenucategories vm JOIN menucuisinetype c ON c.id=vm.cuisinecategoryid WHERE vm.vendorid=$1 ORDER BY name`,[vendorId]);
    const {rows:availableCuisines}=await db.query('SELECT id,cuisinetype AS name FROM menucuisinetype ORDER BY cuisinetype');
    return res.status(200).json({ok:true,vendor:vendors[0],cuisines,availableCuisines,orders:orders.map(o=>({...o,items:items.filter(i=>i.orderId===o.id)}))});
  }catch(e){if(tx&&db)try{await db.query('ROLLBACK');}catch{}console.error('manage-vendor',e);return res.status(500).json({ok:false,error:'Vendor management unavailable'});}finally{if(db)db.release();if(pool)await pool.end();}
}
