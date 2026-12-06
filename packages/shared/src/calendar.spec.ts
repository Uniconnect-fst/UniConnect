import { describe, expect, it } from 'vitest';
import { buildEventIcs, escapeIcsText, foldIcsLine, icsFileName, toIcsDate, type IcsEvent } from './calendar.js';

const event: IcsEvent = {
  id: 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
  title: 'Atelier Arduino',
  description: 'Initiation pour débutants.',
  location: 'Salle B12',
  startsAt: '2026-12-01T17:00:00+00:00',
  endsAt: '2026-12-01T19:00:00+00:00',
  status: 'planifie',
  updatedAt: '2026-11-10T09:00:00.123Z',
  club: { name: 'Club Robotique' },
};

describe('US26 - fichier .ics', () => {
  it('toIcsDate : instant UTC au format iCalendar', () => {
    expect(toIcsDate('2026-12-01T17:00:00+00:00')).toBe('20261201T170000Z');
    expect(toIcsDate('2026-12-01T18:00:00+01:00')).toBe('20261201T170000Z');
    expect(toIcsDate('2026-11-10T09:00:00.123Z')).toBe('20261110T090000Z');
  });

  it('escapeIcsText : virgules, points-virgules, antislash et retours à la ligne', () => {
    expect(escapeIcsText('a, b; c\\d\ne')).toBe('a\\, b\\; c\\\\d\\ne');
  });

  it('produit un calendrier valide : lignes CRLF, un seul VEVENT, dates en UTC', () => {
    const ics = buildEventIcs(event);
    const lines = ics.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines.at(-2)).toBe('END:VCALENDAR');
    expect(lines.at(-1)).toBe('');
    expect(ics).not.toMatch(/[^\r]\n/);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(lines).toContain('VERSION:2.0');
    expect(lines).toContain(`UID:${event.id}@uniconnect`);
    expect(lines).toContain('DTSTART:20261201T170000Z');
    expect(lines).toContain('DTEND:20261201T190000Z');
    expect(lines).toContain('DTSTAMP:20261110T090000Z');
    expect(lines).toContain('SUMMARY:Atelier Arduino');
    expect(lines).toContain('LOCATION:Salle B12');
    expect(lines).toContain('STATUS:CONFIRMED');
  });

  it('la description reprend le texte de l’événement et le club organisateur', () => {
    // La ligne dépasse 75 octets : on la compare dépliée (CRLF + espace retirés).
    const ics = buildEventIcs(event).replace(/\r\n /g, '');
    expect(ics).toContain('DESCRIPTION:Initiation pour débutants.\\n\\nOrganisé par Club Robotique (UniConnect).');
  });

  it('un événement annulé est exporté avec le statut CANCELLED', () => {
    expect(buildEventIcs({ ...event, status: 'annule' })).toContain('STATUS:CANCELLED');
  });

  it('échappe les caractères spéciaux du titre et du lieu', () => {
    const ics = buildEventIcs({ ...event, title: 'Tournoi, finale; ouverte', location: 'Amphi A, bloc 2' });
    expect(ics).toContain('SUMMARY:Tournoi\\, finale\\; ouverte');
    expect(ics).toContain('LOCATION:Amphi A\\, bloc 2');
  });

  it('plie les lignes de plus de 75 octets sans couper un caractère accentué', () => {
    const long = 'é'.repeat(100);
    const ics = buildEventIcs({ ...event, description: long });
    const encoder = new TextEncoder();
    for (const line of ics.split('\r\n')) expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    // Une fois dépliée (CRLF + espace retirés), la description est intacte.
    expect(ics.replace(/\r\n /g, '')).toContain(`DESCRIPTION:${long}`);
  });

  it('foldIcsLine : une ligne courte reste telle quelle', () => {
    expect(foldIcsLine('SUMMARY:Court')).toBe('SUMMARY:Court');
  });

  it('icsFileName : sans accents ni caractères spéciaux, nom par défaut si le titre est vide', () => {
    expect(icsFileName('Atelier Arduino')).toBe('atelier-arduino.ics');
    expect(icsFileName('Soirée Théâtre : « Été 2026 » !')).toBe('soiree-theatre-ete-2026.ics');
    expect(icsFileName('???')).toBe('evenement.ics');
  });
});
