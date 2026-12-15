import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from '../config.js';
import { PrismaClient } from '../generated/prisma/client.js';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super({
      adapter: new PrismaPg({ connectionString: config.databaseUrl }),
      // PRISMA_LOG=query prints every SQL statement; handy to count round trips.
      log: process.env.PRISMA_LOG === 'query' ? ['query'] : [],
    });
  }

  async onModuleInit() {
    // Fail fast at start-up instead of on the first request.
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
