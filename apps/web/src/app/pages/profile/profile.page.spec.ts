import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { CurrentUser, ProfileDto } from '@uniconnect/shared';
import { vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { ProfilePage } from './profile.page';

const student: CurrentUser = { id: 'u1', email: 'nour@fst.utm.tn', firstName: 'Nour', lastName: 'Ben Ali', role: 'etudiant', status: 'actif', managedClubIds: [] };
const saved: ProfileDto = { filiere: 'Informatique', niveau: 'L2', bio: null, avatarUrl: null };
const url = `${environment.apiUrl}/me/profile`;
const photoUrl = 'https://img.clerk.com/photo';

describe('ProfilePage (US24)', () => {
  async function setup(profile: ProfileDto = saved) {
    TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const auth = TestBed.inject(AuthService);
    auth.user.set(student);
    URL.createObjectURL = vi.fn(() => 'blob:photo');
    URL.revokeObjectURL = vi.fn();
    const fixture = TestBed.createComponent(ProfilePage);
    const http = TestBed.inject(HttpTestingController);
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    http.expectOne(url).flush({ profile });
    await settle();
    const type = async (selector: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await settle();
    };
    const pick = async (file: File) => {
      const input = el.querySelector<HTMLInputElement>('#profile-photo')!;
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change'));
      await settle();
    };
    const submit = el.querySelector<HTMLButtonElement>('button[type=submit]')!;
    return { auth, http, el, settle, type, pick, submit };
  }

  it('affiche le profil enregistré', async () => {
    const { el } = await setup();
    expect(el.querySelector<HTMLInputElement>('#profile-filiere')!.value).toBe('Informatique');
    expect(el.querySelector<HTMLSelectElement>('#profile-niveau')!.value).toBe('L2');
    expect(el.querySelector('.avatar')!.textContent).toContain('NB');
  });

  it('enregistre les modifications et confirme', async () => {
    const { http, el, settle, type, submit } = await setup();
    await type('#profile-bio', 'Passionnée de robots.');
    submit.click();
    const req = http.expectOne(url);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ filiere: 'Informatique', niveau: 'L2', bio: 'Passionnée de robots.', avatarUrl: null });
    req.flush({ profile: { ...saved, bio: 'Passionnée de robots.' } });
    await settle();
    expect(el.textContent).toContain('Votre profil est enregistré.');
  });

  it('un champ invalide affiche son erreur et bloque l’envoi', async () => {
    const { el, type, submit } = await setup();
    await type('#profile-filiere', 'x');
    expect(el.textContent).toContain('Filière trop courte');
    expect(submit.disabled).toBe(true);
  });

  it('envoie la photo choisie puis met à jour l’en-tête', async () => {
    const { auth, http, settle, pick, submit } = await setup();
    const setPhoto = vi.spyOn(auth, 'setPhoto').mockResolvedValue(photoUrl);
    const file = new File(['x'], 'moi.png', { type: 'image/png' });
    await pick(file);
    submit.click();
    await settle();
    expect(setPhoto).toHaveBeenCalledWith(file);
    const req = http.expectOne(url);
    expect(req.request.body.avatarUrl).toBe(photoUrl);
    req.flush({ profile: { ...saved, avatarUrl: photoUrl } });
    await settle();
    expect(auth.user()?.avatarUrl).toBe(photoUrl);
  });

  it('retire la photo', async () => {
    const { auth, http, el, settle, submit } = await setup({ ...saved, avatarUrl: photoUrl });
    const setPhoto = vi.spyOn(auth, 'setPhoto').mockResolvedValue(null);
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Retirer'))!.click();
    await settle();
    submit.click();
    await settle();
    expect(setPhoto).toHaveBeenCalledWith(null);
    expect(http.expectOne(url).request.body.avatarUrl).toBeNull();
  });

  it('refuse un fichier qui n’est pas une image', async () => {
    const { el, pick } = await setup();
    await pick(new File(['x'], 'cv.pdf', { type: 'application/pdf' }));
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Choisissez une image');
  });

  it('affiche l’erreur de l’API', async () => {
    const { http, el, settle, submit } = await setup();
    submit.click();
    http.expectOne(url).flush({ error: { code: 'FORBIDDEN', message: 'Action non autorisée' } }, { status: 403, statusText: 'Forbidden' });
    await settle();
    expect(el.textContent).toContain('Action non autorisée');
  });
});
