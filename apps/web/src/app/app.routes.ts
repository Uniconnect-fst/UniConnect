import { Routes } from '@angular/router';
import { authGuard, permissionGuard } from './core/guards';
import { AdminNewClubPage } from './pages/admin-new-club.page';
import { HomePage } from './pages/home.page';
import { PlaceholderPage } from './pages/placeholder.page';
import { SignInPage } from './pages/sign-in.page';
import { SignUpPage } from './pages/sign-up.page';

export const routes: Routes = [
  { path: '', component: HomePage },
  { path: 'connexion', component: SignInPage },
  { path: 'inscription', component: SignUpPage },
  {
    path: 'mon-espace',
    component: PlaceholderPage,
    data: { title: 'Mon espace', story: 'US13' },
    canActivate: [permissionGuard('nav:mon-espace')],
  },
  {
    path: 'gerer-mon-club',
    component: PlaceholderPage,
    data: { title: 'Gerer mon club', story: 'US08, US10, US11' },
    canActivate: [permissionGuard('nav:gerer-club')],
  },
  {
    path: 'administration/clubs/nouveau',
    component: AdminNewClubPage,
    canActivate: [permissionGuard('club:create')],
  },
  {
    path: 'administration',
    pathMatch: 'full',
    redirectTo: 'administration/clubs/nouveau',
  },
  { path: '**', redirectTo: '', canActivate: [authGuard] },
];