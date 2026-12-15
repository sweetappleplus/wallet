import { Prisma } from '../generated/prisma/client.js';

/** One row per account with its balances, straight from the database. */
export interface AccountBalanceRow {
  id: number;
  userId: number;
  currency: string;
  balance: unknown;
  available: unknown;
}

/**
 * Balances for the accounts matching `where` (an expression over alias `a`).
 *
 * - balance   = completed credits - completed debits
 * - available = balance - outgoing holds that no follow-up transaction has
 *               captured or released yet (HELD rows without children)
 *
 * Incoming holds (money promised to the account) and FAILED rows count
 * towards nothing. Each lateral subquery is served by the index on
 * `account_to` / `account_from`, so the cost is proportional to the
 * account's own history, not to the size of the table.
 */
export function accountBalancesSql(where: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`
    SELECT a.id,
           a.user_id AS "userId",
           a.currency,
           COALESCE(credits.total, 0) - COALESCE(debits.total, 0) AS balance,
           COALESCE(credits.total, 0) - COALESCE(debits.total, 0)
             - COALESCE(debits.held, 0) AS available
    FROM accounts a
    LEFT JOIN LATERAL (
      SELECT SUM(t.amount) AS total
      FROM transactions t
      WHERE t.account_to = a.id AND t.status = 'COMPLETED'
    ) credits ON TRUE
    LEFT JOIN LATERAL (
      SELECT SUM(t.amount) FILTER (WHERE t.status = 'COMPLETED') AS total,
             SUM(t.amount) FILTER (
               WHERE t.status = 'HELD'
                 AND NOT EXISTS (SELECT 1 FROM transactions c WHERE c.parent_id = t.id)
             ) AS held
      FROM transactions t
      WHERE t.account_from = a.id
    ) debits ON TRUE
    WHERE ${where}
    ORDER BY a.id
  `;
}

export interface MonthlyStatsRow {
  month: string;
  currency: string;
  income: unknown;
  expense: unknown;
  count: number;
}

/**
 * Completed money flow between the user's accounts and other parties, per
 * calendar month (cut in `timeZone`) and currency. A transfer between two
 * accounts of the same user is neither income nor expense, so it is skipped;
 * that also keeps it from being counted once per side.
 */
export function monthlyStatsSql(userId: number, timeZone: string): Prisma.Sql {
  return Prisma.sql`
    SELECT to_char(t.created_at AT TIME ZONE ${timeZone}, 'YYYY-MM') AS month,
           a.currency,
           COALESCE(SUM(t.amount) FILTER (WHERE t.account_to = a.id), 0) AS income,
           COALESCE(SUM(t.amount) FILTER (WHERE t.account_from = a.id), 0) AS expense,
           COUNT(*)::int AS count
    FROM accounts a
    JOIN transactions t ON t.account_to = a.id OR t.account_from = a.id
    WHERE a.user_id = ${userId}
      AND t.status = 'COMPLETED'
      AND NOT EXISTS (
        SELECT 1
        FROM accounts other
        WHERE other.user_id = a.user_id
          AND other.id = CASE WHEN t.account_to = a.id THEN t.account_from ELSE t.account_to END
      )
    GROUP BY 1, 2
    ORDER BY 1, 2
  `;
}
