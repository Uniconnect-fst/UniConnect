import nodemailer from 'nodemailer';
import type { Env } from '../config/env.js';
import type { MailMessage, Mailer } from '../types/domain.js';

/**
 * Domaines réservés aux exemples (RFC 2606) : les comptes de démonstration
 * (`…+clerk_test@example.com`, `…@etudiant-demo.example`) ne reçoivent jamais d'e-mail.
 */
const isDeliverable = (to: string) => !/@(example\.(com|org|net)|[^@]+\.example)$/i.test(to);

/**
 * US25 : envoi des e-mails en arrière-plan. `send` rend la main tout de suite pour ne jamais
 * ralentir la requête qui déclenche la notification ; un échec est seulement journalisé.
 */
abstract class BackgroundMailer implements Mailer {
  async send(message: MailMessage): Promise<void> {
    if (!isDeliverable(message.to)) return;
    void this.deliver(message).catch((error: unknown) => {
      console.error(`E-mail non envoyé à ${message.to} : ${error instanceof Error ? error.message : error}`);
    });
  }

  protected abstract deliver(message: MailMessage): Promise<void>;
}

/** Envoi par un serveur SMTP (Gmail avec mot de passe d'application, Brevo, Mailtrap…). */
class SmtpMailer extends BackgroundMailer {
  private readonly transport;

  constructor(
    smtp: { host: string; port: number; user?: string; pass?: string },
    private readonly from: string,
  ) {
    super();
    this.transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
    });
  }

  protected async deliver({ to, subject, text, html }: MailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.from, to, subject, text, html });
  }
}

/** Sans SMTP configuré (développement) : l'e-mail est écrit dans la console de l'API. */
class ConsoleMailer extends BackgroundMailer {
  protected async deliver({ to, subject, text }: MailMessage): Promise<void> {
    console.log(`[e-mail] à ${to} — ${subject}\n${text}\n`);
  }
}

export function createMailer(env: Env): Mailer {
  if (!env.SMTP_HOST) return new ConsoleMailer();
  return new SmtpMailer(
    {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
    env.MAIL_FROM ?? `UniConnect <${env.SMTP_USER ?? 'no-reply@uniconnect.local'}>`,
  );
}
