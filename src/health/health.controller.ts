import { Controller, Get } from '@nestjs/common';
import { INSTANCE_ID } from '../common/instance.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** 200 when this replica can reach the database, 500 otherwise. */
  @Get()
  async check(): Promise<{ status: 'ok'; instance: string }> {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', instance: INSTANCE_ID };
  }
}
