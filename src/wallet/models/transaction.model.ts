import {
  Field,
  GraphQLISODateTime,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import { DecimalScalar } from '../../common/decimal.scalar.js';
import { Decimal } from '../../common/money.js';
import type { Transaction } from '../../generated/prisma/client.js';
import { TransactionStatus } from '../../generated/prisma/enums.js';

registerEnumType(TransactionStatus, {
  name: 'TransactionStatus',
  description:
    'HELD: reserved, not yet settled. COMPLETED: settled. FAILED: rejected or released.',
});

@ObjectType('Transaction')
export class TransactionModel {
  @Field(() => Int)
  id!: number;

  @Field(() => DecimalScalar, { description: 'Always positive.' })
  amount!: Decimal;

  @Field(() => TransactionStatus)
  status!: TransactionStatus;

  @Field(() => GraphQLISODateTime)
  createdAt!: Date;

  @Field(() => Int, {
    nullable: true,
    description: 'Debited account; null for a deposit.',
  })
  fromAccountId!: number | null;

  @Field(() => Int, {
    nullable: true,
    description: 'Credited account; null for a withdrawal.',
  })
  toAccountId!: number | null;

  @Field(() => Int, {
    nullable: true,
    description: 'Transaction this one settles (capture, release, refund).',
  })
  parentId!: number | null;

  @Field(() => String, { nullable: true })
  idempotencyKey!: string | null;
}

export function toTransactionModel(row: Transaction): TransactionModel {
  return {
    id: row.id,
    amount: row.amount,
    status: row.status,
    createdAt: row.createdAt,
    fromAccountId: row.accountFromId,
    toAccountId: row.accountToId,
    parentId: row.parentId,
    idempotencyKey: row.idempotencyKey,
  };
}
