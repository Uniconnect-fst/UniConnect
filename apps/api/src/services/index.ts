import type { Deps } from '../types/domain.js';
import { ClubService } from './club.service.js';
import { EventService } from './event.service.js';
import { MemberService } from './member.service.js';
import { MembershipService } from './membership.service.js';
import { PostService } from './post.service.js';
import { RegistrationService } from './registration.service.js';
import { ReportService } from './report.service.js';
import { UserService } from './user.service.js';

export interface Services {
  users: UserService;
  clubs: ClubService;
  memberships: MembershipService;
  members: MemberService;
  posts: PostService;
  events: EventService;
  registrations: RegistrationService;
  reports: ReportService;
}

export function createServices(deps: Deps): Services {
  return {
    users: new UserService(deps),
    clubs: new ClubService(deps),
    memberships: new MembershipService(deps),
    members: new MemberService(deps),
    posts: new PostService(deps),
    events: new EventService(deps),
    registrations: new RegistrationService(deps),
    reports: new ReportService(deps),
  };
}
