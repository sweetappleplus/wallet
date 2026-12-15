import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Logger, Module } from '@nestjs/common';
import { GraphQLModule } from '@nestjs/graphql';
import { GraphQLError, GraphQLFormattedError } from 'graphql';
import { config } from './config.js';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { LoaderFactory } from './wallet/loaders.js';
import { WalletModule } from './wallet/wallet.module.js';

const logger = new Logger('GraphQL');

/**
 * Domain errors (see common/errors.ts) pass through untouched. Anything else
 * is a bug or an outage: log it with its stack and hide the details from the
 * client in production.
 */
function formatError(
  formatted: GraphQLFormattedError,
  error: unknown,
): GraphQLFormattedError {
  const code = formatted.extensions?.code;
  if (code !== undefined && code !== 'INTERNAL_SERVER_ERROR') {
    return formatted;
  }
  const original = error instanceof GraphQLError ? error.originalError : error;
  logger.error(
    formatted.message,
    original instanceof Error ? original.stack : undefined,
  );
  return config.production
    ? { ...formatted, message: 'Internal server error' }
    : formatted;
}

@Module({
  imports: [
    PrismaModule,
    HealthModule,
    WalletModule,
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      imports: [WalletModule],
      inject: [LoaderFactory],
      useFactory: (loaders: LoaderFactory) => ({
        autoSchemaFile: true,
        sortSchema: true,
        graphiql: config.graphqlPlayground,
        introspection: config.graphqlPlayground,
        includeStacktraceInErrorResponses: !config.production,
        formatError,
        // One set of DataLoaders per request: batching is scoped to the
        // request, so nothing is cached across requests or replicas.
        context: () => ({ loaders: loaders.create() }),
      }),
    }),
  ],
})
export class AppModule {}
