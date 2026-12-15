import { GraphQLError, GraphQLScalarType, Kind } from 'graphql';
import { Decimal, formatMoney, parseMoney } from './money.js';

function invalid(value: unknown): GraphQLError {
  return new GraphQLError(
    `Decimal must be a non-negative number with at most two fractional digits, got ${JSON.stringify(value)}`,
    { extensions: { code: 'BAD_USER_INPUT' } },
  );
}

/**
 * Money on the wire. Serialized as a string with two fractional digits
 * ("2500.10") so no client ever receives a binary float; accepted as a
 * string or a numeric literal on input.
 */
export const DecimalScalar = new GraphQLScalarType<Decimal, string>({
  name: 'Decimal',
  description:
    'An exact decimal amount with up to two fractional digits, serialized as a string such as "2500.10".',

  serialize(value) {
    return formatMoney(value);
  },

  parseValue(value) {
    const parsed =
      typeof value === 'string' || typeof value === 'number'
        ? parseMoney(value)
        : null;
    if (parsed === null) {
      throw invalid(value);
    }
    return parsed;
  },

  parseLiteral(ast) {
    if (
      ast.kind === Kind.STRING ||
      ast.kind === Kind.INT ||
      ast.kind === Kind.FLOAT
    ) {
      const parsed = parseMoney(ast.value);
      if (parsed !== null) {
        return parsed;
      }
      throw invalid(ast.value);
    }
    throw invalid(ast.kind);
  },
});
