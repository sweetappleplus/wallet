import { Injectable } from '@nestjs/common';
import { toDecimal } from '../common/money.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccountBalanceRow, accountBalancesSql } from './balance.sql.js';
import { AccountModel } from './models/account.model.js';

/** Either the shared client or an interactive transaction. */
export type Db = Pick<Prisma.TransactionClient, '$queryRaw'>;

@Injectable()
export class AccountService {
  constructor(private readonly prisma: PrismaService) {}

  /** All accounts of a user with balances, in one query. */
  findByUser(userId: number): Promise<AccountModel[]> {
    return this.findWithBalances(
      this.prisma,
      Prisma.sql`a.user_id = ${userId}`,
    );
  }

  /** One account with balances as seen by `db`, or null. */
  async findOne(db: Db, accountId: number): Promise<AccountModel | null> {
    const [account] = await this.findWithBalances(
      db,
      Prisma.sql`a.id = ${accountId}`,
    );
    return account ?? null;
  }

  private async findWithBalances(
    db: Db,
    where: Prisma.Sql,
  ): Promise<AccountModel[]> {
    const rows = await db.$queryRaw<AccountBalanceRow[]>(
      accountBalancesSql(where),
    );
    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      currency: row.currency,
      balance: toDecimal(row.balance),
      available: toDecimal(row.available),
    }));
  }
}
