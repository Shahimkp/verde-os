-- ============================================================================
-- VERDE OS — COLD MAIL MODULE SCHEMA (Non-destructive)
-- Run this in Supabase SQL Editor (Project -> SQL Editor -> New query)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.cold_mail_niches (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "description" TEXT DEFAULT '',
  "isDeleted" BOOLEAN DEFAULT false,
  "createdAt" TEXT,
  "updatedAt" TEXT,
  "lastModifiedBy" TEXT,
  "lastModifiedTimestamp" BIGINT,
  "lastModifiedClient" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.cold_mail_templates (
  "id" TEXT PRIMARY KEY,
  "nicheId" TEXT,
  "nicheName" TEXT,
  "name" TEXT NOT NULL,
  "subject" TEXT DEFAULT '',
  "bodyHtml" TEXT DEFAULT '',
  "bodyText" TEXT DEFAULT '',
  "fileName" TEXT DEFAULT '',
  "isDeleted" BOOLEAN DEFAULT false,
  "createdBy" TEXT,
  "createdAt" TEXT,
  "updatedAt" TEXT,
  "lastModifiedBy" TEXT,
  "lastModifiedTimestamp" BIGINT,
  "lastModifiedClient" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.cold_mail_logs (
  "id" TEXT PRIMARY KEY,
  "nicheId" TEXT,
  "nicheName" TEXT,
  "templateId" TEXT,
  "templateName" TEXT,
  "toEmail" TEXT NOT NULL,
  "toName" TEXT DEFAULT '',
  "company" TEXT DEFAULT '',
  "subject" TEXT DEFAULT '',
  "bodyPreview" TEXT DEFAULT '',
  "status" TEXT DEFAULT 'Sent',
  "error" TEXT DEFAULT '',
  "providerMessageId" TEXT DEFAULT '',
  "sentBy" TEXT,
  "sentAt" TEXT,
  "createdAt" TEXT,
  "updatedAt" TEXT,
  "lastModifiedTimestamp" BIGINT,
  "lastModifiedClient" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.cold_mail_niches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cold_mail_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cold_mail_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'cold_mail_niches' AND policyname = 'Allow all cold_mail_niches') THEN
    CREATE POLICY "Allow all cold_mail_niches" ON public.cold_mail_niches FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'cold_mail_templates' AND policyname = 'Allow all cold_mail_templates') THEN
    CREATE POLICY "Allow all cold_mail_templates" ON public.cold_mail_templates FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'cold_mail_logs' AND policyname = 'Allow all cold_mail_logs') THEN
    CREATE POLICY "Allow all cold_mail_logs" ON public.cold_mail_logs FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
