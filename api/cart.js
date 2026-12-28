// Draft for api/cart.js. Review authentication, schema defaults, and seeding before deployment.
import { Pool } from '@neondatabase/serverless';

const uuid = (value) => typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const fail = (status, code, error) => Object.assign(new Error(error), { status, code });
const cents = (value) => Math.round(Number(value) * 100);

// SECURITY INTEGRATION REQUIRED: replace with verified server-side authentication.
// Never accept req.query.userId or req.body.userId as proof of identity.
function authenticatedUserId(req) {
  const id = req.method === 'GET'
    ? req.query.userId
    : req.body?.userId;

  if (!uuid(id)) {
    throw fail(401, 'AUTH_REQUIRED', 'Sign in required');
  }

  return id;
}

async function cartSnapshot(db, userId) {
  const { rows: orders } = await db.query(`
    SELECT o.id AS "orderId", o.vendorid AS "vendorId", v.businessname AS "vendorName"
    FROM orders o JOIN vendors v ON v.id = o.vendorid
    WHERE o.userid = $1 AND o.status = 'Draft'
    ORDER BY v.businessname, o.createdat`, [userId]);
  const { rows: items } = await db.query(`
    SELECT oi.orderid AS "orderId", oi.id AS "orderItemId", mi.itemname AS "itemName",
           oi.quantity, oi.unitprice AS "unitPrice",
           (oi.quantity * oi.unitprice) AS "lineTotal"
    FROM orderitems oi JOIN orders o ON o.id = oi.orderid
    JOIN menuitems mi ON mi.id = oi.itemid
    WHERE o.userid = $1 AND o.status = 'Draft'`, [userId]);
  const { rows: balances } = await db.query(
    'SELECT currentbalance FROM mealbalances WHERE studentid = $1', [userId]);
  const grouped = orders.map((o) => {
    const orderItems = items.filter((i) => i.orderId === o.orderId);
    return { ...o, items: orderItems, subtotal: orderItems.reduce((n, i) => n + cents(i.lineTotal), 0) / 100 };
  });
  return {
    ok: true, orders: grouped,
    total: grouped.reduce((n, o) => n + cents(o.subtotal), 0) / 100,
    balance: balances.length ? Number(balances[0].currentbalance) : null
  };
}

async function lockDraftItem(db, userId, orderId, itemId) {
  const { rows } = await db.query(`
    SELECT oi.id, oi.quantity FROM orderitems oi
    JOIN orders o ON o.id = oi.orderid
    WHERE o.id = $1 AND oi.id = $2 AND o.userid = $3 AND o.status = 'Draft'
    FOR UPDATE OF o, oi`, [orderId, itemId, userId]);
  if (!rows.length) throw fail(404, 'CART_ITEM_NOT_FOUND', 'Cart item not found');
  return rows[0];
}

async function updateTotals(db, orderId) {
  await db.query(`UPDATE orders SET totalamount = COALESCE((
    SELECT SUM(quantity * unitprice) FROM orderitems WHERE orderid = $1
  ), 0), lastupdated = NOW() WHERE id = $1`, [orderId]);
}

async function addItem(db, userId, itemId, quantity) {
  const { rows: menu } = await db.query(
    'SELECT id, vendorid, price FROM menuitems WHERE id = $1 AND isavailable = TRUE', [itemId]);
  if (!menu.length) throw fail(404, 'MENU_ITEM_UNAVAILABLE', 'Menu item unavailable');
  const item = menu[0];
  // Serialize concurrent cart mutations for this student.
  await db.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
  let { rows: drafts } = await db.query(`
    SELECT id FROM orders WHERE userid = $1 AND vendorid = $2 AND status = 'Draft'
    ORDER BY createdat FOR UPDATE`, [userId, item.vendorid]);
  if (drafts.length > 1) throw fail(409, 'DUPLICATE_DRAFT', 'Multiple draft orders for vendor');
  let orderId = drafts[0]?.id;
  if (!orderId) {
    const created = await db.query(`INSERT INTO orders
      (id, userid, vendorid, status, totalamount, createdat, lastupdated)
      VALUES (gen_random_uuid(), $1, $2, 'Draft', 0, NOW(), NOW()) RETURNING id`,
      [userId, item.vendorid]);
    orderId = created.rows[0].id;
  }
  const existing = await db.query(
    'SELECT id FROM orderitems WHERE orderid = $1 AND itemid = $2 FOR UPDATE', [orderId, itemId]);
  if (existing.rows.length) {
    await db.query('UPDATE orderitems SET quantity = quantity + $1 WHERE id = $2',
      [quantity, existing.rows[0].id]);
  } else {
    await db.query(`INSERT INTO orderitems (id, orderid, itemid, quantity, unitprice)
      VALUES (gen_random_uuid(), $1, $2, $3, $4)`, [orderId, itemId, quantity, item.price]);
  }
  await updateTotals(db, orderId);
}

async function checkout(db, userId) {
  // Lock purchaser first to serialize concurrent checkouts and cart modifications.
  const buyer = await db.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
  if (!buyer.rows.length) throw fail(404, 'USER_NOT_FOUND', 'Account not found');
  // Remove stale empty vendor drafts before checkout.
  await db.query(`DELETE FROM orders o WHERE o.userid = $1 AND o.status = 'Draft' AND NOT EXISTS (SELECT 1 FROM orderitems oi WHERE oi.orderid = o.id)`, [userId]);
  const { rows: drafts } = await db.query(`
    SELECT id, vendorid FROM orders WHERE userid = $1 AND status = 'Draft'
    ORDER BY vendorid, id FOR UPDATE`, [userId]);
  if (!drafts.length) throw fail(409, 'EMPTY_CART', 'Your cart is empty');
  const { rows: lines } = await db.query(`
    SELECT oi.orderid, oi.quantity, mi.vendorid, mi.price, mi.isavailable
    FROM orderitems oi JOIN orders o ON o.id = oi.orderid
    JOIN menuitems mi ON mi.id = oi.itemid
    WHERE o.userid = $1 AND o.status = 'Draft' FOR UPDATE OF oi`, [userId]);
  if (!lines.length) throw fail(409, 'EMPTY_CART', 'Your cart is empty');
  const totals = new Map(drafts.map((d) => [d.id, 0]));
  for (const line of lines) {
    const draft = drafts.find((d) => d.id === line.orderid);
    if (!draft || !line.isavailable || draft.vendorid !== line.vendorid || line.quantity < 1)
      throw fail(409, 'INVALID_CART', 'Cart contains an invalid or unavailable item');
    totals.set(line.orderid, totals.get(line.orderid) + cents(line.price) * line.quantity);
  }
  if ([...totals.values()].some((n) => n <= 0))
    throw fail(409, 'EMPTY_VENDOR_ORDER', 'Remove empty vendor orders before checkout');
  const totalCents = [...totals.values()].reduce((a, b) => a + b, 0);
  const { rows: buyerBalance } = await db.query(
    'SELECT currentbalance FROM mealbalances WHERE studentid = $1 FOR UPDATE', [userId]);
  if (!buyerBalance.length || cents(buyerBalance[0].currentbalance) < totalCents)
    throw fail(409, 'INSUFFICIENT_FUNDS', 'Insufficient Campus Bucks');

  // Require exactly one eligible receiving Vendor-role user per vendor.
  const recipients = [];
  for (const vendorId of [...new Set(drafts.map((d) => d.vendorid))].sort()) {
    const { rows } = await db.query(`
      SELECT DISTINCT u.id FROM users u
      JOIN userroles ur ON ur.userid = u.id
      JOIN roles r ON r.id = ur.roleid
      JOIN mealbalances mb ON mb.studentid = u.id
      WHERE u.vendorid = $1 AND u.active = TRUE AND r.roletype = 'Vendor'
      ORDER BY u.id`, [vendorId]);
    if (rows.length !== 1 || rows[0].id === userId)
      throw fail(409, 'VENDOR_ACCOUNT_INVALID', `Vendor receiving account missing or ambiguous: ${vendorId}`);
    recipients.push({ vendorId, userId: rows[0].id });
  }
  // Lock recipient balances in stable order. Financial changes stay in this transaction.
  for (const recipient of [...recipients].sort((a, b) => a.userId.localeCompare(b.userId))) {
    const locked = await db.query('SELECT studentid FROM mealbalances WHERE studentid = $1 FOR UPDATE', [recipient.userId]);
    if (!locked.rows.length) throw fail(409, 'VENDOR_ACCOUNT_MISSING', 'Vendor balance missing');
  }
  await db.query(`UPDATE mealbalances SET currentbalance = currentbalance - $1,
    lastupdated = NOW() WHERE studentid = $2`, [totalCents / 100, userId]);
  for (const draft of drafts) {
    const amount = totals.get(draft.id) / 100;
    const recipient = recipients.find((r) => r.vendorId === draft.vendorid);
    await db.query(`UPDATE mealbalances SET currentbalance = currentbalance + $1,
      lastupdated = NOW() WHERE studentid = $2`, [amount, recipient.userId]);
    await db.query(`INSERT INTO transactionhistory (id, orderid, studentid, amount, transactiontype, timestamp)
      VALUES (gen_random_uuid(), $1, $2, $3, 'Purchase', NOW()),
             (gen_random_uuid(), $1, $4, $5, 'VendorCredit', NOW())`,
      [draft.id, userId, -amount, recipient.userId, amount]);
    await db.query(`UPDATE orderitems oi SET unitprice = mi.price FROM menuitems mi
      WHERE oi.orderid = $1 AND oi.itemid = mi.id`, [draft.id]);
    await db.query(`UPDATE orders SET totalamount = $1, status = 'Submitted', lastupdated = NOW()
      WHERE id = $2`, [amount, draft.id]);
    await db.query(`INSERT INTO orderstatushistory (id, orderid, statuslabel, changedbyuserid, timestamp)
      VALUES (gen_random_uuid(), $1, 'Submitted', $2, NOW())`, [draft.id, userId]);
  }
  return { ok: true, message: 'Order submitted successfully.', orderIds: drafts.map((d) => d.id) };
}

export default async function handler(req, res) {
  if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  let pool, client;
  try {
    const userId = authenticatedUserId(req);
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    client = await pool.connect();
    if (req.method === 'GET') return res.status(200).json(await cartSnapshot(client, userId));
    await client.query('BEGIN');
    let result = { ok: true };
    if (req.method === 'POST' && req.body?.action === 'checkout') {
      result = await checkout(client, userId);
    } else if (req.method === 'POST' && req.body?.action === 'add') {
      const { itemId, quantity = 1 } = req.body;
      if (!uuid(itemId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99)
        throw fail(400, 'INVALID_ITEM', 'Invalid item or quantity');
      await addItem(client, userId, itemId, quantity);
    } else if (req.method === 'PATCH' || req.method === 'DELETE') {
      const { orderId, orderItemId, quantity } = req.body || {};
      if (!uuid(orderId) || !uuid(orderItemId)) throw fail(400, 'INVALID_ITEM', 'Invalid cart item');
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
      await lockDraftItem(client, userId, orderId, orderItemId);
      if (req.method === 'PATCH') {
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99)
          throw fail(400, 'INVALID_QUANTITY', 'Quantity must be between 1 and 99');
        await client.query('UPDATE orderitems SET quantity = $1 WHERE id = $2', [quantity, orderItemId]);
      } else {
        await client.query('DELETE FROM orderitems WHERE id = $1', [orderItemId]);
      }
      await updateTotals(client, orderId);
      if (req.method === 'DELETE') {
        // Preserve this vendor order if any other items remain.
        await client.query(`DELETE FROM orders o WHERE o.id = $1 AND o.userid = $2 AND o.status = 'Draft' AND NOT EXISTS (SELECT 1 FROM orderitems oi WHERE oi.orderid = o.id)`, [orderId, userId]);
      }
    } else {
      throw fail(400, 'INVALID_ACTION', 'Unsupported cart action');
    }
    await client.query('COMMIT');
    return res.status(200).json(result);
  } catch (error) {
    if (client && req.method !== 'GET') {
      try { await client.query('ROLLBACK'); } catch (_) { /* original error takes precedence */ }
    }
    console.error('Cart API error', { code: error.code, message: error.message });
    return res.status(error.status || 500).json({
      ok: false, code: error.status ? error.code : 'CART_ERROR',
      error: error.status ? error.message : 'Unable to process cart request'
    });
  } finally {
    if (client) client.release();
    if (pool) await pool.end();
  }
}
