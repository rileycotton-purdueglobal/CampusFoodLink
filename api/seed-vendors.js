// Temporary one-time development seed. Remove from production immediately after use.
import { neon } from '@neondatabase/serverless';

const accounts = [
  {
    "id": "70000000-0000-0000-0000-000000000001",
    "vendorId": "30000000-0000-0000-0000-000000000001",
    "email": "vendor01@campusfoodlink.example",
    "firstName": "Avery",
    "lastName": "Morgan"
  },
  {
    "id": "70000000-0000-0000-0000-000000000002",
    "vendorId": "30000000-0000-0000-0000-000000000002",
    "email": "vendor02@campusfoodlink.example",
    "firstName": "Jordan",
    "lastName": "Lee"
  },
  {
    "id": "70000000-0000-0000-0000-000000000003",
    "vendorId": "30000000-0000-0000-0000-000000000003",
    "email": "vendor03@campusfoodlink.example",
    "firstName": "Taylor",
    "lastName": "Reed"
  },
  {
    "id": "70000000-0000-0000-0000-000000000004",
    "vendorId": "30000000-0000-0000-0000-000000000004",
    "email": "vendor04@campusfoodlink.example",
    "firstName": "Casey",
    "lastName": "Brooks"
  },
  {
    "id": "70000000-0000-0000-0000-000000000005",
    "vendorId": "30000000-0000-0000-0000-000000000005",
    "email": "vendor05@campusfoodlink.example",
    "firstName": "Riley",
    "lastName": "Parker"
  },
  {
    "id": "70000000-0000-0000-0000-000000000006",
    "vendorId": "30000000-0000-0000-0000-000000000006",
    "email": "vendor06@campusfoodlink.example",
    "firstName": "Jamie",
    "lastName": "Stone"
  },
  {
    "id": "70000000-0000-0000-0000-000000000007",
    "vendorId": "30000000-0000-0000-0000-000000000007",
    "email": "vendor07@campusfoodlink.example",
    "firstName": "Alex",
    "lastName": "Rivera"
  },
  {
    "id": "70000000-0000-0000-0000-000000000008",
    "vendorId": "30000000-0000-0000-0000-000000000008",
    "email": "vendor08@campusfoodlink.example",
    "firstName": "Sam",
    "lastName": "Collins"
  },
  {
    "id": "70000000-0000-0000-0000-000000000009",
    "vendorId": "30000000-0000-0000-0000-000000000009",
    "email": "vendor09@campusfoodlink.example",
    "firstName": "Morgan",
    "lastName": "Hayes"
  },
  {
    "id": "70000000-0000-0000-0000-000000000010",
    "vendorId": "30000000-0000-0000-0000-000000000010",
    "email": "vendor10@campusfoodlink.example",
    "firstName": "Drew",
    "lastName": "Bennett"
  },
  {
    "id": "70000000-0000-0000-0000-000000000011",
    "vendorId": "30000000-0000-0000-0000-000000000011",
    "email": "vendor11@campusfoodlink.example",
    "firstName": "Quinn",
    "lastName": "Foster"
  },
  {
    "id": "70000000-0000-0000-0000-000000000012",
    "vendorId": "30000000-0000-0000-0000-000000000012",
    "email": "vendor12@campusfoodlink.example",
    "firstName": "Blake",
    "lastName": "Turner"
  },
  {
    "id": "70000000-0000-0000-0000-000000000013",
    "vendorId": "30000000-0000-0000-0000-000000000013",
    "email": "vendor13@campusfoodlink.example",
    "firstName": "Robin",
    "lastName": "Diaz"
  },
  {
    "id": "70000000-0000-0000-0000-000000000014",
    "vendorId": "30000000-0000-0000-0000-000000000014",
    "email": "vendor14@campusfoodlink.example",
    "firstName": "Cameron",
    "lastName": "Wells"
  },
  {
    "id": "70000000-0000-0000-0000-000000000015",
    "vendorId": "30000000-0000-0000-0000-000000000015",
    "email": "vendor15@campusfoodlink.example",
    "firstName": "Skyler",
    "lastName": "Price"
  },
  {
    "id": "70000000-0000-0000-0000-000000000016",
    "vendorId": "30000000-0000-0000-0000-000000000016",
    "email": "vendor16@campusfoodlink.example",
    "firstName": "Emery",
    "lastName": "Ross"
  },
  {
    "id": "70000000-0000-0000-0000-000000000017",
    "vendorId": "30000000-0000-0000-0000-000000000017",
    "email": "vendor17@campusfoodlink.example",
    "firstName": "Kendall",
    "lastName": "Ward"
  },
  {
    "id": "70000000-0000-0000-0000-000000000018",
    "vendorId": "30000000-0000-0000-0000-000000000018",
    "email": "vendor18@campusfoodlink.example",
    "firstName": "Charlie",
    "lastName": "Nguyen"
  },
  {
    "id": "70000000-0000-0000-0000-000000000019",
    "vendorId": "30000000-0000-0000-0000-000000000019",
    "email": "vendor19@campusfoodlink.example",
    "firstName": "Peyton",
    "lastName": "Clark"
  }
];

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'Method not allowed' });
  try {
    const sql = neon(process.env.DATABASE_URL);
    const queries = [];
    for (const a of accounts) {
      queries.push(sql`
        INSERT INTO users (id, primaryemailaddress, campusid, vendorid,
          firstname, lastname, passwordhash)
        SELECT ${a.id}::uuid, ${a.email}, v.campusid, v.id,
          ${a.firstName}, ${a.lastName}, crypt(gen_random_uuid()::text, gen_salt('bf'))
        FROM vendors v WHERE v.id = ${a.vendorId}::uuid
        ON CONFLICT (id) DO NOTHING`);
      queries.push(sql`
        INSERT INTO userroles (userid, roleid)
        SELECT u.id, r.id FROM users u CROSS JOIN roles r
        WHERE u.id = ${a.id}::uuid AND u.vendorid = ${a.vendorId}::uuid
          AND u.primaryemailaddress = ${a.email} AND r.roletype = 'Vendor'
        ON CONFLICT DO NOTHING`);
      queries.push(sql`
        INSERT INTO mealbalances (studentid, currentbalance)
        SELECT id, 0 FROM users
        WHERE id = ${a.id}::uuid AND vendorid = ${a.vendorId}::uuid
          AND primaryemailaddress = ${a.email}
        ON CONFLICT (studentid) DO NOTHING`);
    }
    queries.push(sql`
      SELECT COUNT(*)::int AS count FROM users u
      JOIN userroles ur ON ur.userid = u.id
      JOIN roles r ON r.id = ur.roleid AND r.roletype = 'Vendor'
      JOIN mealbalances mb ON mb.studentid = u.id
      WHERE u.primaryemailaddress LIKE 'vendor%@campusfoodlink.example'`);
    const result = await sql.transaction(queries);
    return res.status(200).json({ ok: true, seededVendorAccounts: result.at(-1)[0].count });
  } catch (error) {
    console.error('Vendor seed failed:', error);
    return res.status(500).json({ ok: false, error: 'Vendor seed failed; check deployment logs' });
  }
}
