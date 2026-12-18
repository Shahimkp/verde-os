-- Optional Supabase Postgres table for Web Push Subscriptions
-- (Note: Verde OS send-push Edge Function works out of the box via Firestore too)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id TEXT PRIMARY KEY,
  emp_id TEXT,
  user_id TEXT,
  email TEXT,
  emp_name TEXT,
  device_label TEXT,
  platform TEXT,
  endpoint TEXT UNIQUE NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'push_subscriptions' AND policyname = 'Allow anon full access push_subscriptions'
  ) THEN
    CREATE POLICY "Allow anon full access push_subscriptions"
      ON public.push_subscriptions FOR ALL TO anon, authenticated
      USING (true) WITH CHECK (true);
  END IF;
END $$;
