import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import type { AdminUserDto, CurrentUser } from '@uniconnect/shared';
import { AuthService } from '../../core/services/auth.service';
import { AdminUsersPage } from './admin-users.page';

const account = (over: Partial<AdminUserDto>): AdminUserDto => ({
  id: 'u2',
  email: 'sami@fst.utm.tn',
  firstName: 'Sami',
  lastName: 'Trabelsi',
  role: 'etudiant',
  status: 'actif',
  createdAt: '2026-11-01T10:00:00Z',
  ...over,
});
const me: CurrentUser = { id: 'u1', email: 'karim@fst.utm.tn', firstName: 'Karim', lastName: 'Ben Youssef', role: 'administrateur', status: 'actif', managedClubIds: [] };

describe('AdminUsersPage (US19)', () => {
  const url = `${environment.apiUrl}/admin/users`;

  async function setup(users: AdminUserDto[]) {
    TestBed.configureTestingModule({
      imports: [AdminUsersPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(AuthService).user.set(me);
    const fixture = TestBed.createComponent(AdminUsersPage);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((r) => r.url === url).flush({ users });
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const button = (label: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === label)!;
    return { http, el, text: () => el.textContent ?? '', button, settle };
  }

  const self = account({ id: 'u1', email: me.email, firstName: 'Karim', lastName: 'Ben Youssef', role: 'administrateur' });

  it('liste les comptes ; le sien n’est modifiable ni en rôle ni en statut', async () => {
    const { el, text } = await setup([self, account({})]);
    expect(el.querySelectorAll('.admin-row')).toHaveLength(2);
    expect(text()).toContain('(vous)');
    expect(text()).toContain('Compte courant');
    const selects = el.querySelectorAll<HTMLSelectElement>('.role-select');
    expect(selects[0]!.disabled).toBe(true);
    expect(selects[1]!.disabled).toBe(false);
  });

  it('suspendre demande une confirmation, puis envoie le statut', async () => {
    const { http, text, button, settle } = await setup([self, account({})]);
    button('Suspendre').click();
    await settle();
    expect(text()).toContain('Suspendre ce compte ?');
    button('Oui, suspendre').click();
    const req = http.expectOne(`${url}/u2`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ status: 'suspendu' });
    req.flush({ user: account({ status: 'suspendu' }) });
    await settle();
    expect(text()).toContain('Sami Trabelsi est suspendu');
    expect(button('Réactiver')).toBeDefined();
  });

  it('réactiver un compte suspendu', async () => {
    const { http, text, button, settle } = await setup([account({ status: 'suspendu' })]);
    button('Réactiver').click();
    const req = http.expectOne(`${url}/u2`);
    expect(req.request.body).toEqual({ status: 'actif' });
    req.flush({ user: account({}) });
    await settle();
    expect(text()).toContain('peut de nouveau se connecter');
  });

  it('change le rôle depuis la liste déroulante', async () => {
    const { http, el, text, settle } = await setup([self, account({})]);
    const select = el.querySelectorAll<HTMLSelectElement>('.role-select')[1]!;
    select.value = 'enseignant';
    select.dispatchEvent(new Event('change'));
    const req = http.expectOne(`${url}/u2`);
    expect(req.request.body).toEqual({ role: 'enseignant' });
    req.flush({ user: account({ role: 'enseignant' }) });
    await settle();
    expect(text()).toContain('est maintenant « Enseignant »');
  });

  it('la recherche interroge l’API après une courte pause', async () => {
    const { http, el, settle } = await setup([self, account({})]);
    const input = el.querySelector<HTMLInputElement>('#user-search')!;
    input.value = 'sami';
    input.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 350));
    const req = http.expectOne((r) => r.url === url && r.params.get('q') === 'sami');
    req.flush({ users: [account({})] });
    await settle();
    expect(el.querySelectorAll('.admin-row')).toHaveLength(1);
  });

  it('affiche le message de l’API et recharge la liste en cas de refus', async () => {
    const { http, text, button, settle } = await setup([account({})]);
    button('Suspendre').click();
    await settle();
    button('Oui, suspendre').click();
    http.expectOne(`${url}/u2`).flush({ error: { code: 'NOT_FOUND', message: 'Compte introuvable' } }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(text()).toContain('Compte introuvable');
    http.expectOne((r) => r.url === url).flush({ users: [] });
  });
});
