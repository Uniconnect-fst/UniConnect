import { AfterViewInit, Component, ElementRef, OnDestroy, inject, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';

/** US01 : composants prefabriques Clerk (e-mail + mot de passe, verification de l'e-mail). */
@Component({
  selector: 'app-sign-in-page',
  imports: [RouterLink],
  template: `
    <section class="auth">
      @if (auth.blockedReason(); as reason) {
        <p class="alert" role="alert">{{ reason }}</p>
      }
      <div #host></div>
      <p>Pas encore de compte ? <a routerLink="/inscription">Creer un compte</a></p>
    </section>
  `,
})
export class SignInPage implements AfterViewInit, OnDestroy {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');

  ngAfterViewInit(): void {
    if (this.auth.isAuthenticated()) {
      void this.router.navigateByUrl('/');
      return;
    }
    this.auth.clerk.mountSignIn(this.host().nativeElement, {
      routing: 'hash',
      signUpUrl: '/inscription',
      forceRedirectUrl: '/',
    });
  }

  ngOnDestroy(): void {
    this.auth.clerk.unmountSignIn(this.host().nativeElement);
  }
}