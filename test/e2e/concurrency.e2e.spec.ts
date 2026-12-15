import { describe, expect, it } from 'vitest';
import { account, deposit, errorCode, money, withdraw } from './client.js';

// Acme Payroll's USD account: no other suite and no README user touches it.
const SOURCE = 701;
const SOURCE_OWNER = 'Acme Payroll';
const EXPECTED_REPLICAS = Number(process.env.EXPECT_REPLICAS ?? '1');

describe('concurrent withdrawals across replicas', () => {
  it('lets exactly as many through as the balance covers', async () => {
    await deposit({ accountId: SOURCE, amount: '1000' });
    const before = await account(SOURCE, SOURCE_OWNER);

    // Five withdrawals of `slice` fit into `available`, a sixth never does.
    const availableCents = Math.round(Number(before.available) * 100);
    const slice = money(Math.floor(availableCents / 5) / 100);
    const attempts = 20;

    const responses = await Promise.all(
      Array.from({ length: attempts }, () => withdraw({ accountId: SOURCE, amount: slice })),
    );

    const succeeded = responses.filter((r) => r.errors === undefined);
    const rejected = responses.filter((r) => errorCode(r) === 'INSUFFICIENT_FUNDS');
    expect(succeeded).toHaveLength(5);
    expect(rejected).toHaveLength(attempts - 5);

    const after = await account(SOURCE, SOURCE_OWNER);
    expect(after.available).toBe(money((availableCents - 5 * Math.round(Number(slice) * 100)) / 100));
    expect(Number(after.available)).toBeGreaterThanOrEqual(0);

    const instances = new Set(responses.map((r) => r.instance));
    expect(instances.size).toBeGreaterThanOrEqual(EXPECTED_REPLICAS);
  });
});
