const { verifyToken, createClerkClient } = require('@clerk/backend');

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getBearerToken(req) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  return authHeader && authHeader.split(' ')[1];
}

async function resolveClerkAppUser(clerkUserId, supabase) {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey || !clerkUserId) return null;

  const clerk = createClerkClient({ secretKey });
  const clerkUser = await clerk.users.getUser(clerkUserId);
  const email =
    clerkUser.primaryEmailAddress?.emailAddress ||
    clerkUser.emailAddresses?.[0]?.emailAddress ||
    null;

  let appUserId =
    clerkUser.externalId && UUID_RE.test(clerkUser.externalId)
      ? clerkUser.externalId
      : clerkUser.externalId || null;

  if (supabase) {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('id')
        .eq('clerk_user_id', clerkUser.id)
        .maybeSingle();
      if (data?.id) appUserId = data.id;
    } catch (error) {
      // Column may not exist until the mapping SQL is applied.
    }
  }

  if (!appUserId) appUserId = clerkUser.id;

  return {
    id: appUserId,
    email,
    clerkUserId: clerkUser.id,
    user_metadata: clerkUser.unsafeMetadata || {},
  };
}

async function verifyAuthToken(token, supabase) {
  if (!token) {
    return { error: 'Access token required', user: null };
  }

  if (supabase) {
    try {
      const { data: { user }, error } = await supabase.auth.getUser(token);
      if (!error && user) {
        return { error: null, user };
      }
    } catch (error) {
      // Fall through to Clerk verification.
    }
  }

  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    return { error: 'Invalid or expired token', user: null };
  }

  try {
    const payload = await verifyToken(token, { secretKey });
    const user = await resolveClerkAppUser(payload.sub, supabase);
    if (!user) {
      return { error: 'Invalid or expired token', user: null };
    }
    return { error: null, user };
  } catch (error) {
    return { error: 'Invalid or expired token', user: null };
  }
}

async function verifyTokenFromReq(req, supabase) {
  return verifyAuthToken(getBearerToken(req), supabase);
}

module.exports = {
  getBearerToken,
  verifyAuthToken,
  verifyTokenFromReq,
};
