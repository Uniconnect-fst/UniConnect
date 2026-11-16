import { AfterViewInit, Component, ElementRef, OnDestroy, inject, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

/** US01 : composants préfabriqués Clerk (e-mail + mot de passe, vérification de l'e-mail). */
@Component({
  selector: 'app-sign-in-page',
  template: `
    <section class="auth">
      @if (auth.blockedReason(); as reason) {
        <p class="notice error" role="alert">{{ reason }}</p>
      }
      <div #host></div>
    </section>
  `,
})
export class SignInPage implements AfterViewInit, OnDestroy {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private mounted = false;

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
    this.mounted = true;
  }

  ngOnDestroy(): void {
    if (this.mounted) this.auth.clerk.unmountSignIn(this.host().nativeElement);
  }
}