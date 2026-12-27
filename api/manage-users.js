// Save as api/manage-users.js. Admin user directory and basic profile updates.
import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  if (!salt || !/^[0-9a-f]{128}$/i.test(hash || '')) return false;
  return crypto.timingSafeEqual(crypto.scryptSync(password, salt, 64), Buffer.from(hash, 'hex'));
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Allow', 'POST');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });
  const { userId, password } = req.body || {};
  if (!uuid(userId) || typeof password !== 'string')
    return res.status(400).json({ ok: false, error: 'Invalid credentials request' });
  try {
    const sql = neon(process.env.DATABASE_URL);
    const admins = await sql`
      SELECT u.passwordhash FROM users u
      JOIN userroles ur ON ur.userid = u.id
      JOIN roles r ON r.id = ur.roleid
      WHERE u.id = ${userId} AND u.active = TRUE AND r.roletype = 'Administrator'
      LIMIT 1
    `;
    if (!admins.length || !verifyPassword(password, admins[0].passwordhash))
      return res.status(403).json({ ok: false, error: 'Administrator credentials required' });
    if (req.body.action === 'update') {
      const { targetId, firstName, lastName, email, phone, active } = req.body;
      if (!uuid(targetId) || typeof firstName !== 'string' || !firstName.trim() || firstName.length > 100 ||
          typeof lastName !== 'string' || !lastName.trim() || lastName.length > 100 ||
          typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          typeof phone !== 'string' || phone.length > 30 || typeof active !== 'boolean')
        return res.status(400).json({ ok: false, error: 'Invalid user fields' });
      if (targetId === userId && !active)
        return res.status(400).json({ ok: false, error: 'Cannot deactivate your own administrator account' });
      const duplicate = await sql`SELECT id FROM users WHERE LOWER(primaryemailaddress) = LOWER(${email.trim()}) AND id <> ${targetId} LIMIT 1`;
      if (duplicate.length) return res.status(409).json({ ok: false, error: 'Email already in use' });
      const changed = await sql`
        UPDATE users SET firstname = ${firstName.trim()}, lastname = ${lastName.trim()},
          primaryemailaddress = ${email.trim()}, mobilephone = ${phone.trim() || null}, active = ${active}
        WHERE id = ${targetId} RETURNING id
      `;
      if (!changed.length) return res.status(404).json({ ok: false, error: 'User not found' });
      return res.status(200).json({ ok: true, updated: 1 });
    }
    const users = await sql`
      SELECT u.id, u.firstname AS "firstName", u.lastname AS "lastName",
        u.primaryemailaddress AS "email", u.studentemailaddress AS "studentEmail",
        u.mobilephone AS "phone", u.active, u.vendorid AS "vendorId",
        v.businessname AS "shopName",
        COALESCE(array_agg(DISTINCT r.roletype) FILTER (WHERE r.roletype IS NOT NULL), ARRAY[]::varchar[]) AS roles
      FROM users u
      LEFT JOIN vendors v ON v.id = u.vendorid
      LEFT JOIN userroles ur ON ur.userid = u.id
      LEFT JOIN roles r ON r.id = ur.roleid
      GROUP BY u.id, u.firstname, u.lastname, u.primaryemailaddress,
        u.studentemailaddress, u.mobilephone, u.active, u.vendorid, v.businessname
      ORDER BY u.lastname, u.firstname, u.id
      LIMIT 500
    `;
    return res.status(200).json({ ok: true, users });
  } catch (error) {
    console.error('Manage Users list error', error);
    return res.status(500).json({ ok: false, error: 'Unable to load users' });
  }
}
