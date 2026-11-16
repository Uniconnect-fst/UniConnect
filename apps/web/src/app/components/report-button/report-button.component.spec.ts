import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { ReportButtonComponent } from './report-button.component';

describe('ReportButtonComponent (US21)', () => {
  const postId = 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e';
  const reportsUrl = `${environment.apiUrl}/reports`;

  async function setup() {
    TestBed.configureTestingModule({
      imports: [ReportButtonComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ReportButtonComponent);
    fixture.componentRef.setInput('targetType', 'post');
    fixture.componentRef.setInput('targetId', postId);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const text = () => el.textContent ?? '';
    const button = (label: string) =>
      [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === label)!;
    const pick = async (reason: string) => {
      el.querySelector<HTMLInputElement>(`input[type="radio"][value="${reason}"]`)!.click();
      await settle();
    };
    const type = async (value: string) => {
      const area = el.querySelector('textarea')!;
      area.value = value;
      area.dispatchEvent(new Event('input'));
      await settle();
    };
    const submit = async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle();
    };
    const openForm = async () => {
      button('Signaler').click();
      await settle();
    };
    return { http, el, text, button, pick, type, submit, openForm, settle };
  }

  it('ouvre un formulaire avec les cinq motifs', async () => {
    const { el, text, openForm } = await setup();
    expect(el.querySelector('form')).toBeNull();
    await openForm();
    expect(text()).toContain('Signaler cette annonce');
    for (const label of ['Spam', 'Contenu inapproprié', 'Harcèlement', 'Fausse information', 'Autre']) {
      expect(text()).toContain(label);
    }
  });

  it('envoie le motif et le commentaire, puis remercie', async () => {
    const { http, text, pick, type, submit, openForm, settle } = await setup();
    await openForm();
    await pick('spam');
    await type('  Publicité  ');
    await submit();
    const req = http.expectOne(reportsUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ targetType: 'post', targetId: postId, reason: 'spam', comment: 'Publicité' });
    req.flush({ report: {} }, { status: 201, statusText: 'Created' });
    await settle();
    expect(text()).toContain('Merci, votre signalement a été transmis');
    expect(text()).not.toContain('Signaler');
  });

  it('exige un motif, et un commentaire pour « autre »', async () => {
    const { http, text, pick, submit, openForm } = await setup();
    await openForm();
    await submit();
    expect(text()).toContain('Choisissez un motif');
    await pick('autre');
    await submit();
    expect(text()).toContain('Précisez le motif dans le commentaire');
    http.expectNone(reportsUrl);
  });

  it('contenu déjà signalé par l’utilisateur : affiche le message de l’API', async () => {
    const { http, text, pick, submit, openForm, settle } = await setup();
    await openForm();
    await pick('harcelement');
    await submit();
    http
      .expectOne(reportsUrl)
      .flush(
        { error: { code: 'ALREADY_REPORTED', message: 'Vous avez déjà signalé ce contenu' } },
        { status: 409, statusText: 'Conflict' },
      );
    await settle();
    expect(text()).toContain('Vous avez déjà signalé ce contenu');
  });

  it('« Annuler » referme le formulaire sans rien envoyer', async () => {
    const { http, el, button, openForm, settle } = await setup();
    await openForm();
    button('Annuler').click();
    await settle();
    expect(el.querySelector('form')).toBeNull();
    http.expectNone(reportsUrl);
  });
});
