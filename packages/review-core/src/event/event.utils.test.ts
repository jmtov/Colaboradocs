import { describe, expect, it } from 'vitest';
import {
  normalizeLink,
  normalizePhone,
  validateEventInput,
  validateNewGuest,
} from './event.utils';

const person = {
  name: 'Rosa',
  phone: '300 123 4567',
  neighborhood: 'Vereda Uno',
  municipality: 'Pueblo',
};

describe('normalizePhone', () => {
  it('deja solo los dígitos, sin el 57', () => {
    expect(normalizePhone('+57 (300) 123-4567')).toBe('3001234567');
    expect(normalizePhone('llámame')).toBeNull();
  });
});

describe('normalizeLink', () => {
  it('solo admite enlaces web', () => {
    expect(normalizeLink('meet.example.com/x')).toBe(
      'https://meet.example.com/x',
    );
    expect(normalizeLink('javascript:alert(1)')).toBeNull();
    expect(normalizeLink('ftp://example.com/x')).toBeNull();
  });
});

describe('validateNewGuest', () => {
  it('una persona nueva no se guarda sin autorización', () => {
    expect(validateNewGuest({ person }).ok).toBe(false);
    expect(validateNewGuest({ person, consent: true }).ok).toBe(true);
  });
});

describe('validateEventInput', () => {
  it('pide lugar o enlace', () => {
    const base = { name: 'Reunión', date: '2027-01-05' };
    expect(validateEventInput(base).ok).toBe(false);
    expect(validateEventInput({ ...base, place: 'Sede' }).ok).toBe(true);
  });
});
