import { AfterViewInit, Component, ElementRef, OnDestroy, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-sign-up-page',
  imports: [RouterLink],
  template: `
    <section class="auth">
      <div #host></div>
      <p>Deja un compte ? <a routerLink="/connexion">Se connecter</a></p>
    </section>
  `,
})
export class SignUpPage implements AfterViewInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');

  ngAfterViewInit(): void {
    this.auth.clerk.mountSignUp(this.host().nativeElement, {
      routing: 'hash',
      signInUrl: '/connexion',
      forceRedirectUrl: '/',
    });
  }

  ngOnDestroy(): void {
    this.auth.clerk.unmountSignUp(this.host().nativeElement);
  }
}