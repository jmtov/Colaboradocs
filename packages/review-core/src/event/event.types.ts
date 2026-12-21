import type { Label } from '../review/label.types';

/**
 * Un evento (una reunión). `date` es AAAA-MM-DD y `time` HH:MM; `time`, `link`, `description` y uno de
 * `place` o `link` pueden ir vacíos.
 */
export type EventFields = {
  /** La dirección de inscripción (`/inscripcion/<slug>`); vacía, sale del nombre. */
  slug?: string;
  name: string;
  date: string;
  time: string;
  place: string;
  /** Para reuniones virtuales. */
  link: string;
  description: string;
};

/** Lo que se manda al crear o editar. `guestIds` (personas ya guardadas) solo vale al crear. */
export type EventInput = EventFields & {
  labelIds: string[];
  guestIds?: string[];
};

export type EventListItem = EventFields & {
  id: string;
  labels: Label[];
  invited: number;
  attended: number;
};

/** Los datos de una persona que va a eventos. No tiene acceso a la app (aunque puede estar enlazada a quien sí). */
export type PersonInput = {
  name: string;
  /** Solo dígitos (ver `normalizePhone`). */
  phone: string;
  neighborhood: string;
  municipality: string;
};

export type Person = PersonInput & { id: string; isTeam: boolean };

/** Alguien que ya tiene ese teléfono (respuesta `conflict`). */
export type PersonMatch = { id: string; name: string; neighborhood: string };

/**
 * A quién se puede invitar: una persona guardada (`personId`) o alguien del equipo que todavía no
 * tiene sus datos (`reviewerId`).
 */
export type Candidate = {
  personId: string | null;
  reviewerId: string | null;
  name: string;
  /** Barrio o vereda y municipio, si ya hay datos. */
  detail: string | null;
};

/** Una persona dentro de un evento: invitada y, si llegó, cuándo se marcó. */
export type EventGuest = Person & { attendedAt: string | null };

export type EventDetail = EventListItem & {
  /** Si cualquiera con la dirección puede inscribirse. */
  signupOpen: boolean;
  /** Inscripciones sin aprobar. */
  signups: Signup[];
  materials: EventMaterial[];
  guests: EventGuest[];
};

/**
 * Agregar a alguien a un evento: una persona guardada o una nueva (con autorización de datos).
 * `reviewerId` la enlaza con su acceso. Si el teléfono de la nueva ya existe, el servidor responde
 * `conflict` con quienes lo tienen; `sharedPhone` la crea igual (familias que comparten número).
 */
export type NewGuest = { attended?: boolean; reviewerId?: string } & (
  | { personId: string }
  | { person: PersonInput; consent: true; sharedPhone?: boolean }
);

export type GuestPatch = Partial<PersonInput> & { attended?: boolean };

/** Un documento o una presentación asociados a un evento. */
export type EventMaterial = { kind: 'document' | 'deck'; id: string };

/** Los datos de alguien del equipo, como los ve un admin en su ficha. */
export type PersonLink = {
  person: Person | null;
  /** Otras personas guardadas con el mismo teléfono. */
  duplicates: PersonMatch[];
};

/** Con cuál se queda el acceso; `drop` se junta con ella (su asistencia incluida) y desaparece. */
export type PersonChoice = { keep: string; drop?: string };

/** Alguien que se inscribió y espera aprobación; `known` son las personas guardadas con su teléfono. */
export type Signup = PersonInput & {
  id: string;
  createdAt: string;
  known: PersonMatch[];
};

/** Lo que ve cualquiera antes de inscribirse. */
export type PublicEvent = { name: string };

/** Lo que ve quien tiene su enlace personal. */
export type Invite = Pick<
  EventFields,
  'name' | 'date' | 'time' | 'place' | 'link' | 'description'
>;
