import { Field, Int, ObjectType } from '@nestjs/graphql';
import { DecimalScalar } from '../../common/decimal.scalar.js';
import { Decimal } from '../../common/money.js';

@ObjectType('Account')
export class AccountModel {
  @Field(() => Int)
  id!: number;

  @Field({ description: 'ISO 4217 code, e.g. USD' })
  currency!: string;

  @Field(() => DecimalScalar, {
    description: 'Settled funds: completed credits minus completed debits.',
  })
  balance!: Decimal;

  @Field(() => DecimalScalar, {
    description:
      'Funds that can be spent right now: balance minus outgoing holds that have not been captured or released.',
  })
  available!: Decimal;

  /** Owner; not exposed, used to resolve nested fields. */
  userId!: number;
}
