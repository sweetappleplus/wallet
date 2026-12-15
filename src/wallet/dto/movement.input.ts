import { Field, InputType, Int } from '@nestjs/graphql';
import { DecimalScalar } from '../../common/decimal.scalar.js';
import { Decimal } from '../../common/money.js';

const IDEMPOTENCY_KEY_DESCRIPTION =
  'Optional client-generated key (1-128 characters). Repeating a request with the same key returns the original transaction instead of applying it again.';

@InputType()
export class DepositInput {
  @Field(() => Int)
  accountId!: number;

  @Field(() => DecimalScalar)
  amount!: Decimal;

  @Field(() => String, {
    nullable: true,
    description: IDEMPOTENCY_KEY_DESCRIPTION,
  })
  idempotencyKey?: string | null;
}

@InputType()
export class WithdrawInput {
  @Field(() => Int)
  accountId!: number;

  @Field(() => DecimalScalar)
  amount!: Decimal;

  @Field(() => String, {
    nullable: true,
    description: IDEMPOTENCY_KEY_DESCRIPTION,
  })
  idempotencyKey?: string | null;
}

@InputType()
export class TransferInput {
  @Field(() => Int)
  fromAccountId!: number;

  @Field(() => Int)
  toAccountId!: number;

  @Field(() => DecimalScalar)
  amount!: Decimal;

  @Field(() => String, {
    nullable: true,
    description: IDEMPOTENCY_KEY_DESCRIPTION,
  })
  idempotencyKey?: string | null;
}
