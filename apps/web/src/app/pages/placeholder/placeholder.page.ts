import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/** Page réservée à une US portée par un autre membre de l'équipe. */
@Component({
  selector: 'app-placeholder-page',
  template: `
    <section class="page">
      <header class="page-head">
        <h1>{{ title }}</h1>
      </header>
      <div class="card empty">
        <p>Cette page arrive bientôt.</p>
        <p class="muted">Prévue dans : {{ story }}</p>
      </div>
    </section>
  `,
})
export class PlaceholderPage {
  private readonly data = inject(ActivatedRoute).snapshot.data;
  protected readonly title = this.data['title'] as string;
  protected readonly story = this.data['story'] as string;
}