import { neon } from '@neondatabase/serverless';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const { email, password, role } = req.body;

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

    if (user.passwordhash !== password) {
      return res.status(401).json({ ok: false, error: 'Incorrect password.' });
    }

    return res.status(200).json({
      ok: true,
      user: {
        id: user.id,
        firstName: user.firstname,
        lastName: user.lastname,
        email: user.primaryemailaddress,
        role: user.roletype,
        vendorId: user.vendorid
      }
    });
  } catch (error) {
    return res.status(500).json({ ok: false, error: error.message });
  }
}
