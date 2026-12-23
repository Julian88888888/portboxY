-- Map Clerk users onto existing Supabase profile UUIDs.
-- Run this in the Supabase SQL editor after importing users into Clerk.
-- Then backfill clerk_user_id from Clerk external_id (the original auth.users id).

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS clerk_user_id TEXT UNIQUE;

CREATE INDEX IF NOT EXISTS idx_profiles_clerk_user_id
  ON profiles (clerk_user_id);

-- Keep existing auth.uid() policies working during cutover, and also allow
-- Clerk session tokens once Clerk is added as a Supabase third-party provider.
DROP POLICY IF EXISTS "Users can view their own profile" ON profiles;
CREATE POLICY "Users can view their own profile"
  ON profiles
  FOR SELECT
  USING (
    auth.uid() = id
    OR clerk_user_id = (auth.jwt() ->> 'sub')
  );

DROP POLICY IF EXISTS "Users can update their own profile" ON profiles;
CREATE POLICY "Users can update their own profile"
  ON profiles
  FOR UPDATE 
  USING (
    auth.uid() = id
    OR clerk_user_id = (auth.jwt() ->> 'sub')
  )
  WITH CHECK (
    auth.uid() = id
    OR clerk_user_id = (auth.jwt() ->> 'sub')
  );

DROP POLICY IF EXISTS "Users can insert their own profile" ON profiles;
CREATE POLICY "Users can insert their own profile"
  ON profiles
  FOR INSERT
  WITH CHECK (
    auth.uid() = id
    OR clerk_user_id = (auth.jwt() ->> 'sub')
  );
