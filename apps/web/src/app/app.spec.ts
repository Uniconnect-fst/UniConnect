import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './core/auth.service';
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
    return (fixture.nativeElement as HTMLElement).querySelector('nav')!.textContent ?? '';
  }

  it('visiteur : seulement Se connecter', () => {
    const nav = render(null);
    expect(nav).toContain('Se connecter');
    expect(nav).not.toContain('Administration');
  });
  it('etudiant : Mon espace', () => {
    const nav = render(user('etudiant'));
    expect(nav).toContain('Mon espace');
    expect(nav).not.toContain('Administration');
    expect(nav).not.toContain('Gerer mon club');
  });
  it('responsable : Gerer mon club', () => {
    expect(render(user('etudiant', ['c1']))).toContain('Gerer mon club');
  });
  it('administrateur : Administration', () => {
    const nav = render(user('administrateur'));
    expect(nav).toContain('Administration');
    expect(nav).not.toContain('Mon espace');
  });
});