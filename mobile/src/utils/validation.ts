// Client-side validation mirrors backend rules in backend/app/api/auth.py.

export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/;

export interface PasswordChecks {
  length: boolean;
  letter: boolean;
  number: boolean;
}

export function checkPassword(password: string): PasswordChecks {
  return {
    length: password.length >= 8 && password.length <= 128,
    letter: /[A-Za-z]/.test(password),
    number: /\d/.test(password),
  };
}

export function isStrongPassword(password: string): boolean {
  const checks = checkPassword(password);
  return checks.length && checks.letter && checks.number;
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Email is required.';
  if (!EMAIL_PATTERN.test(trimmed)) return 'Enter a valid email address.';
  return null;
}

export function validateFullName(name: string): string | null {
  const cleaned = name.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Name is required.';
  if (cleaned.length < 2 || cleaned.length > 80) return 'Name must be between 2 and 80 characters.';
  return null;
}

export function validateNewPassword(password: string): string | null {
  if (!password) return 'Password is required.';
  if (!isStrongPassword(password)) {
    return 'Use at least 8 characters with at least one letter and one number.';
  }
  return null;
}

export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
  return (first + last).toUpperCase();
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
