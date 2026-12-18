import { expect, it } from 'vitest';
import { avatarInitials, displayNameFor, validateDisplayName, validateNewPassword } from './staticAccount';

it('uses the saved display name and derives initials without exposing a username', () => {
  expect(displayNameFor({ email: 'collector@example.com', user_metadata: { display_name: 'Moon Walker' } } as never)).toBe('Moon Walker');
  expect(avatarInitials('Moon Walker')).toBe('MW');
  expect(displayNameFor({ email: 'collector@example.com', user_metadata: {} } as never)).toBe('collector');
});

it('validates name and password before making account updates', () => {
  expect(validateDisplayName(' ')).not.toBeNull();
  expect(validateDisplayName('Collector')).toBeNull();
  expect(validateNewPassword('short')).not.toBeNull();
  expect(validateNewPassword('StrongPassword42')).toBeNull();
});
