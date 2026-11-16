import { clerkMiddleware } from '@clerk/express';
import { createApp } from './app.js';
import { clerkIdentityProvider } from './lib/clerk.js';
import { loadEnv } from './config/env.js';
import { createSupabase } from './lib/supabase.js';
import {
  SupabaseClubRepository,
  SupabaseEventRepository,
  SupabaseMemberRepository,
  SupabaseMembershipRepository,
  SupabasePostRepository,
  SupabaseRegistrationRepository,
  SupabaseReportRepository,
  SupabaseUserRepository,
} from './repositories/index.js';

const env = loadEnv();
const db = createSupabase(env);

const app = createApp(
  { webOrigin: env.WEB_ORIGIN, preAuth: [clerkMiddleware()] },
  {
    identity: clerkIdentityProvider,
    users: new SupabaseUserRepository(db),
    clubs: new SupabaseClubRepository(db),
    memberships: new SupabaseMembershipRepository(db),
    members: new SupabaseMemberRepository(db),
    posts: new SupabasePostRepository(db),
    events: new SupabaseEventRepository(db),
    registrations: new SupabaseRegistrationRepository(db),
    reports: new SupabaseReportRepository(db),
    adminEmails: new Set(env.ADMIN_EMAILS),
  },
);

app.listen(env.PORT, () => {
  console.log(`API UniConnect sur http://localhost:${env.PORT}`);
});