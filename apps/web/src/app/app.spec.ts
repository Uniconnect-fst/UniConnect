import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { App } from './app';

describe('App', () => {
  const user = (role: string, managedClubIds: string[] = []) => ({
    id: '1', email: 'a@b.tn', firstName: 'Ali', lastName: 'B', status: 'actif', role, managedClubIds,
  });

  function render(u: unknown) {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient()],
    });
    const auth = TestBed.inject(AuthService);
    auth.user.set(u as never);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('header')!.textContent ?? '';
  }

  it('visiteur : connexion et inscription, aucun lien réservé', () => {
    const header = render(null);
    expect(header).toContain('Se connecter');
    expect(header).toContain('Créer un compte');
    expect(header).not.toContain('Administration');
    expect(header).not.toContain('Mon espace');
  });
  it('étudiant : Mon espace', () => {
    const header = render(user('etudiant'));
    expect(header).toContain('Mon espace');
    expect(header).toContain('Étudiant');
    expect(header).not.toContain('Administration');
    expect(header).not.toContain('Gérer mon club');
  });
  it('responsable : Gérer mon club', () => {
    const header = render(user('etudiant', ['c1']));
    expect(header).toContain('Gérer mon club');
    expect(header).toContain('Responsable de club');
  });
  it('administrateur : Administration', () => {
    const header = render(user('administrateur'));
    expect(header).toContain('Administration');
    expect(header).not.toContain('Mon espace');
  });
  it('administrateur qui gère aussi un club : reste affiché Administrateur', () => {
    const header = render(user('administrateur', ['c1']));
    expect(header).toContain('Administrateur');
    expect(header).not.toContain('Clubs officiels');
    expect(header).not.toContain('Responsable de club');
  });
  it('enseignant (US20) : Clubs officiels, sans Administration', () => {
    const header = render(user('enseignant'));
    expect(header).toContain('Enseignant');
    expect(header).toContain('Clubs officiels');
    expect(header).not.toContain('Administration');
    expect(header).not.toContain('Mon espace');
  });
  it('connecté : la cloche mène aux notifications ; visiteur : pas de cloche', () => {
    TestBed.configureTestingModule({ imports: [App], providers: [provideRouter([]), provideHttpClient()] });
    const auth = TestBed.inject(AuthService);
    auth.user.set(user('etudiant') as never);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const bell = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a.bell');
    expect(bell?.getAttribute('href')).toBe('/notifications');
    auth.user.set(null);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('a.bell')).toBeNull();
  });
});
