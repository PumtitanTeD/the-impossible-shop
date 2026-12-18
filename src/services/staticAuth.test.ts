import { expect, it } from 'vitest';
import { authErrorMessage } from './staticAuth';

it('shows clear recovery errors without exposing raw server messages', () => {
  expect(authErrorMessage({ code: 'over_email_send_rate_limit', message: 'private server detail' })).toBe('Too many attempts. Please wait and try again.');
  expect(authErrorMessage({ code: 'weak_password', message: 'private server detail' })).toBe('Choose a stronger password.');
  expect(authErrorMessage({ code: 'same_password' })).toBe('Choose a password you have not used for this account.');
  expect(authErrorMessage({ code: 'otp_expired' })).toBe('This reset link has expired. Request a new link.');
});
