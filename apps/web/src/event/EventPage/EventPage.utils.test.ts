import type { EventGuest } from '@colaboradocs/review-core';
import { describe, expect, it } from 'vitest';
import { guestsCsv, visibleGuests } from './EventPage.utils';

const guest = (name: string, attendedAt: string | null): EventGuest => ({
  id: name,
  name,
  phone: '3001234567',
  neighborhood: 'Vereda Uno',
  municipality: 'Pueblo',
  isTeam: false,
  attendedAt,
});

const guests = [guest('Rosa', '2027-01-05'), guest('Iván', null)];

describe('visibleGuests', () => {
  it('«asistentes» deja solo a quienes llegaron', () => {
    const names = (view: 'all' | 'attended') =>
      visibleGuests(guests, '', view).map((item) => item.name);
    expect(names('all')).toEqual(['Rosa', 'Iván']);
    expect(names('attended')).toEqual(['Rosa']);
  });

  it('busca por nombre sin tildes', () => {
    expect(visibleGuests(guests, 'ivan', 'all')).toHaveLength(1);
  });
});

describe('guestsCsv', () => {
  it('una celda que empieza como fórmula no se ejecuta en Excel', () => {
    expect(guestsCsv([guest('=1+1', null)])).toContain(`"'=1+1"`);
  });
});
