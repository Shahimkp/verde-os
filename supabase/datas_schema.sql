-- ============================================================================
-- VERDE OS — DATAS MODULE SCHEMA (Non-destructive)
-- Run this in Supabase SQL Editor (Project -> SQL Editor -> New query)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.data_workbooks (
  "id" TEXT PRIMARY KEY,
  "title" TEXT NOT NULL,
  "department" TEXT DEFAULT 'General',
  "category" TEXT DEFAULT 'General',
  "sheetMode" TEXT DEFAULT 'grid',
  "isSensitive" BOOLEAN DEFAULT false,
  "isStarred" BOOLEAN DEFAULT false,
  "folderPath" TEXT DEFAULT '',
  "pinHash" TEXT DEFAULT '',
  "allowedRoles" JSONB DEFAULT '["SuperAdmin","Admin","Co-Founder"]'::jsonb,
  "sheets" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "isDeleted" BOOLEAN DEFAULT false,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "createdAt" TEXT,
  "updatedAt" TEXT,
  "lastModifiedBy" TEXT,
  "lastModifiedTimestamp" BIGINT,
  "lastModifiedClient" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.data_workbooks ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'data_workbooks' AND policyname = 'Allow all data_workbooks'
  ) THEN
    CREATE POLICY "Allow all data_workbooks"
      ON public.data_workbooks
      FOR ALL
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.data_workbooks;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;
