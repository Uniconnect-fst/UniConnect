import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { ReportQueueItemDto } from '@uniconnect/shared';
import { environment } from '../../../environments/environment';
import { AdminReportsPage } from './admin-reports.page';

describe('AdminReportsPage (US22)', () => {
  const url = `${environment.apiUrl}/admin/reports`;
  const postReport: ReportQueueItemDto = {
    id: '11111111-1111-4111-8111-111111111111',
    targetType: 'post',
    targetId: 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
    reason: 'spam',
    comment: 'Publicité sans rapport',
    status: 'ouvert',
    createdAt: '2026-11-10T09:00:00Z',
    reporter: { id: 'u2', firstName: 'Sami', lastName: 'Trabelsi', email: 'sami@fst.utm.tn' },
    target: {
      type: 'post',
      id: 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
      title: 'Grande promo',
      clubId: 'c1',
      clubName: 'Club Robotique',
      author: { id: 'u1', firstName: 'Rania', lastName: 'Ben Ali' },
      isHidden: false,
    },
  };
  const clubReport: ReportQueueItemDto = {
    ...postReport,
    id: '22222222-2222-4222-8222-222222222222',
    targetType: 'club',
    targetId: 'c1',
    reason: 'harcelement',
    comment: null,
    createdAt: '2026-11-11T09:00:00Z',
    target: { type: 'club', id: 'c1', title: 'Club Robotique', clubId: 'c1', clubName: 'Club Robotique', author: null, isHidden: false },
  };

  afterEach(() => vi.restoreAllMocks());

  async function setup(reports: ReportQueueItemDto[] = [postReport, clubReport]) {
    TestBed.configureTestingModule({
      imports: [AdminReportsPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(AdminReportsPage);
    const http = TestBed.inject(HttpTestingController);
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    http.expectOne(url).flush({ reports });
    await settle();
    const text = () => el.textContent ?? '';
    const items = () => [...el.querySelectorAll<HTMLElement>('li.report')];
    const button = (item: HTMLElement, label: string) =>
      [...item.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === label);
    return { http, el, text, items, button, settle };
  }

  it('affiche la file dans l’ordre reçu, avec le contenu, le motif et l’auteur du signalement', async () => {
    const { items, text } = await setup();
    expect(items()).toHaveLength(2);
    expect(items()[0]!.textContent).toContain('Grande promo');
    expect(items()[1]!.textContent).toContain('Club Robotique');
    for (const t of ['Annonce', 'Spam', 'Publicité sans rapport', 'Sami Trabelsi', 'Publié par Rania Ben Ali', 'Harcèlement']) {
      expect(text()).toContain(t);
    }
  });

  it('« Suspendre l’auteur » n’est proposé que si le contenu a un auteur', async () => {
    const { items, button } = await setup();
    expect(button(items()[0]!, 'Suspendre l’auteur')).toBeDefined();
    expect(button(items()[1]!, 'Suspendre l’auteur')).toBeUndefined();
  });

  it('masquer : envoie la décision puis retire de la file les signalements clos', async () => {
    const { http, items, button, text, settle } = await setup();
    button(items()[0]!, 'Masquer le contenu')!.click();
    const req = http.expectOne(`${url}/${postReport.id}/decision`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ decision: 'masquer' });
    req.flush({ decision: 'masquer', status: 'traite', closedReportIds: [postReport.id] });
    await settle();
    expect(items()).toHaveLength(1);
    expect(text()).toContain('Le contenu a été masqué.');
  });

  it('suspendre : demande confirmation et n’envoie rien si elle est annulée', async () => {
    const { http, items, button, settle } = await setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    button(items()[0]!, 'Suspendre l’auteur')!.click();
    await settle();
    expect(confirm).toHaveBeenCalled();
    http.expectNone(`${url}/${postReport.id}/decision`);

    confirm.mockReturnValue(true);
    button(items()[0]!, 'Suspendre l’auteur')!.click();
    http
      .expectOne(`${url}/${postReport.id}/decision`)
      .flush({ decision: 'suspendre', status: 'traite', closedReportIds: [postReport.id] });
    await settle();
    expect(items()).toHaveLength(1);
  });

  it('déjà traité ailleurs (409) : affiche le message et recharge la file', async () => {
    const { http, items, button, text, settle } = await setup();
    button(items()[1]!, 'Ignorer')!.click();
    http
      .expectOne(`${url}/${clubReport.id}/decision`)
      .flush(
        { error: { code: 'ALREADY_HANDLED', message: 'Ce signalement a déjà été traité' } },
        { status: 409, statusText: 'Conflict' },
      );
    await settle();
    http.expectOne(url).flush({ reports: [postReport] });
    await settle();
    await settle();
    expect(items()).toHaveLength(1);
    expect(text()).toContain('Ce signalement a déjà été traité');
  });

  it('file vide', async () => {
    const { text } = await setup([]);
    expect(text()).toContain('Aucun signalement en attente');
  });
});
