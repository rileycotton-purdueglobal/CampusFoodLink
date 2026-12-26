import { neon } from '@neondatabase/serverless';
import crypto from 'crypto';

const ACCESS_CODES = {
  Student: ['STUDENT2026', 'CAMPUS101'],
  Vendor: ['VENDOR2026', 'BOOTH2026'],
  Administrator: ['ADMIN2026', 'STAFF2026']
};

// Creates a unique random salt and scrypt hash so passwords are not stored in plain text.
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

// Validates role access, creates a UUID-linked user record, assigns a role, and seeds student balances.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const { firstName, lastName, email, password, role, accessCode } = req.body;

    if (!firstName || !lastName || !email || !password || !role || !accessCode) {
      return res.status(400).json({ ok: false, error: 'All fields including an access code are required.' });
    }

    const allowedCodes = ACCESS_CODES[role] || [];
    const normalizedCode = accessCode.trim().toUpperCase();

    if (!allowedCodes.includes(normalizedCode)) {
      return res.status(403).json({
        ok: false,
        error: `Invalid access code for ${role} registration.`
      });
    }

    const sql = neon(process.env.DATABASE_URL);

    const campuses = await sql`SELECT id FROM campus WHERE active = TRUE LIMIT 1`;
    const roles = await sql`SELECT id FROM roles WHERE LOWER(roletype) = LOWER(${role}) LIMIT 1`;

    if (campuses.length === 0 || roles.length === 0) {
      return res.status(500).json({ ok: false, error: 'Default campus or role missing in database.' });
    }

    const secureHash = hashPassword(password);

    const insertedUsers = await sql`
      INSERT INTO users (primaryemailaddress, studentemailaddress, campusid, firstname, lastname, passwordhash)
      VALUES (
        ${email.trim()},
        ${role === 'Student' ? email.trim() : null},
        ${campuses[0].id},
        ${firstName.trim()},
        ${lastName.trim()},
        ${secureHash}
      )
      RETURNING id, firstname, lastname, primaryemailaddress
    `;

    const newUser = insertedUsers[0];

    await sql`
      INSERT INTO userroles (userid, roleid)
      VALUES (${newUser.id}, ${roles[0].id})
    `;

    if (role === 'Student') {
      await sql`
        INSERT INTO mealbalances (studentid, currentbalance, transactiontype))
        VALUES (${newUser.id}, 1000.00, 'InitialAllocation')
      `;
    }

    return res.status(201).json({
      ok: true,
      user: {
        id: newUser.id,
        firstName: newUser.firstname,
        lastName: newUser.lastname,
        email: newUser.primaryemailaddress,
        role
      }
    });
  } catch (error) {
    if (error.message.includes('unique')) {
      return res.status(409).json({ ok: false, error: 'An account with that email already exists.' });
    }
    return res.status(500).json({ ok: false, error: error.message });
  }
}
