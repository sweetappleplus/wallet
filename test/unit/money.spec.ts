import { describe, expect, it } from 'vitest';
import { Decimal, formatMoney, parseMoney, toDecimal } from '../../src/common/money.js';

describe('parseMoney', () => {
  it.each(['0', '1', '10.5', '2500.10', '0.01', '9999999999999999.99', ' 7.00 '])(
    'accepts %j',
    (input) => {
      expect(parseMoney(input)).toBeInstanceOf(Decimal);
    },
  );

  it('keeps the exact value', () => {
    expect(parseMoney('0.10')!.plus(parseMoney('0.20')!).toString()).toBe('0.3');
    expect(parseMoney('2500.10')!.toFixed(2)).toBe('2500.10');
  });

  it.each(['', '-1', '1.234', '1e3', 'abc', '1,5', '.5', '5.', '12345678901234567', 'NaN', 'Infinity'])(
    'rejects %j',
    (input) => {
      expect(parseMoney(input)).toBeNull();
    },
  );

  it('accepts numbers that are exact to two decimals', () => {
    expect(parseMoney(10.5)!.toString()).toBe('10.5');
    expect(parseMoney(100)!.toString()).toBe('100');
  });

  it('rejects binary floating point noise', () => {
    expect(parseMoney(0.1 + 0.2)).toBeNull();
  });
});

describe('formatMoney', () => {
  it('always renders two fractional digits', () => {
    expect(formatMoney(new Decimal('5'))).toBe('5.00');
    expect(formatMoney('2500.1')).toBe('2500.10');
    expect(formatMoney(0)).toBe('0.00');
    expect(formatMoney(new Decimal('-12.5'))).toBe('-12.50');
  });
});

describe('toDecimal', () => {
  it('converts database representations', () => {
    expect(toDecimal('12.34').toFixed(2)).toBe('12.34');
    expect(toDecimal(7).toFixed(2)).toBe('7.00');
    const value = new Decimal('1.5');
    expect(toDecimal(value)).toBe(value);
  });

  it('rejects anything else', () => {
    expect(() => toDecimal(null)).toThrow(TypeError);
    expect(() => toDecimal({})).toThrow(TypeError);
  });
});
