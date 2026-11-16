import { Routes } from '@angular/router';
import { permissionGuard } from './core/guards/auth.guards';
import { AdminNewClubPage } from './pages/admin/admin-new-club.page';
import { AdminReportsPage } from './pages/admin/admin-reports.page';
import { AgendaPage } from './pages/events/agenda.page';
import { EventDetailPage } from './pages/events/event-detail.page';
import { HomePage } from './pages/home/home.page';
import { ManageClubPage } from './pages/manage-club/manage-club.page';
import { PlaceholderPage } from './pages/placeholder/placeholder.page';
import { SignInPage } from './pages/auth/sign-in.page';
import { SignUpPage } from './pages/auth/sign-up.page';

export const routes: Routes = [
  { path: '', component: HomePage },
  { path: 'connexion', component: SignInPage },
  { path: 'inscription', component: SignUpPage },
  // US05 : agenda public (visiteurs acceptés)
  { path: 'evenements', component: AgendaPage },
  { path: 'evenements/:eventId', component: EventDetailPage },
  {
    path: 'mon-espace',
    component: PlaceholderPage,
    data: { title: 'Mon espace', story: 'US13' },
    canActivate: [permissionGuard('nav:mon-espace')],
  },
  {
    path: 'gerer-mon-club',
    component: ManageClubPage,
    canActivate: [permissionGuard('nav:gerer-club')],
  },
  {
    path: 'administration/clubs/nouveau',
    component: AdminNewClubPage,
    canActivate: [permissionGuard('club:create')],
  },
  {
    path: 'administration/signalements',
    component: AdminReportsPage,
    canActivate: [permissionGuard('report:handle')],
  },
  {
    path: 'administration',
    pathMatch: 'full',
    redirectTo: 'administration/clubs/nouveau',
  },
  { path: '**', redirectTo: '' },
];