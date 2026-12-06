import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { ClubDetailDto } from '@uniconnect/shared';
import { environment } from '../../../environments/environment';
import { ClubProfileComponent } from './club-profile.component';

describe('ClubProfileComponent (US15)', () => {
  const club: ClubDetailDto = {
    id: 'c1',
    slug: 'club-robotique',
    name: 'Club Robotique',
    description: 'Des robots.',
    category: 'tech',
    isOfficial: false,
    isActive: true,
    logoUrl: null,
    bannerUrl: 'https://images.test/banniere.png',
    memberCount: 3,
  };
  const base = `${environment.apiUrl}/manage/clubs/c1`;

  async function setup() {
    TestBed.configureTestingModule({ imports: [ClubProfileComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(ClubProfileComponent);
    fixture.componentRef.setInput('clubId', 'c1');
    const saved: ClubDetailDto[] = [];
    fixture.componentInstance.saved.subscribe((c) => saved.push(c));
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    http.expectOne(`${base}/profile`).flush({ club });
    await settle();
    const type = async (value: string) => {
      const field = el.querySelector<HTMLTextAreaElement>('textarea')!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
      await settle();
    };
    const pick = async (id: string, file: File) => {
      const field = el.querySelector<HTMLInputElement>(id)!;
      Object.defineProperty(field, 'files', { value: [file], configurable: true });
      field.dispatchEvent(new Event('change'));
      await settle();
    };
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(label));
    return { http, el, saved, settle, type, pick, button };
  }

  it('affiche le profil actuel', async () => {
    const { el, button } = await setup();
    expect(el.querySelector('textarea')!.value).toBe('Des robots.');
    expect(el.querySelector('select')!.value).toBe('tech');
    expect(el.querySelector<HTMLImageElement>('.image-preview')!.src).toBe(club.bannerUrl);
    expect(button('Retirer le logo')).toBeUndefined();
  });

  it('enregistre la description et prévient la page', async () => {
    const { http, el, saved, settle, type, button } = await setup();
    await type('Nouveau texte');
    button('Enregistrer')!.click();
    const req = http.expectOne(`${base}/profile`);
    expect(req.request.body).toEqual({ description: 'Nouveau texte', category: 'tech' });
    req.flush({ club: { ...club, description: 'Nouveau texte' } });
    await settle();
    expect(el.textContent).toContain('Le profil du club est enregistré.');
    expect(saved[0]!.description).toBe('Nouveau texte');
  });

  it('envoie le logo choisi sans perdre la description en cours de saisie', async () => {
    const { http, el, settle, type, pick } = await setup();
    await type('Brouillon');
    const file = new File(['x'], 'logo.png', { type: 'image/png' });
    await pick('#club-logo', file);
    const req = http.expectOne(`${base}/images/logo`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toBe(file);
    expect(req.request.headers.get('Content-Type')).toBe('image/png');
    req.flush({ club: { ...club, logoUrl: 'https://images.test/logo.png' } });
    await settle();
    expect(el.querySelectorAll('.image-preview')).toHaveLength(2);
    expect(el.querySelector('textarea')!.value).toBe('Brouillon');
  });

  it('refuse un mauvais format sans appeler l’API', async () => {
    const { http, el, pick } = await setup();
    await pick('#club-logo', new File(['x'], 'logo.svg', { type: 'image/svg+xml' }));
    http.expectNone(`${base}/images/logo`);
    expect(el.textContent).toContain('Choisissez une image JPEG, PNG ou WebP');
  });

  it('retire la bannière', async () => {
    const { http, el, settle, button } = await setup();
    button('Retirer la bannière')!.click();
    const req = http.expectOne(`${base}/images/banner`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ club: { ...club, bannerUrl: null } });
    await settle();
    expect(el.querySelector('.image-preview')).toBeNull();
  });

  it('affiche l’erreur de l’API', async () => {
    const { http, el, settle, button } = await setup();
    button('Enregistrer')!.click();
    http.expectOne(`${base}/profile`).flush({ error: { code: 'FORBIDDEN', message: 'Action non autorisée' } }, { status: 403, statusText: 'Forbidden' });
    await settle();
    expect(el.textContent).toContain('Action non autorisée');
  });
});
