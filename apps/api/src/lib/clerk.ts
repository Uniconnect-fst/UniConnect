import { clerkClient, getAuth } from '@clerk/express';
import type { IdentityProvider } from '../types/domain.js';

export const clerkIdentityProvider: IdentityProvider = {
  async getClerkId(req) {
    return getAuth(req).userId ?? null;
  },
  async fetchProfile(clerkId) {
    const user = await clerkClient.users.getUser(clerkId);
    const primary = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId) ?? user.emailAddresses[0];
    return {
      clerkId,
      email: primary?.emailAddress.toLowerCase() ?? '',
      emailVerified: primary?.verification?.status === 'verified',
      firstName: user.firstName ?? '',
      lastName: user.lastName ?? '',
    };
  },
  /** US19 : un compte suspendu ne peut plus se connecter ; la réactivation lève le blocage. */
  async setBanned(clerkId, banned) {
    if (banned) await clerkClient.users.banUser(clerkId);
    else await clerkClient.users.unbanUser(clerkId);
  },
};
