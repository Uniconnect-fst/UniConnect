import type { Deps } from '../types/domain.js';
import { AccountService } from './account.service.js';
import { ClubService } from './club.service.js';
import { ClubProfileService } from './club-profile.service.js';
import { DashboardService } from './dashboard.service.js';
import { DirectoryService } from './directory.service.js';
import { EmailNotifier } from './email-notifier.js';
import { EventService } from './event.service.js';
import { MemberService } from './member.service.js';
import { MembershipService } from './membership.service.js';
import { NotificationService } from './notification.service.js';
import { PostService } from './post.service.js';
import { ProfileService } from './profile.service.js';
import { RegistrationService } from './registration.service.js';
import { ReportService } from './report.service.js';
import { StatsService } from './stats.service.js';
import { StudentService } from './student.service.js';
import { UserService } from './user.service.js';

export interface Services {
  users: UserService;
  clubs: ClubService;
  clubProfiles: ClubProfileService;
  memberships: MembershipService;
  members: MemberService;
  posts: PostService;
  events: EventService;
  registrations: RegistrationService;
  reports: ReportService;
  directory: DirectoryService;
  students: StudentService;
  accounts: AccountService;
  dashboard: DashboardService;
  notifications: NotificationService;
  stats: StatsService;
  profiles: ProfileService;
}

export function createServices(deps: Deps): Services {
  const emails = new EmailNotifier(deps);
  return {
    users: new UserService(deps),
    clubs: new ClubService(deps),
    clubProfiles: new ClubProfileService(deps),
    memberships: new MembershipService(deps, emails),
    members: new MemberService(deps),
    posts: new PostService(deps),
    events: new EventService(deps, emails),
    registrations: new RegistrationService(deps),
    reports: new ReportService(deps),
    directory: new DirectoryService(deps),
    students: new StudentService(deps),
    accounts: new AccountService(deps),
    dashboard: new DashboardService(deps),
    notifications: new NotificationService(deps),
    stats: new StatsService(deps),
    profiles: new ProfileService(deps),
  };
}
