import { GraphQLError } from 'graphql';

/**
 * Errors returned to API clients. Each carries a stable `extensions.code`
 * clients can branch on; the message is for humans.
 */
export class DomainError extends GraphQLError {
  constructor(
    message: string,
    code: string,
    extra: Record<string, unknown> = {},
  ) {
    super(message, { extensions: { code, ...extra } });
  }
}

export class ValidationError extends DomainError {
  constructor(message: string) {
    super(message, 'BAD_USER_INPUT');
  }
}

export class NotFoundError extends DomainError {
  constructor(entity: string, id: number | string) {
    super(`${entity} ${id} not found`, 'NOT_FOUND', { entity, id });
  }
}

export class InsufficientFundsError extends DomainError {
  constructor(accountId: number, available: string, requested: string) {
    super(
      `Account ${accountId} has ${available} available, ${requested} requested`,
      'INSUFFICIENT_FUNDS',
      { accountId, available, requested },
    );
  }
}

export class CurrencyMismatchError extends DomainError {
  constructor(from: string, to: string) {
    super(
      `Cannot transfer between accounts in different currencies (${from} -> ${to})`,
      'CURRENCY_MISMATCH',
      { from, to },
    );
  }
}

export class IdempotencyConflictError extends DomainError {
  constructor(idempotencyKey: string) {
    super(
      `Idempotency key "${idempotencyKey}" was already used for a different request`,
      'IDEMPOTENCY_CONFLICT',
      { idempotencyKey },
    );
  }
}
