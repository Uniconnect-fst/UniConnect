import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ClubMemberDto, CurrentUser } from '@uniconnect/shared';
import { vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { ClubMembersComponent } from './club-members.component';

describe('ClubMembersComponent (US09)', () => {
  const clubId = '6f1c2a3b-4d5e-4f60-8a71-92b3c4d5e6f7';
  const membersUrl = `${environment.apiUrl}/manage/clubs/${clubId}/members`;
  const student = (id: string, firstName: string, lastName: string) => ({
    id,
    email: `${firstName.toLowerCase()}@fst.utm.tn`,
    firstName,
    lastName,
    filiere: 'Informatique',
    niveau: 'L2',
  });
  const rania: ClubMemberDto = {
    id: 'm-rania',
    clubId,
    role: 'responsable',
    joinedAt: '2026-10-01T09:00:00Z',
    student: student('u-rania', 'Rania', 'Zouari'),
  };
  const sami: ClubMemberDto = {
    id: 'm-sami',
    clubId,
    role: 'membre',
    joinedAt: '2026-11-10T09:00:00Z',
    student: student('u-sami', 'Sami', 'Ben Ali'),
  };
  const me = { id: 'u-rania' } as CurrentUser;

  afterEach(() => vi.restoreAllMocks());

  async function setup(members: ClubMemberDto[] = [rania, sami]) {
    TestBed.configureTestingModule({
      imports: [ClubMembersComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { user: signal(me) } },
      ],
    });
    const fixture = TestBed.createComponent(ClubMembersComponent);
    fixture.componentRef.setInput('clubId', clubId);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    http.expectOne(membersUrl).flush({ members });
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const text = () => el.textContent ?? '';
    const buttons = (label: string) =>
      [...el.querySelectorAll<HTMLButtonElement>('button')].filter((b) => b.textContent?.trim() === label);
    return { fixture, http, el, text, buttons, settle };
  }

  it('liste les membres avec leur rôle ; pas d’action sur soi-même', async () => {
    const { text, buttons } = await setup();
    expect(text()).toContain('Rania Zouari');
    expect(text()).toContain('(vous)');
    expect(text()).toContain('Sami Ben Ali');
    expect(text()).toContain('Informatique · L2');
    expect(text()).toContain('Responsable');
    expect(text()).toContain('2 membres');
    // Seul Sami (simple membre, pas l'utilisateur courant) a des actions.
    expect(buttons('Promouvoir responsable')).toHaveLength(1);
    expect(buttons('Retirer')).toHaveLength(1);
  });

  it('promeut un membre après confirmation, puis recharge la liste', async () => {
    const { http, text, buttons, settle } = await setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    buttons('Promouvoir responsable')[0]!.click();
    expect(confirm).toHaveBeenCalled();
    const req = http.expectOne(`${membersUrl}/${sami.id}/promote`);
    expect(req.request.method).toBe('POST');
    req.flush({ member: { ...sami, role: 'responsable' } });
    await settle();
    http.expectOne(membersUrl).flush({ members: [rania, { ...sami, role: 'responsable' }] });
    await settle();
    expect(text()).toContain('Sami Ben Ali est maintenant responsable du club.');
  });

  it('retire un membre après confirmation', async () => {
    const { http, text, buttons, settle } = await setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    buttons('Retirer')[0]!.click();
    const req = http.expectOne(`${membersUrl}/${sami.id}`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    http.expectOne(membersUrl).flush({ members: [rania] });
    await settle();
    expect(text()).toContain('Sami Ben Ali a été retiré du club.');
    expect(text()).toContain('1 membre');
  });

  it('ne retire personne si la confirmation est annulée', async () => {
    const { http, buttons } = await setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    buttons('Retirer')[0]!.click();
    http.expectNone(`${membersUrl}/${sami.id}`);
  });

  it('affiche le message de l’API en cas de refus', async () => {
    const { http, text, buttons, settle } = await setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    buttons('Retirer')[0]!.click();
    http
      .expectOne(`${membersUrl}/${sami.id}`)
      .flush(
        { error: { code: 'LAST_RESPONSABLE', message: 'Le club doit garder au moins un responsable' } },
        { status: 409, statusText: 'Conflict' },
      );
    await settle();
    http.expectOne(membersUrl).flush({ members: [rania, sami] });
    await settle();
    expect(text()).toContain('Le club doit garder au moins un responsable');
  });

  it('se recharge quand une demande est acceptée (refresh)', async () => {
    const { fixture, http, settle } = await setup();
    fixture.componentRef.setInput('refresh', 1);
    await settle();
    http.expectOne(membersUrl).flush({ members: [rania, sami] });
  });
});
