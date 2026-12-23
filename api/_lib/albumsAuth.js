const { createClient } = require('@supabase/supabase-js');
const { verifyTokenFromReq } = require('./verifyAuth');

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL || process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.REACT_APP_SUPABASE_ANON_KEY;
const dbKey = serviceRoleKey || anonKey;

const supabase = supabaseUrl && dbKey ? createClient(supabaseUrl, dbKey) : null;

async function verifyToken(req) {
  if (!supabase) {
    return { error: 'Supabase not configured', user: null };
  }
  return verifyTokenFromReq(req, supabase);
}

async function getAlbumForUser(albumId, userId) {
  const { data: album, error } = await supabase
    .from('albums')
    .select('id, user_id, cover_image_id, title, description, created_at')
    .eq('id', albumId)
    .single();

  if (error || !album) {
    return { error: 'Album not found', album: null, status: 404 };
  }

  if (album.user_id !== userId) {
    return { error: 'Forbidden', album: null, status: 403 };
  }

  return { error: null, album, status: 200 };
}

module.exports = {
  supabase,
  verifyToken,
  getAlbumForUser,
};
