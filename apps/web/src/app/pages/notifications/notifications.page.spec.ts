import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import type { CurrentUser, NotificationDto } from '@uniconnect/shared';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { NotificationsPage } from './notifications.page';

const student: CurrentUser = { id: 'u9', email: 'nour@fst.utm.tn', firstName: 'Nour', lastName: 'Ben Ali', role: 'etudiant', status: 'actif', managedClubIds: [] };
const note = (over: Partial<NotificationDto>): NotificationDto => ({
  id: 'n1',
  kind: 'membership_accepted',
  title: 'Demande acceptée : « Club Robotique »',
  body: 'Vous êtes maintenant membre du club.',
  createdAt: new Date(Date.now() - 3_600_000).toISOString(),
  link: '/clubs/club-robotique',
  ...over,
});
const url = `${environment.apiUrl}/me/notifications`;
const key = `uniconnect:notifications-vues:${student.id}`;

function configure() {
  localStorage.clear();
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  TestBed.inject(AuthService).user.set(student);
  return TestBed.inject(HttpTestingController);
}

describe('NotificationService (US25)', () => {
  it('compte les notifications plus récentes que la dernière consultation', async () => {
    const http = configure();
    const service = TestBed.inject(NotificationService);
    TestBed.flushEffects?.();
    http.expectOne(url).flush({ notifications: [note({}), note({ id: 'n2', createdAt: new Date(Date.now() - 7 * 86_400_000).toISOString() })] });
    await Promise.resolve();
    expect(service.items()).toHaveLength(2);
    expect(service.unread()).toBe(2);

    service.markAllRead();
    expect(service.unread()).toBe(0);
    expect(Number(localStorage.getItem(key))).toBeGreaterThan(0);
  });

  it('retrouve la dernière consultation enregistrée dans ce navigateur', async () => {
    localStorage.clear();
    localStorage.setItem(key, String(Date.now() - 1_800_000));
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    TestBed.inject(AuthService).user.set(student);
    const http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(NotificationService);
    TestBed.flushEffects?.();
    http.expectOne(url).flush({ notifications: [note({ createdAt: new Date(Date.now() - 7_200_000).toISOString() }), note({ id: 'n2', createdAt: new Date(Date.now() - 600_000).toISOString() })] });
    await Promise.resolve();
    expect(service.unread()).toBe(1);
  });
});

describe('NotificationsPage (US25)', () => {
  async function open(notifications: NotificationDto[]) {
    const http = configure();
    TestBed.inject(NotificationService);
    const fixture = TestBed.createComponent(NotificationsPage);
    fixture.detectChanges();
    for (const req of http.match(url)) req.flush({ notifications });
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { el, text: () => el.textContent ?? '', service: TestBed.inject(NotificationService) };
  }

  it('liste les notifications avec un lien, surligne les nouvelles, puis les marque comme lues', async () => {
    const { el, text, service } = await open([note({}), note({ id: 'n2', kind: 'event_published', title: 'Nouvel événement : Atelier Flutter', link: '/evenements/e1' })]);
    expect(text()).toContain('Demande acceptée : « Club Robotique »');
    expect(text()).toContain('Nouvel événement : Atelier Flutter');
    expect([...el.querySelectorAll<HTMLAnchorElement>('a.notif')].map((a) => a.getAttribute('href'))).toEqual(['/clubs/club-robotique', '/evenements/e1']);
    expect(el.querySelectorAll('.notif.is-new')).toHaveLength(2);
    expect(service.unread()).toBe(0);
  });

  it('état vide explicite', async () => {
    const { text } = await open([]);
    expect(text()).toContain('Aucune notification pour le moment');
  });
});
