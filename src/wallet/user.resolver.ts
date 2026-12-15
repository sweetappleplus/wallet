import { Args, Parent, Query, ResolveField, Resolver } from '@nestjs/graphql';
import { AccountService } from './account.service.js';
import { AccountModel } from './models/account.model.js';
import { MonthlyStatsModel } from './models/monthly-stats.model.js';
import { UserModel } from './models/user.model.js';
import { UserService } from './user.service.js';

@Resolver(() => UserModel)
export class UserResolver {
  constructor(
    private readonly userService: UserService,
    private readonly accountService: AccountService,
  ) {}

  @Query(() => UserModel, {
    nullable: true,
    description: 'A user by exact name, or null when there is no such user.',
  })
  user(@Args('name') name: string): Promise<UserModel | null> {
    return this.userService.findByName(name);
  }

  @ResolveField(() => [AccountModel])
  accounts(@Parent() user: UserModel): Promise<AccountModel[]> {
    return this.accountService.findByUser(user.id);
  }

  @ResolveField(() => [MonthlyStatsModel])
  monthlyStats(
    @Parent() user: UserModel,
    @Args('timeZone', {
      nullable: true,
      defaultValue: 'UTC',
      description:
        'IANA time zone the months are cut in, e.g. "Europe/Berlin".',
    })
    timeZone: string,
  ): Promise<MonthlyStatsModel[]> {
    return this.userService.monthlyStats(user.id, timeZone);
  }
}
