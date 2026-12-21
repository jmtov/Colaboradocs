import type { Candidate } from '@colaboradocs/review-core';
import type { SelectItem } from '@enrique/ui';

/** Quien todavía no tiene datos se identifica por su acceso. */
export const candidateId = (candidate: Candidate) =>
  candidate.personId ?? `team:${candidate.reviewerId}`;

export function candidateItem(candidate: Candidate): SelectItem {
  return {
    id: candidateId(candidate),
    title: candidate.name,
    description:
      candidate.detail ?? (candidate.personId ? undefined : 'Faltan sus datos'),
    tag: candidate.reviewerId ? 'Equipo' : undefined,
  };
}
