import { neon } from '@neondatabase/serverless';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Prevent browser/CDN caching so database updates show up immediately
  res.setHeader('Cache-Control', 'no-store');

  const sql = neon(process.env.DATABASE_URL);
  const { q = '', vendor = 'ALL', category = 'ALL' } = req.query;
  const searchPattern = `%${q.trim()}%`;

  try {
    // 1. Always fetch active vendors for the dropdown filter
    const vendors = await sql`
      SELECT
        v.ID AS id,
        v.BusinessName AS name,
        COALESCE(b.BoothNumber, 'CAMPUS') AS booth
      FROM Vendors v
      LEFT JOIN Booths b ON v.BoothID = b.ID
      WHERE v.Active = TRUE
      ORDER BY b.BoothNumber, v.BusinessName;
    `;

    // 2. Query matching menu items directly from PostgreSQL
    const items = await sql`
      SELECT
        mi.ID AS id,
        mi.ItemName AS name,
        mi.Price AS price,
        v.ID AS vendor_id,
        v.BusinessName AS vendor_name,
        v.EstimatedWaitMinutes AS wait,
        COALESCE(b.BoothNumber, 'CAMPUS') AS booth,
        COALESCE(b.LocationDescription, 'Purdue University') AS location,
        COALESCE(mc.CategoryName, 'Dining Court') AS category
      FROM MenuItems mi
      JOIN Vendors v ON mi.VendorID = v.ID
      LEFT JOIN Booths b ON v.BoothID = b.ID
      LEFT JOIN MenuCategories mc ON mi.MenuCategoryID = mc.ID
      WHERE mi.IsAvailable = TRUE
        AND v.Active = TRUE
        AND (${vendor} = 'ALL' OR v.BusinessName = ${vendor})
        AND (
          ${category} = 'ALL'
          OR (${category} = 'VEGETARIAN' AND (mi.ItemName ILIKE '%vegetarian%' OR mi.ItemName ILIKE '%vegan%'))
          OR (${category} NOT IN ('ALL', 'VEGETARIAN') AND mc.CategoryName = ${category})
        )
        AND (
          ${q.trim()} = ''
          OR mi.ItemName ILIKE ${searchPattern}
          OR v.BusinessName ILIKE ${searchPattern}
          OR b.BoothNumber ILIKE ${searchPattern}
          OR b.LocationDescription ILIKE ${searchPattern}
          OR mc.CategoryName ILIKE ${searchPattern}
        )
      ORDER BY b.BoothNumber, mi.ItemName
      LIMIT 250;
    `;

    return res.status(200).json({
      vendors,
      items: items.map(row => ({ ...row, price: Number(row.price) }))
    });
  } catch (err) {
    console.error('Database search error:', err);
    return res.status(500).json({ error: 'Failed to query database menus' });
  }
}
