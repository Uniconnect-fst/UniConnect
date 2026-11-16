import type { HttpErrorResponse } from '@angular/common/http';
import { CAMPUS_TIMEZONE, type ApiErrorBody } from '@uniconnect/shared';

const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: CAMPUS_TIMEZONE });
const dateOnly = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: CAMPUS_TIMEZONE });

/** « 16 novembre 2026 à 14:30 », à l'heure du campus quel que soit le fuseau du navigateur. */
export const formatDateTime = (iso: string): string => dateTime.format(new Date(iso));

/** « 16 novembre 2026 ». */
export const formatDate = (iso: string): string => dateOnly.format(new Date(iso));

/** « Informatique · L2 » (filière et niveau, s'ils sont renseignés). */
export const studyDetails = (s: { filiere: string | null; niveau: string | null }): string =>
  [s.filiere, s.niveau].filter(Boolean).join(' · ');

/** Message d'erreur renvoyé par l'API, ou `fallback` (réseau coupé, réponse inattendue…). */
export const apiErrorMessage = (e: unknown, fallback: string): string =>
  ((e as HttpErrorResponse).error as ApiErrorBody | undefined)?.error?.message ?? fallback;

/** Statut HTTP d'une erreur de requête (0 si la requête n'a pas abouti). */
export const httpStatus = (e: unknown): number => (e as HttpErrorResponse).status ?? 0;
