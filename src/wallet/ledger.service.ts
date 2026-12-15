import { Injectable, Logger } from '@nestjs/common';
import {
  CurrencyMismatchError,
  IdempotencyConflictError,
  InsufficientFundsError,
  NotFoundError,
  ValidationError,
} from '../common/errors.js';
import { Decimal, formatMoney } from '../common/money.js';
import { Prisma, Transaction } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccountService, Db } from './account.service.js';
import {
  DepositInput,
  TransferInput,
  WithdrawInput,
} from './dto/movement.input.js';
import {
  toTransactionModel,
  TransactionModel,
} from './models/transaction.model.js';

const IDEMPOTENCY_KEY_MAX_LENGTH = 128;

/** A deposit (from = null), withdrawal (to = null) or transfer. */
interface Movement {
  fromAccountId: number | null;
  toAccountId: number | null;
  amount: Decimal;
  idempotencyKey: string | null;
}

interface LockedAccount {
  id: number;
  currency: string;
}

/**
 * Writes money movements. Every movement is one COMPLETED transaction row
 * inserted inside a database transaction; the debited account's row is
 * locked (`SELECT ... FOR UPDATE`) for the duration, which serializes all
 * debits of that account across every replica of this service.
 */
@Injectable()
export class LedgerService {
  private readonly logger = new Logger(LedgerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountService,
  ) {}

  deposit(input: DepositInput): Promise<TransactionModel> {
    return this.apply({
      fromAccountId: null,
      toAccountId: input.accountId,
      amount: input.amount,
      idempotencyKey: normalizeIdempotencyKey(input.idempotencyKey),
    });
  }

  withdraw(input: WithdrawInput): Promise<TransactionModel> {
    return this.apply({
      fromAccountId: input.accountId,
      toAccountId: null,
      amount: input.amount,
      idempotencyKey: normalizeIdempotencyKey(input.idempotencyKey),
    });
  }

  transfer(input: TransferInput): Promise<TransactionModel> {
    if (input.fromAccountId === input.toAccountId) {
      throw new ValidationError('Cannot transfer to the same account');
    }
    return this.apply({
      fromAccountId: input.fromAccountId,
      toAccountId: input.toAccountId,
      amount: input.amount,
      idempotencyKey: normalizeIdempotencyKey(input.idempotencyKey),
    });
  }

  private async apply(movement: Movement): Promise<TransactionModel> {
    if (!movement.amount.isPositive() || movement.amount.isZero()) {
      throw new ValidationError('Amount must be greater than zero');
    }

    // Fast path for a retried request: nothing to lock, nothing to write.
    const replayed = await this.findReplay(movement);
    if (replayed) {
      return replayed;
    }

    try {
      const row = await this.prisma.$transaction(
        (tx) => this.write(tx, movement),
        {
          // READ COMMITTED on purpose: every statement sees what was committed
          // before it, so the balance read after FOR UPDATE includes the
          // transaction that just held the lock. REPEATABLE READ would read a
          // stale snapshot taken before the lock was acquired.
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 5_000,
          timeout: 10_000,
        },
      );
      return toTransactionModel(row);
    } catch (error) {
      // Two requests with the same new key raced; the loser replays the winner.
      if (isUniqueViolation(error) && movement.idempotencyKey !== null) {
        const replayedAfterRace = await this.findReplay(movement);
        if (replayedAfterRace) {
          return replayedAfterRace;
        }
      }
      throw error;
    }
  }

  private async write(
    tx: Prisma.TransactionClient,
    movement: Movement,
  ): Promise<Transaction> {
    const from =
      movement.fromAccountId === null
        ? null
        : await this.lockAccount(tx, movement.fromAccountId);
    const to =
      movement.toAccountId === null
        ? null
        : await this.findAccount(tx, movement.toAccountId);

    if (from && to && from.currency !== to.currency) {
      throw new CurrencyMismatchError(from.currency, to.currency);
    }

    if (from) {
      // Read under the lock: nobody else can debit this account until commit.
      const balances = await this.accounts.findOne(tx, from.id);
      const available = balances?.available ?? new Decimal(0);
      if (available.lessThan(movement.amount)) {
        throw new InsufficientFundsError(
          from.id,
          formatMoney(available),
          formatMoney(movement.amount),
        );
      }
    }

    const row = await tx.transaction.create({
      data: {
        accountFromId: movement.fromAccountId,
        accountToId: movement.toAccountId,
        amount: movement.amount,
        status: 'COMPLETED',
        idempotencyKey: movement.idempotencyKey,
      },
    });
    this.logger.log(
      `Transaction ${row.id}: ${movement.fromAccountId ?? 'external'} -> ${movement.toAccountId ?? 'external'} ${formatMoney(movement.amount)}`,
    );
    return row;
  }

  /** Locks the account row; waits for a concurrent debit to commit first. */
  private async lockAccount(db: Db, accountId: number): Promise<LockedAccount> {
    const rows = await db.$queryRaw<LockedAccount[]>`
      SELECT id, currency FROM accounts WHERE id = ${accountId} FOR UPDATE
    `;
    return rows[0] ?? raise(new NotFoundError('Account', accountId));
  }

  private async findAccount(db: Db, accountId: number): Promise<LockedAccount> {
    const rows = await db.$queryRaw<LockedAccount[]>`
      SELECT id, currency FROM accounts WHERE id = ${accountId}
    `;
    return rows[0] ?? raise(new NotFoundError('Account', accountId));
  }

  /**
   * The transaction already written for this idempotency key, if any. A key
   * reused for a different movement is a client bug and is rejected.
   */
  private async findReplay(
    movement: Movement,
  ): Promise<TransactionModel | null> {
    if (movement.idempotencyKey === null) {
      return null;
    }
    const existing = await this.prisma.transaction.findUnique({
      where: { idempotencyKey: movement.idempotencyKey },
    });
    if (!existing) {
      return null;
    }
    const same =
      existing.accountFromId === movement.fromAccountId &&
      existing.accountToId === movement.toAccountId &&
      existing.amount.equals(movement.amount);
    if (!same) {
      throw new IdempotencyConflictError(movement.idempotencyKey);
    }
    return toTransactionModel(existing);
  }
}

export function normalizeIdempotencyKey(
  key: string | null | undefined,
): string | null {
  if (key === null || key === undefined) {
    return null;
  }
  const trimmed = key.trim();
  if (trimmed.length === 0 || trimmed.length > IDEMPOTENCY_KEY_MAX_LENGTH) {
    throw new ValidationError(
      `idempotencyKey must be 1-${IDEMPOTENCY_KEY_MAX_LENGTH} characters`,
    );
  }
  return trimmed;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

function raise(error: Error): never {
  throw error;
}
