import type { Deps } from '../types/domain.js';
import { ClubService } from './club.service.js';
import { MembershipService } from './membership.service.js';
import { PostService } from './post.service.js';
import { UserService } from './user.service.js';

export interface Services {
  users: UserService;
  clubs: ClubService;
  memberships: MembershipService;
  posts: PostService;
}

export function createServices(deps: Deps): Services {
  return {
    users: new UserService(deps),
    clubs: new ClubService(deps),
    memberships: new MembershipService(deps),
    posts: new PostService(deps),
  };
}
