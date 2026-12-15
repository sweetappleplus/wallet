import { describe, expect, it } from 'vitest';
import {
  account,
  deposit,
  errorCode,
  money,
  plus,
  transfer,
  uniqueKey,
  withdraw,
} from './client.js';

/**
 * Write-side checks. They only touch "Alice Jr" (account 1001, USD) and
 * "Charlotte" (501, USD), so the README users keep their seed balances.
 */
const SOURCE = 1001;
const SOURCE_OWNER = 'Alice Jr';
const TARGET = 501;
const TARGET_OWNER = 'Charlotte';
const GBP_ACCOUNT = 302;

describe('Mutation.deposit', () => {
  it('credits the account', async () => {
    const before = await account(SOURCE, SOURCE_OWNER);
    const response = await deposit({ accountId: SOURCE, amount: '100.00' });
    expect(response.errors).toBeUndefined();
    expect(response.data!.deposit).toMatchObject({
      amount: '100.00',
      status: 'COMPLETED',
      fromAccountId: null,
      toAccountId: SOURCE,
    });
    const after = await account(SOURCE, SOURCE_OWNER);
    expect(after.balance).toBe(money(plus(before.balance, '100')));
    expect(after.available).toBe(money(plus(before.available, '100')));
  });

  it('rejects unknown accounts and bad amounts', async () => {
    expect(errorCode(await deposit({ accountId: 999_999, amount: '1' }))).toBe('NOT_FOUND');
    expect(errorCode(await deposit({ accountId: SOURCE, amount: '0' }))).toBe('BAD_USER_INPUT');
    expect(errorCode(await deposit({ accountId: SOURCE, amount: '1.234' }))).toBe('BAD_USER_INPUT');
    expect(errorCode(await deposit({ accountId: SOURCE, amount: '-5' }))).toBe('BAD_USER_INPUT');
  });
});

describe('Mutation.withdraw', () => {
  it('debits the account', async () => {
    await deposit({ accountId: SOURCE, amount: '20' });
    const before = await account(SOURCE, SOURCE_OWNER);
    const response = await withdraw({ accountId: SOURCE, amount: '12.34' });
    expect(response.errors).toBeUndefined();
    expect(response.data!.withdraw).toMatchObject({ fromAccountId: SOURCE, toAccountId: null });
    const after = await account(SOURCE, SOURCE_OWNER);
    expect(after.balance).toBe(money(plus(before.balance, '-12.34')));
  });

  it('never overdraws', async () => {
    const before = await account(SOURCE, SOURCE_OWNER);
    const response = await withdraw({ accountId: SOURCE, amount: money(plus(before.available, '0.01')) });
    expect(errorCode(response)).toBe('INSUFFICIENT_FUNDS');
    const after = await account(SOURCE, SOURCE_OWNER);
    expect(after.balance).toBe(before.balance);
  });
});

describe('Mutation.transfer', () => {
  it('moves money between accounts of the same currency', async () => {
    await deposit({ accountId: SOURCE, amount: '10' });
    const sourceBefore = await account(SOURCE, SOURCE_OWNER);
    const targetBefore = await account(TARGET, TARGET_OWNER);

    const response = await transfer({ fromAccountId: SOURCE, toAccountId: TARGET, amount: '7.50' });
    expect(response.errors).toBeUndefined();
    expect(response.data!.transfer).toMatchObject({ fromAccountId: SOURCE, toAccountId: TARGET, amount: '7.50' });

    expect((await account(SOURCE, SOURCE_OWNER)).balance).toBe(money(plus(sourceBefore.balance, '-7.5')));
    expect((await account(TARGET, TARGET_OWNER)).balance).toBe(money(plus(targetBefore.balance, '7.5')));
  });

  it('rejects currency mismatch, self transfer and insufficient funds', async () => {
    expect(errorCode(await transfer({ fromAccountId: SOURCE, toAccountId: GBP_ACCOUNT, amount: '1' }))).toBe('CURRENCY_MISMATCH');
    expect(errorCode(await transfer({ fromAccountId: SOURCE, toAccountId: SOURCE, amount: '1' }))).toBe('BAD_USER_INPUT');
    expect(errorCode(await transfer({ fromAccountId: SOURCE, toAccountId: TARGET, amount: '99999999' }))).toBe('INSUFFICIENT_FUNDS');
    expect(errorCode(await transfer({ fromAccountId: SOURCE, toAccountId: 999_999, amount: '1' }))).toBe('NOT_FOUND');
  });
});

describe('idempotency keys', () => {
  it('replays the original transaction for a repeated request', async () => {
    const idempotencyKey = uniqueKey('dep');
    const before = await account(SOURCE, SOURCE_OWNER);

    const first = await deposit({ accountId: SOURCE, amount: '5', idempotencyKey });
    const second = await deposit({ accountId: SOURCE, amount: '5', idempotencyKey });
    expect(second.errors).toBeUndefined();
    expect(second.data!.deposit.id).toBe(first.data!.deposit.id);

    const after = await account(SOURCE, SOURCE_OWNER);
    expect(after.balance).toBe(money(plus(before.balance, '5')));
  });

  it('rejects a key reused for a different request', async () => {
    const idempotencyKey = uniqueKey('dep');
    await deposit({ accountId: SOURCE, amount: '5', idempotencyKey });
    expect(errorCode(await deposit({ accountId: SOURCE, amount: '6', idempotencyKey }))).toBe('IDEMPOTENCY_CONFLICT');
    expect(errorCode(await withdraw({ accountId: SOURCE, amount: '5', idempotencyKey }))).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('applies exactly once when the same key is sent concurrently', async () => {
    const idempotencyKey = uniqueKey('race');
    const before = await account(SOURCE, SOURCE_OWNER);

    const responses = await Promise.all(
      Array.from({ length: 8 }, () => deposit({ accountId: SOURCE, amount: '3', idempotencyKey })),
    );
    const ids = new Set(responses.map((r) => r.data?.deposit.id));
    expect(responses.every((r) => r.errors === undefined)).toBe(true);
    expect(ids.size).toBe(1);

    const after = await account(SOURCE, SOURCE_OWNER);
    expect(after.balance).toBe(money(plus(before.balance, '3')));
  });
});
