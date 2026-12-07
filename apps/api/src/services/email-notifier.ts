import { CAMPUS_TIMEZONE, type EventDto, type MembershipRequestDto } from '@uniconnect/shared';
import type { Deps, MailMessage } from '../types/domain.js';

/** « mardi 9 décembre à 14:00 », à l'heure du campus. */
const formatCampusDateTime = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', {
    timeZone: CAMPUS_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Message texte + HTML minimal, avec un bouton vers la page concernée. */
function message(to: string, subject: string, lines: string[], link: { label: string; url: string }): MailMessage {
  const text = [...lines, '', `${link.label} : ${link.url}`, '', '— UniConnect, la vie des clubs de la FST'].join('\n');
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1c1c1c;max-width:520px">
${lines.map((l) => `<p style="margin:0 0 12px">${escapeHtml(l)}</p>`).join('\n')}
<p style="margin:20px 0"><a href="${escapeHtml(link.url)}" style="background:#c8102e;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${escapeHtml(link.label)}</a></p>
<p style="margin:0;color:#777;font-size:13px">UniConnect, la vie des clubs de la FST</p>
</div>`;
  return { to, subject, text, html };
}

/**
 * US25 : notifications par e-mail, en plus de celles de l'application :
 * - à l'étudiant, quand sa demande d'adhésion est acceptée ou refusée ;
 * - aux membres d'un club, quand il publie un événement (un responsable connaît déjà les siens).
 * Une erreur ici n'empêche jamais l'action d'aboutir.
 */
export class EmailNotifier {
  constructor(private readonly deps: Pick<Deps, 'mailer' | 'clubs' | 'members' | 'appUrl'>) {}

  async membershipDecided(request: MembershipRequestDto): Promise<void> {
    try {
      const [club] = await this.deps.clubs.findByIds([request.clubId]);
      if (!club?.isActive || request.status === 'en_attente') return;
      const accepted = request.status === 'accepte';
      await this.deps.mailer.send(
        message(
          request.student.email,
          accepted ? `Bienvenue au club « ${club.name} »` : `Votre demande au club « ${club.name} »`,
          [
            `Bonjour ${request.student.firstName},`,
            accepted
              ? `Votre demande d'adhésion au club « ${club.name} » a été acceptée : vous en êtes maintenant membre.`
              : `Votre demande d'adhésion au club « ${club.name} » n'a pas été retenue. Vous pouvez envoyer une nouvelle demande depuis la page du club.`,
          ],
          {
            label: 'Voir le club',
            url: `${this.deps.appUrl}/clubs/${club.slug}`,
          },
        ),
      );
    } catch (error) {
      console.error('Notification e-mail (adhésion) non envoyée :', error);
    }
  }

  async eventPublished(event: EventDto): Promise<void> {
    try {
      const [club] = await this.deps.clubs.findByIds([event.clubId]);
      if (!club?.isActive || event.status !== 'planifie') return;
      const members = (await this.deps.members.listByClub(event.clubId)).filter((m) => m.role === 'membre');
      const when = formatCampusDateTime(event.startsAt);
      for (const m of members) {
        await this.deps.mailer.send(
          message(
            m.student.email,
            `Nouvel événement de « ${club.name} » : ${event.title}`,
            [
              `Bonjour ${m.student.firstName},`,
              `Le club « ${club.name} » vient de publier un événement : ${event.title}.`,
              `${when} · ${event.location}`,
              `Inscriptions jusqu'au ${formatCampusDateTime(event.registrationDeadline)}.`,
            ],
            {
              label: "Voir l'événement",
              url: `${this.deps.appUrl}/evenements/${event.id}`,
            },
          ),
        );
      }
    } catch (error) {
      console.error('Notification e-mail (événement) non envoyée :', error);
    }
  }
}
