// Save as api/manage-locations.js
import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';
const validId = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const text = (v,max) => typeof v === 'string' && v.length <= max;
function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const [salt, hash] = stored.split(':');
  if (!salt || !/^[0-9a-f]{128}$/i.test(hash || '')) return false;
  return crypto.timingSafeEqual(crypto.scryptSync(password,salt,64),Buffer.from(hash,'hex'));
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({ok:false,error:'Method not allowed'});
  const {userId,password,action,entity,id,fields} = req.body||{};
  if(!validId(userId)||typeof password!=='string')return res.status(400).json({ok:false,error:'Invalid credentials'});
  try {
    const sql=neon(process.env.DATABASE_URL);
    const admins=await sql`SELECT u.passwordhash FROM users u JOIN userroles ur ON ur.userid=u.id JOIN roles r ON r.id=ur.roleid WHERE u.id=${userId} AND u.active=TRUE AND r.roletype='Administrator' LIMIT 1`;
    if(!admins.length||!verifyPassword(password,admins[0].passwordhash))return res.status(403).json({ok:false,error:'Administrator authorization required'});
    if(action==='list') {
      const [campuses,booths]=await sql.transaction([
        sql`SELECT id,name,mainphone AS phone,primaryemail AS email,active, cafeteriahourstart AS start,cafeteriahourend AS end FROM campus ORDER BY name`,
        sql`SELECT b.id,b.campusid AS "campusId",b.boothnumber AS number,b.locationdescription AS description,b.mapxcoord AS x,b.mapycoord AS y,b.width,b.height,b.active, v.businessname AS "shopName" FROM booths b LEFT JOIN vendors v ON v.boothid=b.id AND v.active=TRUE ORDER BY b.boothnumber`
      ]);
      return res.status(200).json({ok:true,campuses,booths});
    }
    if(action!=='save'||!['campus','booth'].includes(entity)||!fields||typeof fields!=='object'||(id!==null&&id!==undefined&&!validId(id)))return res.status(400).json({ok:false,error:'Invalid request'});
    if(typeof fields.active!=='boolean')return res.status(400).json({ok:false,error:'Active status is required'});
    if(entity==='campus') {
      const {name,phone,email,start,end,active}=fields;
      if(!text(name,100)||!name.trim()||!text(phone,20)||!text(email,100)||!/^\d{2}:\d{2}$/.test(start)||!/^\d{2}:\d{2}$/.test(end))return res.status(400).json({ok:false,error:'Please complete valid campus fields'});
      if(id&&!active) {
        const used=await sql`SELECT id FROM vendors WHERE campusid=${id} AND active=TRUE LIMIT 1`;
        if(used.length)return res.status(409).json({ok:false,error:'Cannot deactivate a campus with active shops'});
      }
      const rows=id?await sql`UPDATE campus SET name=${name.trim()},mainphone=${phone||null},primaryemail=${email||null},cafeteriahourstart=${start},cafeteriahourend=${end},active=${active} WHERE id=${id} RETURNING id`:
        await sql`INSERT INTO campus(id,name,mainphone,primaryemail,cafeteriahourstart,cafeteriahourend,active) VALUES(${crypto.randomUUID()},${name.trim()},${phone||null},${email||null},${start},${end},${active}) RETURNING id`;
      if(!rows.length)return res.status(404).json({ok:false,error:'Campus not found'});
      return res.status(200).json({ok:true,id:rows[0].id});
    }
    const {campusId,number,description,x,y,width,height,active}=fields;
    if(!validId(campusId)||!text(number,10)||!number.trim()||!text(description,100)||!description.trim()||![x,y,width,height].every(Number.isInteger)||width<=0||height<=0)return res.status(400).json({ok:false,error:'Please complete valid booth fields'});
    const campus=await sql`SELECT id FROM campus WHERE id=${campusId} AND active=TRUE LIMIT 1`;
    if(!campus.length)return res.status(400).json({ok:false,error:'Choose an active campus'});
    if(id){
      const occupied=await sql`SELECT id FROM vendors WHERE boothid=${id} AND active=TRUE LIMIT 1`;
      if(occupied.length&&!active)return res.status(409).json({ok:false,error:'Cannot deactivate a booth assigned to an active shop'});
      if(occupied.length) {
        const old = await sql`SELECT campusid FROM booths WHERE id=${id}`;
        if(old.length && old[0].campusid !== campusId)
          return res.status(409).json({ok:false,error:'Cannot move an occupied booth to another campus. Reassign its shop first.'});
      }
    }
    const rows=id?await sql`UPDATE booths SET campusid=${campusId},boothnumber=${number.trim()},locationdescription=${description.trim()},mapxcoord=${x},mapycoord=${y},width=${width},height=${height},active=${active} WHERE id=${id} RETURNING id`:
      await sql`INSERT INTO booths(id,campusid,boothnumber,locationdescription,mapxcoord,mapycoord,width,height,active) VALUES(${crypto.randomUUID()},${campusId},${number.trim()},${description.trim()},${x},${y},${width},${height},${active}) RETURNING id`;
    if(!rows.length)return res.status(404).json({ok:false,error:'Booth not found'});
    return res.status(200).json({ok:true,id:rows[0].id});
  } catch(e) {
    console.error('Location management error',e);
    if(e.code==='23505')return res.status(409).json({ok:false,error:'A record with that identifier already exists'});
    if(e.code==='23503')return res.status(409).json({ok:false,error:'Location is referenced by another record'});
    return res.status(500).json({ok:false,error:'Unable to save or load locations'});
  }
}
