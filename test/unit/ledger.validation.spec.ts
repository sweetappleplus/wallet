import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/common/errors.js';
import { isValidTimeZone } from '../../src/common/time-zone.js';
import { normalizeIdempotencyKey } from '../../src/wallet/ledger.service.js';

describe('normalizeIdempotencyKey', () => {
  it('passes null and undefined through as null', () => {
    expect(normalizeIdempotencyKey(null)).toBeNull();
    expect(normalizeIdempotencyKey(undefined)).toBeNull();
  });

  it('trims surrounding whitespace', () => {
    expect(normalizeIdempotencyKey('  abc ')).toBe('abc');
  });

  it('rejects empty and oversized keys', () => {
    expect(() => normalizeIdempotencyKey('   ')).toThrow(ValidationError);
    expect(() => normalizeIdempotencyKey('k'.repeat(129))).toThrow(ValidationError);
    expect(normalizeIdempotencyKey('k'.repeat(128))).toHaveLength(128);
  });
});

describe('isValidTimeZone', () => {
  it.each(['UTC', 'Europe/Berlin', 'America/New_York', 'Asia/Singapore'])('accepts %s', (zone) => {
    expect(isValidTimeZone(zone)).toBe(true);
  });

  it.each(['', 'Mars/Olympus', 'GMT+25', 'not a zone'])('rejects %j', (zone) => {
    expect(isValidTimeZone(zone)).toBe(false);
  });
});
