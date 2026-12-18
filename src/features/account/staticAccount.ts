import type { User } from '@supabase/supabase-js';

export function displayNameFor(user: User): string {
  const metadata = user.user_metadata;
  for (const key of ['display_name', 'full_name', 'name']) {
    const value: unknown = metadata?.[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return user.email?.split('@')[0] || 'Collector';
}

export function avatarInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0]?.[0] || 'C').toLocaleUpperCase();
}

export function validateDisplayName(value: string): string | null {
  const name = value.trim();
  if (name.length < 2 || name.length > 80) return 'Display name must be 2–80 characters.';
  if (/[\u0000-\u001f\u007f]/.test(name)) return 'Display name contains unsupported characters.';
  return null;
}

export function validateNewPassword(value: string): string | null {
  if (value.length < 8 || !/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    return 'Use at least 8 characters, including a letter and a number.';
  }
  return null;
}
