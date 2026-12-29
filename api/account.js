// Save as api/account.js. Retains balance, deposit, and vendor-enriched transaction history.
import crypto from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { readSession } from '../lib/session.js';


function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  if (!salt || !/^[0-9a-f]{128}$/i.test(hash || '')) return false;
  const expected = Buffer.from(hash, 'hex');
  return crypto.timingSafeEqual(crypto.scryptSync(password, salt, 64), expected);
}
const validId = value => typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const emailValid = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST', 'PATCH'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, PATCH');
    return res.status(405).json({ok:false,error:'Method not allowed'});
  }
  const userId = readSession(req);
  if (!validId(userId)) return res.status(401).json({ok:false,error:'Sign in required'});
  const sql = neon(process.env.DATABASE_URL);
  try {
    if (req.method === 'GET') {
      if (req.query?.userId && req.query.userId !== userId) return res.status(403).json({ok:false,error:'Account access denied'});
      if (!validId(userId)) return res.status(400).json({ok:false,error:'Invalid userId'});
      const users = await sql`
        SELECT id, firstname, lastname, primaryemailaddress, studentemailaddress, mobilephone, vendorid
        FROM users WHERE id=${userId} AND active=TRUE LIMIT 1`;
      if (!users.length) return res.status(404).json({ok:false,error:'User not found'});
      const balances = await sql`
        SELECT currentbalance,lastupdated FROM mealbalances WHERE studentid=${userId} LIMIT 1`;
      const transactions = await sql`
        SELECT th.id, th.orderid AS "orderId", th.amount, th.transactiontype, th.timestamp,
               v.id AS "vendorId", v.businessname AS "vendorName",
               COALESCE(o.status,'Recorded') AS status
        FROM transactionhistory th
        LEFT JOIN orders o ON o.id=th.orderid
        LEFT JOIN vendors v ON v.id=o.vendorid
        WHERE th.studentid=${userId}
        ORDER BY th.timestamp DESC, th.id DESC LIMIT 1000`;
      return res.status(200).json({ok:true,user:users[0],
        balance:balances.length ? Number(balances[0].currentbalance) : null,
        balanceLastUpdated:balances[0]?.lastupdated || null,
        transactions,hasMoreTransactions:transactions.length===1000});
    }

    if (req.method === 'PATCH') {
      const {firstName,lastName,mobilePhone,primaryEmail,currentPassword} = req.body || {};
      if (!validId(userId) || typeof currentPassword !== 'string' || !currentPassword ||
          typeof firstName !== 'string' || typeof lastName !== 'string' ||
          typeof mobilePhone !== 'string' || typeof primaryEmail !== 'string') {
        return res.status(400).json({ok:false,error:'Invalid profile request'});
      }
      const first = firstName.trim(), last = lastName.trim(), phone = mobilePhone.trim(), email = primaryEmail.trim();
      if (!first || first.length > 30 || !last || last.length > 30 ||
          phone.length > 20 || (phone && !/^[+0-9() .-]{7,20}$/.test(phone)) ||
          !emailValid(email) || email.length > 100) {
        return res.status(400).json({ok:false,error:'Check name, phone, and email fields'});
      }
      // Until server-side sessions are deployed, verify the current password
      // against this specific user before any profile mutation.
      const matches = await sql`SELECT passwordhash FROM users WHERE id=${userId} AND active=TRUE LIMIT 1`;
      if (!matches.length || !verifyPassword(currentPassword, matches[0].passwordhash)) return res.status(401).json({ok:false,error:'Current password is incorrect'});
      const updated = await sql`
        UPDATE users SET firstname=${first},lastname=${last},mobilephone=${phone || null},
                         primaryemailaddress=${email},lastupdated=NOW()
        WHERE id=${userId} AND active=TRUE 
        RETURNING id,firstname,lastname,primaryemailaddress,studentemailaddress,mobilephone,vendorid`;
      if (!updated.length) return res.status(409).json({ok:false,error:'Profile changed; reload and try again'});
      return res.status(200).json({ok:true,user:updated[0]});
    }

    // Existing simulated deposit workflow, preserved for the current MVP.
    const {amount} = req.body || {};
    const addAmount = amount === undefined ? 25 : Number(amount);
    if (!validId(userId) || !Number.isFinite(addAmount) || addAmount<=0 ||
        !Number.isInteger(addAmount*100)) {
      return res.status(400).json({ok:false,error:'Invalid userId or amount'});
    }
    const [updated] = await sql.transaction([
      sql`UPDATE mealbalances SET currentbalance=currentbalance+${addAmount},lastupdated=NOW()
          WHERE studentid=${userId} RETURNING currentbalance`,
      sql`INSERT INTO transactionhistory (studentid,amount,transactiontype)
          SELECT ${userId},${addAmount},'Deposit'
          WHERE EXISTS (SELECT 1 FROM mealbalances WHERE studentid=${userId})`
    ]);
    if (!updated.length) return res.status(404).json({ok:false,error:'No meal balance account found'});
    return res.status(200).json({ok:true,balance:Number(updated[0].currentbalance)});
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ok:false,error:'That email address is already in use'});
    console.error('Account API error', {code:error.code,message:error.message});
    return res.status(500).json({ok:false,error:'Account request failed'});
  }
}
