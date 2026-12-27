import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

const USER_ID = '11f91403-a109-43c1-8b8f-df6feb889eaa';
const ADMIN_ROLE_ID = '00000000-0000-0000-0000-000000000022';

function verifyPassword(password, stored) {
  if (
    typeof password !== 'string' ||
    typeof stored !== 'string' ||
    !stored.includes(':')
  ) return false;

  const [salt, hash] = stored.split(':');

  if (!salt || !/^[0-9a-f]{128}$/i.test(hash || '')) {
    return false;
  }

  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');

  return crypto.timingSafeEqual(actual, expected);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({
      ok: false,
      error: 'POST required'
    });
  }

  const { userId, password } = req.body || {};

  // This temporary endpoint is restricted to one existing user.
  if (userId !== USER_ID) {
    return res.status(403).json({
      ok: false,
      error: 'Unauthorized user'
    });
  }

  try {
    const sql = neon(process.env.DATABASE_URL);

    const users = await sql`
      SELECT PasswordHash
      FROM Users
      WHERE ID = ${USER_ID}
        AND Active = TRUE
    `;

    if (
      users.length !== 1 ||
      !verifyPassword(password, users[0].passwordhash)
    ) {
      return res.status(401).json({
        ok: false,
        error: 'Invalid credentials'
      });
    }

    const roles = await sql`
      SELECT ID
      FROM Roles
      WHERE ID = ${ADMIN_ROLE_ID}
        AND RoleType = 'Administrator'
    `;

    if (roles.length !== 1) {
      return res.status(409).json({
        ok: false,
        error: 'Administrator role not found'
      });
    }

    await sql`
      INSERT INTO UserRoles (UserID, RoleID)
      VALUES (${USER_ID}, ${ADMIN_ROLE_ID})
      ON CONFLICT (UserID, RoleID) DO NOTHING
    `;

    return res.status(200).json({
      ok: true,
      message: 'Administrator role assigned successfully'
    });

  } catch (error) {
    console.error('Admin seed failed:', error);

    return res.status(500).json({
      ok: false,
      error: 'Unable to assign Administrator role'
    });
  }
}