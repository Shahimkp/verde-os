-- ============================================================================
-- VERDE OS — MAIL MODULE SCHEMA (Non-destructive)
-- Run this in Supabase SQL Editor if mail_messages table is not yet created
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.mail_messages (
  "id" TEXT PRIMARY KEY,
  "uid" BIGINT,
  "folder" TEXT DEFAULT 'INBOX',
  "direction" TEXT DEFAULT 'inbound',
  "mailbox" TEXT DEFAULT '',
  "messageId" TEXT DEFAULT '',
  "inReplyTo" TEXT DEFAULT '',
  "threadKey" TEXT DEFAULT '',
  "fromName" TEXT DEFAULT '',
  "fromEmail" TEXT DEFAULT '',
  "toEmail" TEXT DEFAULT '',
  "subject" TEXT DEFAULT '',
  "snippet" TEXT DEFAULT '',
  "bodyText" TEXT DEFAULT '',
  "bodyHtml" TEXT DEFAULT '',
  "date" TEXT DEFAULT '',
  "isRead" BOOLEAN DEFAULT false,
  "isStarred" BOOLEAN DEFAULT false,
  "isReply" BOOLEAN DEFAULT false,
  "isBounce" BOOLEAN DEFAULT false,
  "isTargetClient" BOOLEAN DEFAULT false,
  "convertedLeadId" TEXT DEFAULT '',
  "reminderAt" TEXT DEFAULT '',
  "reminderNote" TEXT DEFAULT '',
  "reminderNotified" BOOLEAN DEFAULT false,
  "isDeleted" BOOLEAN DEFAULT false,
  "createdAt" TEXT,
  "updatedAt" TEXT,
  "lastModifiedTimestamp" BIGINT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.mail_messages ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'mail_messages' AND policyname = 'Enable all access for mail_messages'
  ) THEN
    CREATE POLICY "Enable all access for mail_messages" ON public.mail_messages FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
