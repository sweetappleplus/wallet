import { GraphQLError, Kind } from 'graphql';
import { describe, expect, it } from 'vitest';
import { DecimalScalar } from '../../src/common/decimal.scalar.js';
import { Decimal } from '../../src/common/money.js';

describe('Decimal scalar', () => {
  it('serializes to a string with two fractional digits', () => {
    expect(DecimalScalar.serialize(new Decimal('2500.1'))).toBe('2500.10');
    expect(DecimalScalar.serialize('0')).toBe('0.00');
  });

  it('parses JSON variables', () => {
    expect(DecimalScalar.parseValue('10.50')).toEqual(new Decimal('10.5'));
    expect(DecimalScalar.parseValue(3)).toEqual(new Decimal('3'));
  });

  it.each([-1, '1.234', '', 'x', true, null, {}])('rejects variable %j', (value) => {
    expect(() => DecimalScalar.parseValue(value)).toThrow(GraphQLError);
  });

  it('reports BAD_USER_INPUT', () => {
    try {
      DecimalScalar.parseValue('-1');
      expect.unreachable();
    } catch (error) {
      expect((error as GraphQLError).extensions.code).toBe('BAD_USER_INPUT');
    }
  });

  it('parses string, int and float literals', () => {
    expect(DecimalScalar.parseLiteral({ kind: Kind.STRING, value: '1.50' }, {})).toEqual(new Decimal('1.5'));
    expect(DecimalScalar.parseLiteral({ kind: Kind.INT, value: '7' }, {})).toEqual(new Decimal('7'));
    expect(DecimalScalar.parseLiteral({ kind: Kind.FLOAT, value: '7.25' }, {})).toEqual(new Decimal('7.25'));
  });

  it('rejects other literals', () => {
    expect(() => DecimalScalar.parseLiteral({ kind: Kind.BOOLEAN, value: true }, {})).toThrow(GraphQLError);
    expect(() => DecimalScalar.parseLiteral({ kind: Kind.FLOAT, value: '1.999' }, {})).toThrow(GraphQLError);
  });
});
