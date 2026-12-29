// Save as api/manage-menu.js. Existing database schema; category names are currently global.
import { Pool } from '@neondatabase/serverless';
import crypto from 'node:crypto';
import { decryptShopToken } from '../lib/shop-token.js';
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const fail = (status, message) => Object.assign(new Error(message), { status });
function verify(password, stored) {
 if(typeof password!=='string'||typeof stored!=='string'||!stored.includes(':'))return false;
 const [salt,hash]=stored.split(':');return !!salt&&/^[0-9a-f]{128}$/i.test(hash||'')&&crypto.timingSafeEqual(crypto.scryptSync(password,salt,64),Buffer.from(hash,'hex'));
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST','PATCH'].includes(req.method))return res.status(405).json({ok:false,error:'Method not allowed'});
 const b=req.body&&typeof req.body==='object'&&!Array.isArray(req.body)?req.body:{};
 const userId=req.method==='GET'?req.query?.userId:b.userId;
 if(!uuid(userId))return res.status(400).json({ok:false,error:'Invalid user ID'});
 let pool,db,tx=false;
 try{
  pool=new Pool({connectionString:process.env.DATABASE_URL});db=await pool.connect();
  const {rows:accounts}=await db.query(`SELECT u.vendorid,u.passwordhash,r.roletype FROM users u JOIN userroles ur ON ur.userid=u.id JOIN roles r ON r.id=ur.roleid WHERE u.id=$1 AND u.active=TRUE AND r.roletype IN ('Vendor','Administrator')`,[userId]);
  if(!accounts.length)throw fail(403,'Vendor or admin user required');
  const isAdmin=accounts.some(a=>a.roletype==='Administrator');
  const token=req.method==='GET'?req.query?.shop:b.shop;
    if(token && (req.method==='GET'?req.query?.vendorId:b.vendorId))throw fail(400,'Conflicting shop selectors');
    let requested;
    try{requested=token?decryptShopToken(token):undefined;}catch{throw fail(400,'Invalid shop token');}
  if(requested&&!isAdmin)throw fail(403,'Administrator required for shop selection');
  const vendorId=isAdmin&&requested?requested:accounts.find(a=>a.roletype==='Vendor')?.vendorid;
  if(!uuid(vendorId))throw fail(400,'Shop could not be identified');
  if(req.method!=='GET'&&!verify(b.currentPassword,accounts[0].passwordhash))throw fail(401,'Current password is incorrect');
  const {rows:vendors}=await db.query('SELECT businessname FROM vendors WHERE id=$1',[vendorId]);
  if(!vendors.length)throw fail(404,'Shop not found');
  let createdCategoryId=null;
  if(req.method!=='GET'){
   await db.query('BEGIN');tx=true;
   if(req.method==='POST'&&b.action==='createCategory'){
    const name=typeof b.categoryName==='string'?b.categoryName.trim():'';
    if(!name||name.length>100)throw fail(400,'Category name must be 1-100 characters');
    const {rows:duplicates}=await db.query('SELECT id FROM menucategories WHERE lower(categoryname)=lower($1) LIMIT 1',[name]);
    if(duplicates.length)throw fail(409,'This food category already exists. Select it from the dropdown.');
    createdCategoryId=crypto.randomUUID();
    await db.query('INSERT INTO menucategories(id,categoryname) VALUES($1,$2)',[createdCategoryId,name]);
   }else{
    const name=typeof b.name==='string'?b.name.trim():'';
    const price=String(b.price??'');
    if(!name||name.length>100||!uuid(b.categoryId)||!/^(0|[1-9]\d{0,9})(\.\d{1,2})?$/.test(price)||typeof b.isAvailable!=='boolean')throw fail(400,'Invalid menu item fields');
    const {rows:category}=await db.query('SELECT id FROM menucategories WHERE id=$1',[b.categoryId]);
    if(!category.length)throw fail(400,'Food category not found');
    if(req.method==='POST'){
     await db.query('INSERT INTO menuitems(id,vendorid,menucategoryid,itemname,price,isavailable) VALUES($1,$2,$3,$4,$5,$6)',[crypto.randomUUID(),vendorId,b.categoryId,name,Number(price).toFixed(2),b.isAvailable]);
    }else{
     if(!uuid(b.itemId))throw fail(400,'Invalid item ID');
     const {rows:updated}=await db.query('UPDATE menuitems SET menucategoryid=$1,itemname=$2,price=$3,isavailable=$4 WHERE id=$5 AND vendorid=$6 RETURNING id',[b.categoryId,name,Number(price).toFixed(2),b.isAvailable,b.itemId,vendorId]);
     if(!updated.length)throw fail(404,'Menu item not found for this shop');
    }
   }
   await db.query('COMMIT');tx=false;
  }
  const {rows:categories}=await db.query('SELECT id,categoryname AS name FROM menucategories ORDER BY categoryname');
  const {rows:items}=await db.query(`SELECT mi.id,mi.itemname AS name,mi.menucategoryid AS "categoryId",mc.categoryname AS "categoryName",mi.price,mi.isavailable AS "isAvailable" FROM menuitems mi JOIN menucategories mc ON mc.id=mi.menucategoryid WHERE mi.vendorid=$1 ORDER BY mi.itemname,mi.id`,[vendorId]);
  return res.status(200).json({ok:true,vendorName:vendors[0].businessname,categories,items:items.map(i=>({...i,price:Number(i.price)})),createdCategoryId});
 }catch(e){if(tx&&db)try{await db.query('ROLLBACK');}catch{}console.error('Manage Menu API',{status:e.status,message:e.message});return res.status(e.status||500).json({ok:false,error:e.status?e.message:'Unable to manage menu'});}finally{if(db)db.release();if(pool)await pool.end();}
}
