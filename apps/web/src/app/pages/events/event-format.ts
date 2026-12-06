import { CAMPUS_TIMEZONE, type EventDto } from '@uniconnect/shared';

const dateTime = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'full',
  timeStyle: 'short',
  timeZone: CAMPUS_TIMEZONE,
});

/** « mardi 1 décembre 2026 à 18:00 », à l'heure du campus. */
export function formatEventDate(iso: string): string {
  return dateTime.format(new Date(iso));
}

/** Places restantes (jamais négatif). */
export function remainingPlaces(event: Pick<EventDto, 'capacity' | 'registeredCount'>): number {
  return Math.max(0, event.capacity - event.registeredCount);
}

/** La date limite d'inscription est passée. */
export function registrationClosed(event: Pick<EventDto, 'registrationDeadline'>, now = Date.now()): boolean {
  return now > Date.parse(event.registrationDeadline);
}

/** Pastille des listes : « Inscriptions closes » après la date limite, sinon les places restantes. */
export function availabilityLabel(event: Pick<EventDto, 'capacity' | 'registeredCount' | 'registrationDeadline'>): string {
  return registrationClosed(event) ? 'Inscriptions closes' : placesLabel(event);
}

/** « 18 places restantes », « 1 place restante » ou « Complet ». */
export function placesLabel(event: Pick<EventDto, 'capacity' | 'registeredCount'>): string {
  const left = remainingPlaces(event);
  if (left === 0) return 'Complet';
  return left === 1 ? '1 place restante' : `${left} places restantes`;
}

const dayOnly = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', timeZone: CAMPUS_TIMEZONE });
const monthOnly = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: CAMPUS_TIMEZONE });
/** « 18 » : jour du mois, à l'heure du campus (pastille de date). */
export const eventDay = (iso: string): string => dayOnly.format(new Date(iso));

/** « nov. » : mois abrégé, à l'heure du campus (pastille de date). */
export const eventMonth = (iso: string): string => monthOnly.format(new Date(iso));