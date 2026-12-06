import type { AgendaEventDto } from './types.js';

/** US26 : champs d'un événement nécessaires à l'export vers un agenda personnel. */
export type IcsEvent = Pick<
  AgendaEventDto,
  'id' | 'title' | 'description' | 'location' | 'startsAt' | 'endsAt' | 'status' | 'updatedAt'
> & { club: { name: string } };

const CRLF = '\r\n';
/** RFC 5545 : une ligne ne dépasse pas 75 octets, le reste continue sur la ligne suivante. */
const MAX_LINE_OCTETS = 75;

/** Taille d'un caractère en UTF-8 (1 à 4 octets). */
const octetsOf = (char: string): number => {
  const code = char.codePointAt(0)!;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
};
const octetsIn = (text: string): number => [...text].reduce((sum, char) => sum + octetsOf(char), 0);

/** Date UTC au format iCalendar : 20261201T170000Z. */
export function toIcsDate(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Échappe les caractères réservés d'une valeur texte (RFC 5545, §3.3.11). */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** Replie une ligne trop longue sans couper un caractère multi-octets (accents, emojis). */
export function foldIcsLine(line: string): string {
  if (octetsIn(line) <= MAX_LINE_OCTETS) return line;
  const parts: string[] = [];
  let current = '';
  let octets = 0;
  // Les lignes de continuation commencent par une espace, qui compte dans la limite.
  let limit = MAX_LINE_OCTETS;
  for (const char of line) {
    const size = octetsOf(char);
    if (octets + size > limit) {
      parts.push(current);
      current = '';
      octets = 0;
      limit = MAX_LINE_OCTETS - 1;
    }
    current += char;
    octets += size;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

/**
 * US26 : fichier .ics (un seul événement), lu par Google Agenda, Outlook et Apple Calendar.
 * Les heures sont en UTC : l'agenda de l'étudiant les affiche à son propre fuseau.
 */
export function buildEventIcs(event: IcsEvent): string {
  const description = [event.description.trim(), `Organisé par ${event.club.name} (UniConnect).`]
    .filter(Boolean)
    .join('\n\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UniConnect//Agenda des clubs//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.id}@uniconnect`,
    `DTSTAMP:${toIcsDate(event.updatedAt)}`,
    `DTSTART:${toIcsDate(event.startsAt)}`,
    `DTEND:${toIcsDate(event.endsAt)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `LOCATION:${escapeIcsText(event.location)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `STATUS:${event.status === 'annule' ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldIcsLine).join(CRLF) + CRLF;
}

/** Nom du fichier téléchargé : « atelier-arduino.ics » (sans accents ni caractères spéciaux). */
export function icsFileName(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'evenement'}.ics`;
}
