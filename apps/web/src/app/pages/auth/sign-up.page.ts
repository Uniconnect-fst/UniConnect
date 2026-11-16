import { AfterViewInit, Component, ElementRef, OnDestroy, inject, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-sign-up-page',
  template: `
    <section class="auth">
      <div #host></div>
    </section>
  `,
})
export class SignUpPage implements AfterViewInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private mounted = false;

  ngAfterViewInit(): void {
    if (this.auth.isAuthenticated()) {
      void this.router.navigateByUrl('/');
      return;
    }
    this.auth.clerk.mountSignUp(this.host().nativeElement, {
      routing: 'hash',
      signInUrl: '/connexion',
      forceRedirectUrl: '/',
    });
    this.mounted = true;
  }

  ngOnDestroy(): void {
    if (this.mounted) this.auth.clerk.unmountSignUp(this.host().nativeElement);
  }
}