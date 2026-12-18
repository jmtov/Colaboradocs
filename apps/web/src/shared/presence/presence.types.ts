import type { OnlinePerson } from '@colaboradocs/review-core';

/** De dónde sale la presencia: quién está y, para cada uno, su foto. */
export type PresenceSource = {
  online: () => OnlinePerson[];
  photoOf: (person: OnlinePerson) => string | null;
  isOnline: (id: string, name: string) => boolean;
};

/** El lugar donde está alguien. Sin título: un documento que quien mira no tiene en su lista. */
export type Place = { id: string; title: string | null };

export type Present = {
  id: string;
  name: string;
  photo: string | null;
  /** La versión de su imagen, para su detalle. */
  avatarAt: string | null;
  places: Place[];
};
