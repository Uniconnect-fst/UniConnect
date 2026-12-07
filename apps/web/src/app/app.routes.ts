import { Routes } from '@angular/router';
import { permissionGuard } from './core/guards/auth.guards';
import { AdminClubsPage } from './pages/admin/admin-clubs.page';
import { AdminDashboardPage } from './pages/admin/admin-dashboard.page';
import { AdminNewClubPage } from './pages/admin/admin-new-club.page';
import { AdminUsersPage } from './pages/admin/admin-users.page';
import { AdminReportsPage } from './pages/admin/admin-reports.page';
import { AgendaPage } from './pages/events/agenda.page';
import { EventDetailPage } from './pages/events/event-detail.page';
import { HomePage } from './pages/home/home.page';
import { ManageClubPage } from './pages/manage-club/manage-club.page';
import { ClubPage } from './pages/clubs/club.page';
import { ClubsPage } from './pages/clubs/clubs.page';
import { CampusMapPage } from './pages/campus/campus-map.page';
import { MySpacePage } from './pages/my-space/my-space.page';
import { ProfilePage } from './pages/profile/profile.page';
import { NotificationsPage } from './pages/notifications/notifications.page';
import { SignInPage } from './pages/auth/sign-in.page';
import { SignUpPage } from './pages/auth/sign-up.page';

export const routes: Routes = [
  { path: '', component: HomePage },
  { path: 'connexion', component: SignInPage },
  { path: 'inscription', component: SignUpPage },
  // US03 + US04 : annuaire et page d'un club (visiteurs acceptés)
  { path: 'clubs', component: ClubsPage },
  { path: 'clubs/:slug', component: ClubPage },
  { path: 'carte', component: CampusMapPage },
  // US05 : agenda public (visiteurs acceptés)
  { path: 'evenements', component: AgendaPage },
  { path: 'evenements/:eventId', component: EventDetailPage },
  {
    path: 'mon-espace',
    component: MySpacePage, // US13
    canActivate: [permissionGuard('nav:mon-espace')],
  },
  {
    path: 'mon-profil',
    component: ProfilePage, // US24
    canActivate: [permissionGuard('profile:edit')],
  },
  {
    path: 'gerer-mon-club',
    component: ManageClubPage,
    canActivate: [permissionGuard('nav:gerer-club')],
  },
  {
    path: 'notifications',
    component: NotificationsPage, // US25
    canActivate: [permissionGuard('notifications:read')],
  },
  {
    path: 'administration/tableau-de-bord',
    component: AdminDashboardPage, // US23
    canActivate: [permissionGuard('stats:view')],
  },
  {
    path: 'administration/clubs',
    component: AdminClubsPage, // US18
    canActivate: [permissionGuard('club:toggle')],
  },
  {
    path: 'administration/comptes',
    component: AdminUsersPage, // US19
    canActivate: [permissionGuard('user:manage')],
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
    redirectTo: 'administration/tableau-de-bord',
  },
  { path: '**', redirectTo: '' },
];