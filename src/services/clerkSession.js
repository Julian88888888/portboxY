let clerkTokenGetter = null;
let clerkAppUser = null;

export function setClerkSession({ getToken, user } = {}) {
  clerkTokenGetter = typeof getToken === 'function' ? getToken : null;
  clerkAppUser = user || null;
}

export function clearClerkSession() {
  clerkTokenGetter = null;
  clerkAppUser = null;
}

export async function getClerkToken() {
  if (!clerkTokenGetter) return null;
  try {
    return (await clerkTokenGetter()) || null;
  } catch (error) {
    console.error('Error getting Clerk session token:', error);
    return null;
  }
}

export function getClerkAppUser() {
  return clerkAppUser;
}
