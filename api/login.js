import { neon } from '@neondatabase/serverless';
import crypto from 'crypto';
import { issueSession, clearSession, readSession } from '../lib/session.js';

// Verifies an entered password against the salted scrypt hash stored for a user.
function verifyPassword(password, storedValue) {
  if (!storedValue || !storedValue.includes(':')) return false;
  const [salt, originalHash] = storedValue.split(':');
  const hashBuffer = crypto.scryptSync(password, salt, 64);
  const originalBuffer = Buffer.from(originalHash, 'hex');
  if (hashBuffer.length !== originalBuffer.length) return false;
  return crypto.timingSafeEqual(hashBuffer, originalBuffer);
}

// Authenticates an active role-specific account and returns only safe profile fields.
export default async function handler(req, res) {
  if(req.method==='DELETE'){clearSession(res);return res.status(200).json({ok:true});}
  if(req.method==='GET'){const id=readSession(req);if(!id)return res.status(401).json({ok:false,error:'Not signed in'});return res.status(200).json({ok:true,userId:id});}
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const { email, password, role, remember } = req.body || {};

    if (!email || !password || !role) {
      return res.status(400).json({ ok: false, error: 'Email, password, and role are required.' });
    }

    const sql = neon(process.env.DATABASE_URL);

    const rows = await sql`
      SELECT
        u.id,
        u.firstname,
        u.lastname,
        u.primaryemailaddress,
        u.vendorid,
        u.passwordhash,
        r.roletype
      FROM users u
      JOIN userroles ur ON ur.userid = u.id
      JOIN roles r ON r.id = ur.roleid
      WHERE (LOWER(u.primaryemailaddress) = LOWER(${email})
         OR LOWER(u.studentemailaddress) = LOWER(${email}))
        AND LOWER(r.roletype) = LOWER(${role})
        AND u.active = TRUE
      LIMIT 1
    `;

    if (rows.length === 0) {
      return res.status(401).json({ ok: false, error: `No active ${role} account found with that email.` });
    }

    const user = rows[0];

    if (!verifyPassword(password, user.passwordhash)) {
      return res.status(401).json({ ok: false, error: 'Incorrect password.' });
    }

      // Retrieve all server-assigned roles after validating the selected login role.
      const assigned = await sql`
        SELECT r.roletype FROM userroles ur
        JOIN roles r ON r.id = ur.roleid
        WHERE ur.userid = ${user.id}
        ORDER BY r.roletype
      `;
      const roles = assigned.map(row => row.roletype);
    issueSession(res,user.id,remember===true);
    return res.status(200).json({
      ok: true,
      user: {
        id: user.id,
        firstName: user.firstname,
        lastName: user.lastname,
        email: user.primaryemailaddress,
        role: user.roletype,
        roles,
        vendorId: user.vendorid
      }
    });
  } catch (error) {
    return res.status(500).json({ ok: false, error: error.message });
  }
}
