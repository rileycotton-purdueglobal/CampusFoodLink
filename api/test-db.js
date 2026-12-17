import { neon } from '@neondatabase/serverless';

// Reports whether the Neon PostgreSQL configuration is reachable for shared page status indicators.
export default async function handler(req, res) {
  try {
    if (!process.env.DATABASE_URL) {
      return res.status(500).json({
        connected: false,
        error: 'DATABASE_URL is missing in Vercel Environment Variables.'
      });
    }

    const sql = neon(process.env.DATABASE_URL);
    const result = await sql`SELECT NOW() AS server_time`;

    return res.status(200).json({
      connected: true,
      server_time: result[0].server_time
    });
  } catch (error) {
    return res.status(500).json({
      connected: false,
      error: error.message
    });
  }
}
