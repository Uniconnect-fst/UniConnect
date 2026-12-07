import { clerkMiddleware } from '@clerk/express';
import { createApp } from './app.js';
import { clerkIdentityProvider } from './lib/clerk.js';
import { loadEnv } from './config/env.js';
import { createMailer } from './lib/mailer.js';
import { createSupabase } from './lib/supabase.js';
import {
  SupabaseClubRepository,
  SupabaseDirectoryRepository,
  SupabaseEventRepository,
  SupabaseImageRepository,
  SupabaseMemberRepository,
  SupabaseMembershipRepository,
  SupabasePostRepository,
  SupabaseRegistrationRepository,
  SupabaseReportRepository,
  SupabaseStatsRepository,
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
    directory: new SupabaseDirectoryRepository(db),
    stats: new SupabaseStatsRepository(db),
    images: new SupabaseImageRepository(db),
    adminEmails: new Set(env.ADMIN_EMAILS),
    mailer: createMailer(env),
    appUrl: env.WEB_ORIGIN,
  },
);

app.listen(env.PORT, () => {
  console.log(`API UniConnect sur http://localhost:${env.PORT}`);
});