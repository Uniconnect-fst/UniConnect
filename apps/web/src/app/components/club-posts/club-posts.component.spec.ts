import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { PostDto } from '@uniconnect/shared';
import { vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { ClubPostsComponent } from './club-posts.component';

describe('ClubPostsComponent (US10)', () => {
  const clubId = '6f1c2a3b-4d5e-4f60-8a71-92b3c4d5e6f7';
  const postsUrl = `${environment.apiUrl}/manage/clubs/${clubId}/posts`;
  const reunion: PostDto = {
    id: 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
    clubId,
    title: 'Réunion de rentrée',
    content: 'Mardi 18h, salle B12.',
    imageUrl: null,
    visibility: 'public',
    isHidden: false,
    author: { id: 'u1', firstName: 'Rania', lastName: 'Ben Ali' },
    createdAt: '2026-11-10T09:00:00Z',
    updatedAt: '2026-11-10T09:00:00Z',
  };

  afterEach(() => vi.restoreAllMocks());

  async function setup(posts: PostDto[] = [reunion]) {
    TestBed.configureTestingModule({
      imports: [ClubPostsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ClubPostsComponent);
    fixture.componentRef.setInput('clubId', clubId);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    http.expectOne(postsUrl).flush({ posts });
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    const text = () => el.textContent ?? '';
    const button = (label: string) =>
      [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === label)!;
    const type = async (selector: string, value: string) => {
      const input = el.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await settle();
    };
    const submit = async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle();
    };
    return { http, el, text, button, type, submit, settle };
  }

  it('liste les annonces du club avec leur auteur', async () => {
    const { text } = await setup();
    expect(text()).toContain('Réunion de rentrée');
    expect(text()).toContain('Mardi 18h, salle B12.');
    expect(text()).toContain('Rania Ben Ali');
    expect(text()).toContain('1 publiée');
  });

  it('indique quand aucune annonce n’est publiée', async () => {
    const { text } = await setup([]);
    expect(text()).toContain('Aucune annonce publiée pour le moment.');
  });

  it('publie une annonce : elle apparaît immédiatement en tête de liste', async () => {
    const { http, el, text, type, submit, settle } = await setup();
    await type('#post-title', 'Atelier Arduino');
    await type('#post-content', 'Jeudi 14h.');
    await type('#post-image', 'https://exemple.tn/arduino.png');
    await submit();

    const req = http.expectOne(postsUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      title: 'Atelier Arduino',
      content: 'Jeudi 14h.',
      imageUrl: 'https://exemple.tn/arduino.png',
      visibility: 'public',
    });
    req.flush({
      post: {
        ...reunion,
        id: 'c1',
        title: 'Atelier Arduino',
        content: 'Jeudi 14h.',
        imageUrl: 'https://exemple.tn/arduino.png',
      },
    });
    await settle();

    expect(text()).toContain('Annonce publiée.');
    const titles = [...el.querySelectorAll('.post strong')].map((s) => s.textContent?.trim());
    expect(titles).toEqual(['Atelier Arduino', 'Réunion de rentrée']);
    expect(el.querySelector<HTMLImageElement>('.post-image')!.src).toBe('https://exemple.tn/arduino.png');
    expect(el.querySelector<HTMLInputElement>('#post-title')!.value).toBe('');
  });

  it('US16 : publie une annonce réservée aux membres, signalée dans la liste', async () => {
    const { http, el, text, type, submit, settle } = await setup([]);
    await type('#post-title', 'Réunion interne');
    await type('#post-content', 'Bilan du semestre.');
    const membres = el.querySelector<HTMLInputElement>('input[name="visibility"][value="membres"]')!;
    membres.click();
    await settle();
    await submit();

    const req = http.expectOne(postsUrl);
    expect(req.request.body).toMatchObject({ title: 'Réunion interne', visibility: 'membres' });
    req.flush({ post: { ...reunion, id: 'c2', title: 'Réunion interne', visibility: 'membres' } });
    await settle();
    expect(el.querySelector('.post .badge')?.textContent).toContain('Membres uniquement');
    // Le formulaire repart sur « Public ».
    expect(el.querySelector<HTMLInputElement>('input[name="visibility"][value="public"]')!.checked).toBe(true);
    expect(text()).toContain('Annonce publiée.');
  });

  it('valide la saisie avant l’envoi', async () => {
    const { http, text, type, submit } = await setup();
    await type('#post-title', 'ab');
    await type('#post-content', 'Texte');
    await submit();
    expect(text()).toContain('Titre trop court');

    await type('#post-title', 'Titre correct');
    await type('#post-image', 'pas-une-url');
    await submit();
    expect(text()).toContain('Adresse d\'image invalide');
    http.expectNone(postsUrl);
  });

  it('modifie une annonce existante', async () => {
    const { http, el, text, button, type, submit, settle } = await setup();
    button('Modifier').click();
    await settle();
    expect(text()).toContain('Modifier l’annonce');
    expect(el.querySelector<HTMLInputElement>('#post-title')!.value).toBe('Réunion de rentrée');
    // Le formulaire (en haut de la section) reçoit le focus : l'utilisateur voit qu'il est en mode édition.
    expect(document.activeElement).toBe(el.querySelector('#post-title'));

    await type('#post-title', 'Réunion reportée');
    await submit();
    const req = http.expectOne(`${postsUrl}/${reunion.id}`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      title: 'Réunion reportée',
      content: reunion.content,
      imageUrl: null,
      visibility: 'public',
    });
    req.flush({ post: { ...reunion, title: 'Réunion reportée', updatedAt: '2026-11-11T10:00:00Z' } });
    await settle();

    expect(text()).toContain('Annonce modifiée.');
    expect(text()).toContain('Réunion reportée');
    expect(text()).toContain('modifiée');
    expect(text()).toContain('Nouvelle annonce');
  });

  it('supprime une annonce après confirmation', async () => {
    const { http, text, button, settle } = await setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    button('Supprimer').click();
    expect(confirm).toHaveBeenCalled();
    const req = http.expectOne(`${postsUrl}/${reunion.id}`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    expect(text()).toContain('Annonce supprimée.');
    expect(text()).toContain('Aucune annonce publiée');
  });

  it('annonce supprimée ailleurs ou masquée (404) : retirée de la liste sans la dire supprimée', async () => {
    const { http, text, button, settle } = await setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    button('Supprimer').click();
    http
      .expectOne(`${postsUrl}/${reunion.id}`)
      .flush({ error: { code: 'NOT_FOUND', message: 'Annonce introuvable' } }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(text()).toContain('Cette annonce n’est plus disponible.');
    expect(text()).not.toContain('Annonce supprimée.');
    expect(text()).not.toContain('Réunion de rentrée');
  });

  it('ne supprime rien si la confirmation est annulée', async () => {
    const { http, text, button } = await setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    button('Supprimer').click();
    http.expectNone(`${postsUrl}/${reunion.id}`);
    expect(text()).toContain('Réunion de rentrée');
  });
});
