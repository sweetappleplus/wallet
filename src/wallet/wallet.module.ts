import { Module } from '@nestjs/common';
import { AccountResolver } from './account.resolver.js';
import { AccountService } from './account.service.js';
import { LedgerResolver } from './ledger.resolver.js';
import { LedgerService } from './ledger.service.js';
import { LoaderFactory } from './loaders.js';
import { UserResolver } from './user.resolver.js';
import { UserService } from './user.service.js';

@Module({
  providers: [
    UserService,
    AccountService,
    LedgerService,
    LoaderFactory,
    UserResolver,
    AccountResolver,
    LedgerResolver,
  ],
  exports: [LoaderFactory],
})
export class WalletModule {}
