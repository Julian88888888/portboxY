import { supabaseAuth } from './supabase';
import { getClerkAppUser } from './clerkSession';

/**
 * Resolve the signed-in app user from Supabase first, then Clerk.
 * Clerk users keep the original Supabase UUID in `id` when `externalId` is set.
 */
export async function getAuthenticatedUser() {
  const { user, error } = await supabaseAuth.getUser();
  if (user) {
    return { user, error: null };
  }

  const clerkUser = getClerkAppUser();
  if (clerkUser) {
    return { user: clerkUser, error: null };
  }

  return {
    user: null,
    error: error || { message: 'User not authenticated' },
  };
}
