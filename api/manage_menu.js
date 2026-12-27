// Save as api/manage-menu.js. MVP GET uses cfl_user identity; writes verify current password.
import { Pool } from '@neondatabase/serverless';
import crypto from 'node:crypto';
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
function verify(p,stored){if(typeof p!=='string'||typeof stored!=='string'||!stored.includes(':'))return false;const [salt,hash]=stored.split(':');return !!salt&&/^[0-9a-f]{128}$/i.test(hash||'')&&crypto.timingSafeEqual(crypto.scryptSync(p,salt,64),Buffer.from(hash,'hex'));}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');if(!['GET','POST','PATCH'].includes(req.method))return res.status(405).json({ok:false,error:'Method not allowed'});
 const b=req.body||{},userId=req.method==='GET'?req.query?.userId:b.userId;if(!uuid(userId))return res.status(400).json({ok:false,error:'Invalid user'});
 let pool,db;
 try{
  pool=new Pool({connectionString:process.env.DATABASE_URL});db=await pool.connect();
  const {rows:accounts}=await db.query(`SELECT u.vendorid,u.passwordhash,r.roletype FROM users u JOIN userroles ur ON ur.userid=u.id JOIN roles r ON r.id=ur.roleid WHERE u.id=$1 AND u.active=TRUE AND r.roletype IN ('Vendor','Admin')`,[userId]);
  if(!accounts.length)return res.status(403).json({ok:false,error:'Vendor or admin required'});
  const admin=accounts.some(a=>a.roletype==='Admin'), requested=req.method==='GET'?req.query?.vendorId:b.vendorId;
  const vendorId=admin&&uuid(requested)?requested:accounts.find(a=>a.roletype==='Vendor')?.vendorid;
  if(!uuid(vendorId))return res.status(400).json({ok:false,error:'Vendor required'});
  if(req.method!=='GET'&&!verify(b.currentPassword,accounts[0].passwordhash))return res.status(401).json({ok:false,error:'Incorrect password'});
  if(req.method!=='GET'){
   if(req.method==='PATCH'&&!uuid(b.itemId))return res.status(400).json({ok:false,error:'Invalid item'});
   const name=String(b.name||'').trim(),price=String(b.price??'');
   if(!name||name.length>100||!uuid(b.categoryId)||!/^(0|[1-9]\d{0,9})(\.\d{1,2})?$/.test(price)||typeof b.isAvailable!=='boolean')return res.status(400).json({ok:false,error:'Invalid menu item fields'});
   const {rows:category}=await db.query('SELECT id FROM menucategories WHERE id=$1',[b.categoryId]);if(!category.length)return res.status(400).json({ok:false,error:'Category not found'});
   if(req.method==='POST')await db.query('INSERT INTO menuitems(id,vendorid,menucategoryid,itemname,price,isavailable) VALUES($1,$2,$3,$4,$5,$6)',[crypto.randomUUID(),vendorId,b.categoryId,name,price,b.isAvailable]);
   else{const {rowCount}=await db.query('UPDATE menuitems SET menucategoryid=$1,itemname=$2,price=$3,isavailable=$4 WHERE id=$5 AND vendorid=$6',[b.categoryId,name,price,b.isAvailable,b.itemId,vendorId]);if(!rowCount)return res.status(404).json({ok:false,error:'Menu item not found'});}
  }
  const {rows:vendors}=await db.query('SELECT businessname FROM vendors WHERE id=$1',[vendorId]);if(!vendors.length)return res.status(404).json({ok:false,error:'Vendor not found'});
  const {rows:categories}=await db.query('SELECT id,categoryname AS name FROM menucategories ORDER BY categoryname');
  const {rows:items}=await db.query(`SELECT mi.id,mi.itemname AS name,mi.menucategoryid AS "categoryId",mc.categoryname AS "categoryName",mi.price,mi.isavailable AS "isAvailable" FROM menuitems mi JOIN menucategories mc ON mc.id=mi.menucategoryid WHERE mi.vendorid=$1 ORDER BY mi.itemname`,[vendorId]);
  return res.status(200).json({ok:true,vendorName:vendors[0].businessname,categories,items:items.map(i=>({...i,price:Number(i.price)}))});
 }catch(e){console.error('manage-menu',e);return res.status(500).json({ok:false,error:'Menu management unavailable'});}finally{if(db)db.release();if(pool)await pool.end();}
}
