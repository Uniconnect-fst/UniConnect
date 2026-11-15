import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CLUB_CATEGORIES, type ApiErrorBody, type ClubDto, type StudentSummary } from '@uniconnect/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

/** US17 : creation d'un club et designation de son responsable parmi les etudiants. */
@Component({
  selector: 'app-admin-new-club-page',
  imports: [FormsModule],
  template: `
    <h2>Creer un club</h2>
    <form (ngSubmit)="submit()" #f="ngForm">
      <label>Nom <input name="name" [(ngModel)]="name" required minlength="2" maxlength="80" /></label>
      <label>Description <textarea name="description" [(ngModel)]="description" maxlength="2000"></textarea></label>
      <label>
        Categorie
        <select name="category" [(ngModel)]="category" required>
          @for (c of categories; track c) {
            <option [value]="c">{{ c }}</option>
          }
        </select>
      </label>

      <fieldset>
        <legend>Responsable du club</legend>
        <input
          name="search"
          type="search"
          placeholder="Rechercher un etudiant (nom, e-mail)"
          [ngModel]="query()"
          (ngModelChange)="search($event)"
        />
        @if (selected(); as s) {
          <p>Responsable : <strong>{{ s.firstName }} {{ s.lastName }}</strong> ({{ s.email }})</p>
        }
        <ul>
          @for (s of results(); track s.id) {
            <li><button type="button" (click)="selected.set(s)">{{ s.firstName }} {{ s.lastName }} - {{ s.email }}</button></li>
          } @empty {
            <li>Aucun etudiant trouve.</li>
          }
        </ul>
      </fieldset>

      @if (error()) {
        <p class="alert" role="alert">{{ error() }}</p>
      }
      @if (created(); as club) {
        <p class="success" role="status">Club cree : /clubs/{{ club.slug }}</p>
      }
      <button type="submit" [disabled]="f.invalid || !selected() || busy()">Creer le club</button>
    </form>
  `,
})
export class AdminNewClubPage {
  private readonly http = inject(HttpClient);
  protected readonly categories = CLUB_CATEGORIES;

  protected name = '';
  protected description = '';
  protected category: string = CLUB_CATEGORIES[0];

  protected readonly query = signal('');
  protected readonly results = signal<StudentSummary[]>([]);
  protected readonly selected = signal<StudentSummary | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly created = signal<ClubDto | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    void this.loadStudents('');
  }

  protected search(q: string): void {
    this.query.set(q);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.loadStudents(q), 250);
  }

  private async loadStudents(q: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.get<{ students: StudentSummary[] }>(`${environment.apiUrl}/admin/students`, { params: { q } }),
    );
    this.results.set(res.students);
  }

  protected async submit(): Promise<void> {
    const responsable = this.selected();
    if (!responsable) return;
    this.busy.set(true);
    this.error.set(null);
    this.created.set(null);
    try {
      const res = await firstValueFrom(
        this.http.post<{ club: ClubDto }>(`${environment.apiUrl}/admin/clubs`, {
          name: this.name,
          description: this.description,
          category: this.category,
          responsableId: responsable.id,
        }),
      );
      this.created.set(res.club);
      this.name = '';
      this.description = '';
      this.selected.set(null);
    } catch (e) {
      const body = (e as HttpErrorResponse).error as ApiErrorBody | undefined;
      this.error.set(body?.error.message ?? 'Erreur inattendue');
    } finally {
      this.busy.set(false);
    }
  }
}