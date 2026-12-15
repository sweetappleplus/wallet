import { Args, Mutation, Resolver } from '@nestjs/graphql';
import {
  DepositInput,
  TransferInput,
  WithdrawInput,
} from './dto/movement.input.js';
import { LedgerService } from './ledger.service.js';
import { TransactionModel } from './models/transaction.model.js';

@Resolver()
export class LedgerResolver {
  constructor(private readonly ledger: LedgerService) {}

  @Mutation(() => TransactionModel, {
    description: 'Credits an account from outside the system.',
  })
  deposit(@Args('input') input: DepositInput): Promise<TransactionModel> {
    return this.ledger.deposit(input);
  }

  @Mutation(() => TransactionModel, {
    description:
      'Debits an account to outside the system. Fails with INSUFFICIENT_FUNDS when the amount exceeds `available`.',
  })
  withdraw(@Args('input') input: WithdrawInput): Promise<TransactionModel> {
    return this.ledger.withdraw(input);
  }

  @Mutation(() => TransactionModel, {
    description:
      'Moves money between two accounts in the same currency. Fails with INSUFFICIENT_FUNDS or CURRENCY_MISMATCH.',
  })
  transfer(@Args('input') input: TransferInput): Promise<TransactionModel> {
    return this.ledger.transfer(input);
  }
}
