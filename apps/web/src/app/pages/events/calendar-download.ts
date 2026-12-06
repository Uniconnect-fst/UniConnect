import { buildEventIcs, icsFileName, type IcsEvent } from '@uniconnect/shared';

/** US26 : télécharge l'événement en fichier .ics (Google Agenda, Outlook, Apple Calendar). */
export function downloadEventIcs(event: IcsEvent, doc: Document = document): void {
  const blob = new Blob([buildEventIcs(event)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = icsFileName(event.title);
  doc.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
