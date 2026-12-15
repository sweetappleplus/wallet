import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { INSTANCE_ID } from './common/instance.js';
import { config } from './config.js';

interface ResponseLike {
  setHeader(name: string, value: string): void;
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  // Lets a caller see which replica served the request.
  app.use((_req: unknown, res: ResponseLike, next: () => void) => {
    res.setHeader('X-Instance', INSTANCE_ID);
    next();
  });
  await app.listen(config.port, '0.0.0.0');
  Logger.log(
    `Instance ${INSTANCE_ID} listening on http://0.0.0.0:${config.port}/graphql`,
    'Bootstrap',
  );
}

await bootstrap();
