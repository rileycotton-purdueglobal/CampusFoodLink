import { neon } from '@neondatabase/serverless';

// Account profile, balance, and transaction history for students and vendor users.
export default async function handler(req, res) {
  const sql = neon(process.env.DATABASE_URL);
  try {
    if (req.method === 'GET') {
      const { userId } = req.query;
      if (!userId) return res.status(400).json({ ok: false, error: 'Missing userId' });

      const users = await sql`
        SELECT id, firstname, lastname, primaryemailaddress, studentemailaddress
        FROM users WHERE id = ${userId} LIMIT 1
      `;
      if (!users.length) return res.status(404).json({ ok: false, error: 'User not found' });

      const balances = await sql`
        SELECT currentbalance, lastupdated
        FROM mealbalances WHERE studentid = ${userId} LIMIT 1
      `;

      // The order links both the purchasing student and receiving vendor to the vendor name.
      // Deposits have no order and therefore no vendor or order status.
      const transactions = await sql`
        SELECT
          th.id,
          th.orderid AS "orderId",
          th.amount,
          th.transactiontype,
          th.timestamp,
          v.id AS "vendorId",
          v.businessname AS "vendorName",
          COALESCE(o.status, 'Recorded') AS status
        FROM transactionhistory th
        LEFT JOIN orders o ON o.id = th.orderid
        LEFT JOIN vendors v ON v.id = o.vendorid
        WHERE th.studentid = ${userId}
        ORDER BY th.timestamp DESC, th.id DESC
        LIMIT 1000
      `;

      return res.status(200).json({
        ok: true,
        user: users[0],
        balance: balances.length ? Number(balances[0].currentbalance) : null,
        balanceLastUpdated: balances.length ? balances[0].lastupdated : null,
        transactions,
        transactionLimit: 1000,
        hasMoreTransactions: transactions.length === 1000
      });
    }

    if (req.method === 'POST') {
      // Preserve the existing $25 deposit workflow. A separate transaction-safe
      // deposit implementation should eventually replace this legacy logic.
      const { userId, amount } = req.body || {};
      const addAmount = amount === undefined ? 25 : Number(amount);
      if (!userId || !Number.isFinite(addAmount) || addAmount <= 0 || Math.round(addAmount * 100) !== addAmount * 100) {
        return res.status(400).json({ ok: false, error: 'Invalid userId or amount' });
      }
      const [updated] = await sql.transaction([
        sql`UPDATE mealbalances
            SET currentbalance = currentbalance + ${addAmount}, lastupdated = NOW()
            WHERE studentid = ${userId}
            RETURNING currentbalance`,
        sql`INSERT INTO transactionhistory (studentid, amount, transactiontype)
            SELECT ${userId}, ${addAmount}, 'Deposit'
            WHERE EXISTS (SELECT 1 FROM mealbalances WHERE studentid = ${userId})`
      ]);
      if (!updated.length) return res.status(404).json({ ok: false, error: 'No meal balance account found for this role.' });
      return res.status(200).json({ ok: true, balance: Number(updated[0].currentbalance) });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (error) {
    console.error('Account API error', { code: error.code, message: error.message });
    return res.status(500).json({ ok: false, error: 'Account request failed' });
  }
}
