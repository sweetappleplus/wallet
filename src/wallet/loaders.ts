import { Injectable } from '@nestjs/common';
import DataLoader from 'dataloader';
import type { Transaction } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  toTransactionModel,
  TransactionModel,
} from './models/transaction.model.js';

export interface Loaders {
  /** Statement of an account, oldest first. */
  transactionsByAccount: DataLoader<number, TransactionModel[]>;
}

/** What resolvers receive through `@Context()`. */
export interface GraphQLContext {
  loaders: Loaders;
}

/**
 * Distributes rows fetched for a batch of accounts back to each account.
 * A transfer between two accounts of the batch appears in both statements.
 */
export function groupByAccount(
  accountIds: readonly number[],
  rows: readonly Transaction[],
): TransactionModel[][] {
  const byAccount = new Map<number, TransactionModel[]>(
    accountIds.map((id) => [id, []]),
  );
  for (const row of rows) {
    const model = toTransactionModel(row);
    if (row.accountFromId !== null) {
      byAccount.get(row.accountFromId)?.push(model);
    }
    if (row.accountToId !== null) {
      byAccount.get(row.accountToId)?.push(model);
    }
  }
  return accountIds.map((id) => byAccount.get(id) ?? []);
}

@Injectable()
export class LoaderFactory {
  constructor(private readonly prisma: PrismaService) {}

  /** Fresh loaders for one request, so batching never leaks across requests. */
  create(): Loaders {
    return {
      transactionsByAccount: new DataLoader(async (accountIds) => {
        const ids = [...accountIds];
        const rows = await this.prisma.transaction.findMany({
          where: {
            OR: [{ accountFromId: { in: ids } }, { accountToId: { in: ids } }],
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
        return groupByAccount(accountIds, rows);
      }),
    };
  }
}
