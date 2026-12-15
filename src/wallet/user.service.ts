import { Injectable } from '@nestjs/common';
import { ValidationError } from '../common/errors.js';
import { toDecimal } from '../common/money.js';
import { isValidTimeZone } from '../common/time-zone.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MonthlyStatsRow, monthlyStatsSql } from './balance.sql.js';
import { MonthlyStatsModel } from './models/monthly-stats.model.js';
import { UserModel } from './models/user.model.js';

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  /** Exact, case-sensitive match: "Alice" and "alice" are different users. */
  findByName(name: string): Promise<UserModel | null> {
    return this.prisma.user.findUnique({
      where: { name },
      select: { id: true, name: true },
    });
  }

  async monthlyStats(
    userId: number,
    timeZone: string,
  ): Promise<MonthlyStatsModel[]> {
    if (!isValidTimeZone(timeZone)) {
      throw new ValidationError(`Unknown time zone "${timeZone}"`);
    }
    const rows = await this.prisma.$queryRaw<MonthlyStatsRow[]>(
      monthlyStatsSql(userId, timeZone),
    );
    return rows.map((row) => ({
      month: row.month,
      currency: row.currency,
      income: toDecimal(row.income),
      expense: toDecimal(row.expense),
      count: row.count,
    }));
  }
}
