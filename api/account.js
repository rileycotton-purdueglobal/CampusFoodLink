import { neon } from '@neondatabase/serverless';

// Handles student account reads and dining-balance deposits for the shared account page.
export default async function handler(req, res) {
  // Neon serverless SQL keeps PostgreSQL access lightweight in a Vercel-style API handler.
  const sql = neon(process.env.DATABASE_URL);

  try {
    if (req.method === 'GET') {
      const { userId } = req.query;
      if (!userId) {
        return res.status(400).json({ ok: false, error: 'Missing userId' });
      }

      const users = await sql`
        SELECT id, firstname, lastname, primaryemailaddress, studentemailaddress
        FROM users
        WHERE id = ${userId}
        LIMIT 1
      `;

      if (users.length === 0) {
        return res.status(404).json({ ok: false, error: 'User not found' });
      }

      const balances = await sql`
        SELECT currentbalance
        FROM mealbalances
        WHERE studentid = ${userId}
        LIMIT 1
      `;

      const transactions = await sql`
        SELECT id, amount, transactiontype, timestamp
        FROM transactionhistory
        WHERE studentid = ${userId}
        ORDER BY timestamp DESC
        LIMIT 10
      `;

      return res.status(200).json({
        ok: true,
        user: users[0],
        balance: balances.length > 0 ? Number(balances[0].currentbalance) : null,
        transactions
      });
    }

    if (req.method === 'POST') {
      const { userId, amount } = req.body;
      const addAmount = Number(amount) || 25;

      if (!userId || addAmount <= 0) {
        return res.status(400).json({ ok: false, error: 'Invalid userId or amount' });
      }

      const updated = await sql`
        UPDATE mealbalances
        SET currentbalance = currentbalance + ${addAmount},
            lastupdated = NOW()
        WHERE studentid = ${userId}
        RETURNING currentbalance
      `;

      if (updated.length === 0) {
        return res.status(404).json({ ok: false, error: 'No meal balance account found for this role.' });
      }

      await sql`
        INSERT INTO transactionhistory (studentid, amount, transactiontype)
        VALUES (${userId}, ${addAmount}, 'Deposit')
      `;

      return res.status(200).json({
        ok: true,
        balance: Number(updated[0].currentbalance)
      });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (error) {
    return res.status(500).json({ ok: false, error: error.message });
  }
}
