// Save as api/vendor-orders.js.
// Re-verifies vendor credentials on every request because login creates no server session.
import { Pool } from '@neondatabase/serverless';
import crypto from 'node:crypto';
import { decryptShopToken } from '../lib/shop-token.js';

const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const failure = (status, code, message) => Object.assign(new Error(message), { status, code });
const allowed = { Submitted: ['Preparing', 'Rejected'], Preparing: ['Ready'], Ready: ['Complete'] };

function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hex] = stored.split(':');
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length !== 128) return false;
  const expected = Buffer.from(hex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(actual, expected);
}

async function vendorForUser(db, userId, password, requestedVendorId) {
  const { rows } = await db.query(`SELECT u.vendorid,u.passwordhash,r.roletype FROM users u
    JOIN userroles ur ON ur.userid=u.id JOIN roles r ON r.id=ur.roleid
    WHERE u.id=$1 AND u.active=TRUE AND r.roletype IN ('Vendor','Administrator')`,[userId]);
  if (!rows.length) throw failure(403,'VENDOR_ONLY','Vendor or administrator required');
  if (!verifyPassword(password,rows[0].passwordhash)) throw failure(401,'INVALID_CREDENTIALS','Account password required');
  const isAdmin=rows.some(r=>r.roletype==='Administrator');
  if(requestedVendorId&&!isAdmin)throw failure(403,'ADMIN_ONLY','Administrator required for shop selection');
  const vendorId=requestedVendorId||rows.find(r=>r.roletype==='Vendor')?.vendorid;
  if(!uuid(vendorId))throw failure(400,'INVALID_SHOP','Invalid shop ID');
  const {rows:vendors}=await db.query('SELECT id AS vendorid,businessname FROM vendors WHERE id=$1',[vendorId]);
  if(!vendors.length)throw failure(404,'SHOP_NOT_FOUND','Shop not found');
  return vendors[0];
}

async function listOrders(db, vendorId, vendorName) {
  const { rows: orders } = await db.query(`
    SELECT o.id, o.status, o.totalamount AS "totalAmount", o.createdat AS "createdAt",
           u.firstname || ' ' || u.lastname AS "studentName"
    FROM orders o JOIN users u ON u.id = o.userid
    WHERE o.vendorid = $1 AND o.status <> 'Draft'
    ORDER BY o.createdat DESC LIMIT 500`, [vendorId]);
  const { rows: items } = await db.query(`
    SELECT oi.orderid AS "orderId", mi.itemname AS "itemName",
           oi.quantity, oi.unitprice AS "unitPrice"
    FROM orderitems oi JOIN orders o ON o.id = oi.orderid
    JOIN menuitems mi ON mi.id = oi.itemid
    WHERE o.vendorid = $1 AND o.status <> 'Draft'`, [vendorId]);
  return { ok: true, vendorName, orders: orders.map(o => ({ ...o, items: items.filter(i => i.orderId === o.id) })) };
}

async function changeStatus(db, userId, vendorId, orderId, nextStatus) {
  // Serialize vendor operations on the order row. A second rejection sees Rejected and fails.
  const { rows } = await db.query(`
    SELECT id, userid, vendorid, status, totalamount FROM orders
    WHERE id = $1 AND vendorid = $2 FOR UPDATE`, [orderId, vendorId]);
  if (!rows.length) throw failure(404, 'ORDER_NOT_FOUND', 'Order not found for your vendor');
  const order = rows[0];
  if (!(allowed[order.status] || []).includes(nextStatus))
    throw failure(409, 'INVALID_TRANSITION', `Cannot change ${order.status} to ${nextStatus}`);

  if (nextStatus === 'Rejected') {
    // Full refund: original purchase records remain intact. New reversal records
    // reference the same order and the status lock prevents duplicate refunds.
    const amount = Number(order.totalamount);
    if (!Number.isFinite(amount) || amount <= 0)
      throw failure(409, 'INVALID_REFUND', 'Order amount is invalid');
    const { rows: recipientRows } = await db.query(`
      SELECT DISTINCT u.id FROM users u
      JOIN userroles ur ON ur.userid = u.id JOIN roles r ON r.id = ur.roleid
      WHERE u.vendorid = $1 AND u.active = TRUE AND r.roletype = 'Vendor'`, [vendorId]);
    if (recipientRows.length !== 1) throw failure(409, 'VENDOR_ACCOUNT_INVALID', 'Vendor receiving account missing or ambiguous');
    const vendorUserId = recipientRows[0].id;
    const { rows: original } = await db.query(`
      SELECT studentid, amount FROM transactionhistory
      WHERE orderid = $1 AND transactiontype = 'VendorCredit'`, [orderId]);
    if (original.length !== 1 || original[0].studentid !== vendorUserId || Number(original[0].amount) !== amount)
      throw failure(409, 'REFUND_SOURCE_MISMATCH', 'Original vendor credit could not be verified');
    const { rows: refunds } = await db.query(`
      SELECT id FROM transactionhistory WHERE orderid = $1
      AND transactiontype IN ('Refund', 'RefundDebit') LIMIT 1`, [orderId]);
    if (refunds.length) throw failure(409, 'ALREADY_REFUNDED', 'Order has already been refunded');

    const ids = [order.userid, vendorUserId].sort();
    for (const id of ids) {
      const locked = await db.query('SELECT studentid FROM mealbalances WHERE studentid = $1 FOR UPDATE', [id]);
      if (!locked.rows.length) throw failure(409, 'BALANCE_MISSING', 'Required account balance missing');
    }
    const vendorDebit = await db.query(`
      UPDATE mealbalances SET currentbalance = currentbalance - $1, lastupdated = NOW()
      WHERE studentid = $2 AND currentbalance >= $1 RETURNING currentbalance`, [amount, vendorUserId]);
    if (!vendorDebit.rows.length) throw failure(409, 'VENDOR_FUNDS_LOW', 'Vendor has insufficient funds to reverse the purchase');
    await db.query(`UPDATE mealbalances SET currentbalance = currentbalance + $1, lastupdated = NOW()
      WHERE studentid = $2`, [amount, order.userid]);
    await db.query(`INSERT INTO transactionhistory (orderid, studentid, amount, transactiontype)
      VALUES ($1, $2, $3, 'Refund'), ($1, $4, $5, 'RefundDebit')`,
      [orderId, order.userid, amount, vendorUserId, -amount]);
  }

  await db.query(`UPDATE orders SET status = $1, lastupdated = NOW() WHERE id = $2`, [nextStatus, orderId]);
  await db.query(`INSERT INTO orderstatushistory (orderid, statuslabel, changedbyuserid)
    VALUES ($1, $2, $3)`, [orderId, nextStatus === 'Rejected' ? 'Rejected by Vendor' : nextStatus, userId]);
  return { ok: true, status: nextStatus };
}

export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  const userId = req.method === 'GET' ? req.query?.userId : req.body?.userId;
  const password = req.headers['x-vendor-password'];
  if (!uuid(userId)) return res.status(400).json({ ok: false, error: 'Invalid userId' });
  let pool, db, inTransaction = false;
  try {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    db = await pool.connect();
    const token = req.method === 'GET' ? req.query?.shop : req.body?.shop;
    if(token && (req.method === 'GET' ? req.query?.vendorId : req.body?.vendorId))throw failure(400,'INVALID_SHOP','Conflicting shop selectors');
    let selected;
    try { selected = token ? decryptShopToken(token) : undefined; } catch { throw failure(400,'INVALID_SHOP','Invalid shop token'); }
    const vendor = await vendorForUser(db, userId, password, selected);
    if (req.method === 'GET') return res.status(200).json(await listOrders(db, vendor.vendorid, vendor.businessname));
    const { orderId, status } = req.body || {};
    if (!uuid(orderId) || !['Preparing', 'Ready', 'Complete', 'Rejected'].includes(status))
      throw failure(400, 'INVALID_REQUEST', 'Invalid order or status');
    await db.query('BEGIN'); inTransaction = true;
    const result = await changeStatus(db, userId, vendor.vendorid, orderId, status);
    await db.query('COMMIT'); inTransaction = false;
    return res.status(200).json(result);
  } catch (error) {
    if (inTransaction && db) { try { await db.query('ROLLBACK'); } catch (_) {} }
    console.error('Vendor orders API', { code: error.code, message: error.message });
    return res.status(error.status || 500).json({ ok: false,
      code: error.status ? error.code : 'VENDOR_ORDER_ERROR',
      error: error.status ? error.message : 'Unable to process vendor order' });
  } finally {
    if (db) db.release();
    if (pool) await pool.end();
  }
}
