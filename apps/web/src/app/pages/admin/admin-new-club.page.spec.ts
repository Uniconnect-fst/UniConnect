import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AdminNewClubPage } from './admin-new-club.page';

describe('AdminNewClubPage (US17)', () => {
  const sami = { id: '3f2a9c1e-8b4d-4c6a-9d1e-2b7f5a8c9d10', email: 'sami@fst.utm.tn', firstName: 'Sami', lastName: 'Trabelsi' };

  async function setup() {
    TestBed.configureTestingModule({
      imports: [AdminNewClubPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(AdminNewClubPage);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((r) => r.url === `${environment.apiUrl}/admin/students`).flush({ students: [sami] });
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const text = () => el.textContent ?? '';
    const submit = () => el.querySelector<HTMLButtonElement>('button[type=submit]')!;
    return { fixture, http, el, text, submit };
  }

  async function type(el: HTMLElement, selector: string, value: string, fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('liste les étudiants et bloque l’envoi tant que le formulaire est incomplet', async () => {
    const { text, submit } = await setup();
    expect(text()).toContain('Sami Trabelsi');
    expect(submit().disabled).toBe(true);
    expect(text()).toContain('Saisissez le nom du club.');
  });

  it('affiche l’adresse générée à partir du nom', async () => {
    const { fixture, el, text } = await setup();
    await type(el, '#club-name', 'Club Robotique', fixture);
    expect(text()).toContain('/clubs/club-robotique');
    expect(text()).toContain('Désignez un responsable.');
  });

  it('crée le club avec le responsable choisi et confirme', async () => {
    const { fixture, http, el, text, submit } = await setup();
    await type(el, '#club-name', 'Club Robotique', fixture);
    el.querySelector<HTMLButtonElement>('.results button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(submit().disabled).toBe(false);

    submit().click();
    const req = http.expectOne(`${environment.apiUrl}/admin/clubs`);
    expect(req.request.body).toEqual({ name: 'Club Robotique', description: '', category: 'sport', responsableId: sami.id });
    req.flush({ club: { id: 'c1', slug: 'club-robotique', name: 'Club Robotique', description: '', category: 'sport', isOfficial: false, isActive: true } });
    await fixture.whenStable();
    http.expectOne((r) => r.url === `${environment.apiUrl}/admin/students`).flush({ students: [sami] });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text()).toContain('Le club « Club Robotique » a été créé.');
    expect(text()).toContain('Sami Trabelsi peut maintenant gérer ce club.');
  });

  it('affiche le message de l’API en cas de refus', async () => {
    const { fixture, http, el, text, submit } = await setup();
    await type(el, '#club-name', 'Club Robotique', fixture);
    el.querySelector<HTMLButtonElement>('.results button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    submit().click();
    http
      .expectOne(`${environment.apiUrl}/admin/clubs`)
      .flush({ error: { code: 'FORBIDDEN', message: 'Action non autorisée' } }, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('Action non autorisée');
  });
});