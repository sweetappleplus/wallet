import { describe, expect, it } from 'vitest';
import { Decimal } from '../../src/common/money.js';
import type { Transaction } from '../../src/generated/prisma/client.js';
import { groupByAccount } from '../../src/wallet/loaders.js';

function row(id: number, from: number | null, to: number | null): Transaction {
  return {
    id,
    accountFromId: from,
    accountToId: to,
    amount: new Decimal('1'),
    status: 'COMPLETED',
    parentId: null,
    idempotencyKey: null,
    createdAt: new Date(id * 1000),
  };
}

describe('groupByAccount', () => {
  it('returns one list per requested account, in request order', () => {
    const rows = [row(1, null, 10), row(2, 10, 20), row(3, 20, null), row(4, 30, 99)];
    const [ten, twenty, missing] = groupByAccount([10, 20, 40], rows);
    expect(ten.map((t) => t.id)).toEqual([1, 2]);
    expect(twenty.map((t) => t.id)).toEqual([2, 3]);
    expect(missing).toEqual([]);
  });

  it('keeps the database order', () => {
    const rows = [row(5, null, 1), row(6, 1, null), row(7, null, 1)];
    const [one] = groupByAccount([1], rows);
    expect(one.map((t) => t.id)).toEqual([5, 6, 7]);
  });

  it('maps column names to API names', () => {
    const [one] = groupByAccount([1], [row(9, 1, 2)]);
    expect(one[0]).toMatchObject({ id: 9, fromAccountId: 1, toAccountId: 2, status: 'COMPLETED' });
  });
});
