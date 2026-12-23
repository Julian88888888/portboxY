import supabase from './supabase';
import { getClerkToken } from './clerkSession';

/**
 * Prefer the existing Supabase session token so current logins keep working.
 * Fall back to the Clerk session token after a Clerk sign-in.
 */
export async function getAccessToken() {
  try {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.access_token) {
      return data.session.access_token;
    }
  } catch (error) {
    console.error('Error getting Supabase access token:', error);
  }

  return getClerkToken();
}
