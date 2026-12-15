import { Context, Parent, ResolveField, Resolver } from '@nestjs/graphql';
import type { GraphQLContext } from './loaders.js';
import { AccountModel } from './models/account.model.js';
import { TransactionModel } from './models/transaction.model.js';

@Resolver(() => AccountModel)
export class AccountResolver {
  @ResolveField(() => [TransactionModel], {
    description: 'Every transaction touching this account, oldest first.',
  })
  transactions(
    @Parent() account: AccountModel,
    @Context() context: GraphQLContext,
  ): Promise<TransactionModel[]> {
    return context.loaders.transactionsByAccount.load(account.id);
  }
}
