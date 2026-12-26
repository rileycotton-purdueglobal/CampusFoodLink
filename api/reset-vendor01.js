// Temporary one-time reset for the seeded Ford Brick Oven Pizza test account.
// Remove this endpoint from production immediately after use.
import { neon } from '@neondatabase/serverless';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'Method not allowed' });
  try {
    const sql = neon(process.env.DATABASE_URL);
    const rows = await sql`
      UPDATE users
      SET passwordhash = ${'ef0a124813ed84c76e525d19b7c2ca60:a03422131a88d830cd2889dbe9071a340f148ba09223dc3d87c02ac1fe67be329adfd2d2e5f97d34ea8d785108c2908d5d4015a9d35e72b5ae876d892345e623'}, lastupdated = NOW()
      WHERE id = '70000000-0000-0000-0000-000000000001'::uuid
        AND vendorid = '30000000-0000-0000-0000-000000000001'::uuid
        AND primaryemailaddress = 'vendor01@campusfoodlink.example'
        AND passwordhash NOT LIKE '%:%'
        AND EXISTS (
          SELECT 1 FROM userroles ur JOIN roles r ON r.id = ur.roleid
          WHERE ur.userid = users.id AND r.roletype = 'Vendor'
        )
      RETURNING id
    `;
    return res.status(200).json({ ok: rows.length === 1, updated: rows.length,
      message: rows.length ? 'Test vendor password reset' : 'Account not found or already reset' });
  } catch (error) {
    console.error('Test vendor password reset failed', error.message);
    return res.status(500).json({ ok: false, error: 'Reset failed; check deployment logs' });
  }
}
