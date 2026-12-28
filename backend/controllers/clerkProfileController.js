const crypto = require('crypto');
const { createClerkClient } = require('@clerk/backend');
const { supabase } = require('../middleware/supabaseAuth');

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const JOB_TYPE_MAP = {
  model: 'Model',
  photographer: 'Photographer',
  stylist: 'WardrobeStylist',
  wardrobe_stylist: 'WardrobeStylist',
  wardrobestylist: 'WardrobeStylist',
  makeup_artist: 'MakeupArtist',
  makeupartist: 'MakeupArtist',
  hair_stylist: 'HairStylist',
  hairstylist: 'HairStylist',
  Model: 'Model',
  Photographer: 'Photographer',
  WardrobeStylist: 'WardrobeStylist',
  MakeupArtist: 'MakeupArtist',
  HairStylist: 'HairStylist',
};

function mapJobType(value) {
  if (!value) return 'Model';
  return JOB_TYPE_MAP[value] || JOB_TYPE_MAP[String(value).toLowerCase()] || 'Model';
}

function slugUsername(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._-]+/g, '')
    .slice(0, 30);
}

async function findAuthUserByEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return null;

  let page = 1;
  while (page <= 10) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw error;
    const users = data?.users || [];
    const match = users.find((user) => String(user.email || '').toLowerCase() === normalized);
    if (match) return match;
    if (users.length < 100) break;
    page += 1;
  }
  return null;
}

async function ensureUniqueUsername(base, currentUserId) {
  const fallback = slugUsername(base) || `user${Date.now().toString().slice(-6)}`;
  for (let i = 0; i < 50; i += 1) {
    const candidate = i === 0 ? fallback : `${fallback}${i}`.slice(0, 30);
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username')
      .eq('username', candidate)
      .maybeSingle();
    if (error && error.code !== 'PGRST116') throw error;
    if (!data || data.id === currentUserId) return candidate;
  }
  return `${fallback}${crypto.randomBytes(2).toString('hex')}`.slice(0, 30);
}

async function bootstrapClerkProfile(req, res) {
  try {
    if (!supabase) {
      return res.status(500).json({ success: false, message: 'Supabase is not configured' });
    }

    const clerkUserId = req.user?.clerkUserId || req.user?.id;
    const email = String(req.user?.email || req.body?.email || '').trim().toLowerCase();
    if (!clerkUserId || !String(clerkUserId).startsWith('user_') || !email) {
      return res.status(400).json({ success: false, message: 'Clerk session is required' });
    }

    const firstName = String(req.body?.firstName || req.user?.user_metadata?.firstName || '').trim();
    const lastName = String(req.body?.lastName || req.user?.user_metadata?.lastName || '').trim();
    const phone = String(req.body?.phone || req.user?.user_metadata?.phone || '').trim();
    const userType = req.body?.userType || req.user?.user_metadata?.userType || 'model';
    const displayName = [firstName, lastName].filter(Boolean).join(' ') || email.split('@')[0];

    const { data: existingByClerk } = await supabase
      .from('profiles')
      .select('*')
      .eq('clerk_user_id', clerkUserId)
      .maybeSingle();

    let authUser = null;
    if (existingByClerk?.id) {
      authUser = { id: existingByClerk.id, email };
    } else if (req.user?.id && UUID_RE.test(req.user.id)) {
      authUser = { id: req.user.id, email };
    } else {
      authUser = await findAuthUserByEmail(email);
    }

    if (!authUser) {
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        email_confirm: true,
        password: crypto.randomBytes(24).toString('hex'),
        user_metadata: {
          firstName,
          lastName,
          phone,
          userType,
          clerkUserId,
        },
      });
      if (error) throw error;
      authUser = data.user;
    }

    const username = existingByClerk?.username
      || (await ensureUniqueUsername(req.body?.username || firstName || email.split('@')[0], authUser.id));

    const profilePayload = {
      id: authUser.id,
      clerk_user_id: clerkUserId,
      username,
      display_name: existingByClerk?.display_name || displayName,
      job_type: existingByClerk?.job_type || mapJobType(userType),
      updated_at: new Date().toISOString(),
    };

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .upsert(profilePayload, { onConflict: 'id' })
      .select('*')
      .single();
    if (profileError) throw profileError;

    const secretKey = process.env.CLERK_SECRET_KEY;
    if (secretKey) {
      const clerk = createClerkClient({ secretKey });
      await clerk.users.updateUser(clerkUserId, {
        externalId: authUser.id,
        firstName: firstName || undefined,
        lastName: lastName || undefined,
      });
      await clerk.users.updateUserMetadata(clerkUserId, {
        unsafeMetadata: {
          firstName,
          lastName,
          phone,
          userType,
          username,
        },
      });
    }

    return res.json({
      success: true,
      data: {
        id: profile.id,
        email,
        clerkUserId,
        username: profile.username,
        displayName: profile.display_name,
        jobType: profile.job_type,
        firstName,
        lastName,
        phone,
        userType,
      },
    });
  } catch (error) {
    console.error('Clerk profile bootstrap failed:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to create Portbox profile',
    });
  }
}

module.exports = {
  bootstrapClerkProfile,
};
