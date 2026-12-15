import { describe, expect, it } from 'vitest';
import { errorCode, gql } from './client.js';

/**
 * Read-side checks against the seed data. Nothing here or in the other
 * suites writes to Alice's accounts, so these values stay stable across runs.
 */

const USER_QUERY = `
  query ($name: String!, $timeZone: String) {
    user(name: $name) {
      name
      accounts {
        id
        currency
        balance
        available
        transactions { id amount status createdAt fromAccountId toAccountId parentId }
      }
      monthlyStats(timeZone: $timeZone) { month currency income expense count }
    }
  }`;

interface UserPayload {
  user: {
    name: string;
    accounts: {
      id: number;
      currency: string;
      balance: string;
      available: string;
      transactions: { id: number; status: string }[];
    }[];
    monthlyStats: { month: string; currency: string; income: string; expense: string; count: number }[];
  } | null;
}

describe('Query.user', () => {
  it('returns Alice with balances, holds and per-currency monthly stats', async () => {
    const { data, errors } = await gql<UserPayload>(USER_QUERY, { name: 'Alice' });
    expect(errors).toBeUndefined();
    const user = data!.user!;
    expect(user.name).toBe('Alice');

    const byId = Object.fromEntries(user.accounts.map((a) => [a.id, a]));
    // 101: completed credits - completed debits; one active hold of 300.
    expect(byId[101]).toMatchObject({ currency: 'USD', balance: '5723.68', available: '5423.68' });
    // 102: hold #32 (200) is still open.
    expect(byId[102]).toMatchObject({ balance: '501.23', available: '301.23' });
    // 103: FAILED #39 counts for nothing.
    expect(byId[103]).toMatchObject({ currency: 'EUR', balance: '972.62', available: '972.62' });
    expect(byId[104]).toMatchObject({ currency: 'GBP', balance: '0.00', available: '0.00' });

    // A statement lists every status, oldest first.
    const statuses = new Set(byId[101].transactions.map((t) => t.status));
    expect(statuses).toEqual(new Set(['HELD', 'COMPLETED', 'FAILED']));
    expect(byId[101].transactions[0].id).toBe(1);

    expect(user.monthlyStats).toEqual([
      { month: '2025-12', currency: 'USD', income: '2500.10', expense: '0.00', count: 1 },
      { month: '2026-01', currency: 'USD', income: '2550.40', expense: '265.66', count: 7 },
      { month: '2026-02', currency: 'EUR', income: '1012.00', expense: '59.97', count: 4 },
      { month: '2026-02', currency: 'USD', income: '226.77', expense: '1212.33', count: 10 },
      { month: '2026-03', currency: 'EUR', income: '20.69', expense: '0.10', count: 3 },
      { month: '2026-03', currency: 'USD', income: '2500.10', expense: '64.50', count: 2 },
      { month: '2026-12', currency: 'USD', income: '0.00', expense: '9.97', count: 1 },
    ]);
  });

  it('cuts months in the requested time zone', async () => {
    // #11 was made at 2026-01-31 23:30 New York time: January there, February in UTC.
    const { data } = await gql<UserPayload>(USER_QUERY, { name: 'Alice', timeZone: 'America/New_York' });
    const january = data!.user!.monthlyStats.find((m) => m.month === '2026-01' && m.currency === 'USD');
    expect(january).toMatchObject({ income: '2551.93', expense: '278.00', count: 10 });
  });

  it('rejects an unknown time zone', async () => {
    const response = await gql<UserPayload>(USER_QUERY, { name: 'Alice', timeZone: 'Mars/Olympus' });
    expect(errorCode(response)).toBe('BAD_USER_INPUT');
  });

  it('matches names exactly and returns null for unknown users', async () => {
    const lower = await gql<UserPayload>(USER_QUERY, { name: 'alice' });
    expect(lower.data!.user!.accounts.map((a) => a.id)).toEqual([401]);

    const nobody = await gql<UserPayload>(USER_QUERY, { name: 'Nobody' });
    expect(nobody.errors).toBeUndefined();
    expect(nobody.data!.user).toBeNull();
  });
});
