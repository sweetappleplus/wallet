import { Field, Int, ObjectType } from '@nestjs/graphql';
import { DecimalScalar } from '../../common/decimal.scalar.js';
import { Decimal } from '../../common/money.js';

@ObjectType('MonthlyStats', {
  description:
    "Completed money flow between the user and the outside world, per calendar month and currency. Transfers between the same user's accounts are not counted.",
})
export class MonthlyStatsModel {
  @Field({
    description: 'Calendar month as YYYY-MM in the requested time zone.',
  })
  month!: string;

  @Field({ description: 'ISO 4217 code the amounts are in.' })
  currency!: string;

  @Field(() => DecimalScalar, { description: 'Sum of completed credits.' })
  income!: Decimal;

  @Field(() => DecimalScalar, { description: 'Sum of completed debits.' })
  expense!: Decimal;

  @Field(() => Int, { description: 'Number of completed transactions.' })
  count!: number;
}
