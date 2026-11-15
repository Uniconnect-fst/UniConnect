import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/** Page reservee a une US portee par un autre membre de l'equipe. */
@Component({
  selector: 'app-placeholder-page',
  template: `<h2>{{ title }}</h2><p>A venir ({{ story }}).</p>`,
})
export class PlaceholderPage {
  private readonly data = inject(ActivatedRoute).snapshot.data;
  protected readonly title = this.data['title'] as string;
  protected readonly story = this.data['story'] as string;
}