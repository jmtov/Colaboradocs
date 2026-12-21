import { EVENT_TIME_ZONE } from '@colaboradocs/review-core';

/** Hoy (AAAA-MM-DD) donde ocurren los eventos, no en Greenwich, que es donde corre el Worker. */
export function eventToday(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: EVENT_TIME_ZONE }).format(
    now,
  );
}
