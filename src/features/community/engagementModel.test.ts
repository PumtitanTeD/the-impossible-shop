import { describe, expect, it } from 'vitest';
import { validateComment, validateCreatorProfile, validateReport } from './engagementModel';

describe('Creator Hub input validation', () => {
  it('accepts a public pen name and rejects email-like or control characters', () => {
    expect(validateCreatorProfile('Moon Maker', 'Dreams and stories.')).toBeNull();
    expect(validateCreatorProfile('person@example.com', '')).toBeTruthy();
    expect(validateCreatorProfile('A', '')).toBeTruthy();
    expect(validateCreatorProfile('Maker', 'line\nprivate')).toBeTruthy();
  });

  it('keeps comments plain and bounded', () => {
    expect(validateComment('A thoughtful comment')).toBeNull();
    expect(validateComment('   ')).toBeTruthy();
    expect(validateComment('x'.repeat(501))).toBeTruthy();
    expect(validateComment('hello\nworld')).toBeTruthy();
  });

  it('requires an allowed report reason and bounded description', () => {
    expect(validateReport('spam', '')).toBeNull();
    expect(validateReport('unknown' as 'spam', '')).toBeTruthy();
    expect(validateReport('other', 'x'.repeat(501))).toBeTruthy();
  });
});
