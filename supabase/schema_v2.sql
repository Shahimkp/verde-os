-- ============================================================================
-- VERDE OS — BULLETPROOF SUPABASE SCHEMA (V2)
-- Accommodates NoSQL dynamic string/number values with zero data loss
-- ============================================================================

-- Drop and recreate with robust dynamic types
DROP TABLE IF EXISTS public.team_employees CASCADE;
DROP TABLE IF EXISTS public.team_attendance CASCADE;
DROP TABLE IF EXISTS public.team_leaves CASCADE;
DROP TABLE IF EXISTS public.finance_payroll CASCADE;
DROP TABLE IF EXISTS public.projects CASCADE;
DROP TABLE IF EXISTS public.tasks CASCADE;
DROP TABLE IF EXISTS public.crm_leads CASCADE;
DROP TABLE IF EXISTS public.crm_clients CASCADE;
DROP TABLE IF EXISTS public.crm_partners CASCADE;
DROP TABLE IF EXISTS public.crm_proposals CASCADE;
DROP TABLE IF EXISTS public.finance_invoices CASCADE;
DROP TABLE IF EXISTS public.finance_expenses CASCADE;
DROP TABLE IF EXISTS public.finance_payments CASCADE;
DROP TABLE IF EXISTS public.marketing_campaigns CASCADE;
DROP TABLE IF EXISTS public.meetings CASCADE;
DROP TABLE IF EXISTS public.reports CASCADE;
DROP TABLE IF EXISTS public.team_chat_messages CASCADE;
DROP TABLE IF EXISTS public.user_presence CASCADE;
DROP TABLE IF EXISTS public.workspace_config CASCADE;

-- 1. TEAM EMPLOYEES
CREATE TABLE public.team_employees (
  "id" TEXT PRIMARY KEY,
  "name" TEXT,
  "email" TEXT,
  "role" TEXT,
  "department" TEXT,
  "initials" TEXT,
  "avatarBg" TEXT,
  "status" TEXT DEFAULT 'Active',
  "workload" TEXT DEFAULT '0%',
  "phone" TEXT,
  "location" TEXT,
  "joinDate" TEXT,
  "salary" TEXT,
  "currency" TEXT DEFAULT 'INR',
  "employmentType" TEXT DEFAULT 'Full Time',
  "gender" TEXT,
  "dob" TEXT,
  "skills" JSONB DEFAULT '[]'::jsonb,
  "notes" TEXT,
  "bank" JSONB DEFAULT '{}'::jsonb,
  "migratedAt" JSONB,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. TEAM ATTENDANCE
CREATE TABLE public.team_attendance (
  "id" TEXT PRIMARY KEY,
  "empId" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "checkIn" TEXT DEFAULT '--',
  "checkOut" TEXT DEFAULT '--',
  "hours" TEXT DEFAULT '--',
  "status" TEXT DEFAULT 'Present',
  "lateHours" TEXT DEFAULT '0',
  "lateDeduction" TEXT DEFAULT '0',
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT unique_emp_attendance_per_date UNIQUE ("empId", "date")
);

-- 3. TEAM LEAVES
CREATE TABLE public.team_leaves (
  "id" TEXT PRIMARY KEY,
  "empId" TEXT NOT NULL,
  "type" TEXT DEFAULT 'Casual',
  "startDate" TEXT,
  "endDate" TEXT,
  "days" TEXT DEFAULT '1',
  "reason" TEXT,
  "status" TEXT DEFAULT 'Pending',
  "appliedOn" TEXT,
  "actionedBy" TEXT,
  "actionedOn" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. FINANCE PAYROLL
CREATE TABLE public.finance_payroll (
  "id" TEXT PRIMARY KEY,
  "empId" TEXT NOT NULL,
  "month" TEXT NOT NULL,
  "year" TEXT,
  "baseSalary" TEXT DEFAULT '0',
  "deductions" TEXT DEFAULT '0',
  "bonuses" TEXT DEFAULT '0',
  "netSalary" TEXT DEFAULT '0',
  "status" TEXT DEFAULT 'Draft',
  "paidAt" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. PROJECTS
CREATE TABLE public.projects (
  "id" TEXT PRIMARY KEY,
  "name" TEXT,
  "client" TEXT,
  "category" TEXT,
  "status" TEXT DEFAULT 'Planning',
  "priority" TEXT DEFAULT 'Medium',
  "progress" TEXT DEFAULT '0',
  "startDate" TEXT,
  "dueDate" TEXT,
  "budget" TEXT DEFAULT '0',
  "team" JSONB DEFAULT '[]'::jsonb,
  "detailedTeam" JSONB DEFAULT '[]'::jsonb,
  "deliverables" JSONB DEFAULT '[]'::jsonb,
  "milestones" JSONB DEFAULT '[]'::jsonb,
  "activities" JSONB DEFAULT '[]'::jsonb,
  "files" JSONB DEFAULT '[]'::jsonb,
  "notes" TEXT,
  "internalNotes" TEXT,
  "isDraft" BOOLEAN DEFAULT false,
  "createdAt" TEXT,
  "updatedAt" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 6. TASKS
CREATE TABLE public.tasks (
  "id" TEXT PRIMARY KEY,
  "title" TEXT,
  "description" TEXT,
  "projectId" TEXT,
  "assigneeId" TEXT,
  "status" TEXT DEFAULT 'Todo',
  "priority" TEXT DEFAULT 'Medium',
  "dueDate" TEXT,
  "estimatedHours" TEXT DEFAULT '0',
  "tags" JSONB DEFAULT '[]'::jsonb,
  "subtasks" JSONB DEFAULT '[]'::jsonb,
  "attachments" JSONB DEFAULT '[]'::jsonb,
  "attachmentsCount" TEXT DEFAULT '0',
  "comments" JSONB DEFAULT '[]'::jsonb,
  "commentsCount" TEXT DEFAULT '0',
  "dependencies" JSONB DEFAULT '[]'::jsonb,
  "timeline" JSONB DEFAULT '[]'::jsonb,
  "recurrence" JSONB DEFAULT '{}'::jsonb,
  "reminder" JSONB DEFAULT '{}'::jsonb,
  "createdAt" TEXT,
  "updatedAt" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 7. CRM LEADS
CREATE TABLE public.crm_leads (
  "id" TEXT PRIMARY KEY,
  "name" TEXT,
  "company" TEXT,
  "email" TEXT,
  "phone" TEXT,
  "source" TEXT,
  "value" TEXT DEFAULT '0',
  "stage" TEXT DEFAULT 'New',
  "assignedTo" TEXT,
  "notes" JSONB DEFAULT '[]'::jsonb,
  "tags" JSONB DEFAULT '[]'::jsonb,
  "activities" JSONB DEFAULT '[]'::jsonb,
  "createdAt" TEXT,
  "updatedAt" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 8. CRM CLIENTS
CREATE TABLE public.crm_clients (
  "id" TEXT PRIMARY KEY,
  "name" TEXT,
  "company" TEXT,
  "contactPerson" TEXT,
  "email" TEXT,
  "phone" TEXT,
  "website" TEXT,
  "status" TEXT DEFAULT 'Active',
  "industry" TEXT,
  "address" TEXT,
  "leadId" TEXT,
  "projectsCount" TEXT DEFAULT '0',
  "totalRevenue" TEXT DEFAULT '0',
  "revenue" TEXT DEFAULT '0',
  "notes" JSONB DEFAULT '[]'::jsonb,
  "projects" JSONB DEFAULT '[]'::jsonb,
  "proposals" JSONB DEFAULT '[]'::jsonb,
  "meetings" JSONB DEFAULT '[]'::jsonb,
  "activities" JSONB DEFAULT '[]'::jsonb,
  "createdAt" TEXT,
  "updatedAt" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 9. CRM PARTNERS
CREATE TABLE public.crm_partners (
  "id" TEXT PRIMARY KEY,
  "name" TEXT,
  "type" TEXT DEFAULT 'Vendor',
  "contactPerson" TEXT,
  "email" TEXT,
  "phone" TEXT,
  "status" TEXT DEFAULT 'Active',
  "services" JSONB DEFAULT '[]'::jsonb,
  "notes" JSONB DEFAULT '[]'::jsonb,
  "activities" JSONB DEFAULT '[]'::jsonb,
  "createdAt" TEXT,
  "updatedAt" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 10. CRM PROPOSALS
CREATE TABLE public.crm_proposals (
  "id" TEXT PRIMARY KEY,
  "title" TEXT,
  "clientId" TEXT,
  "value" TEXT DEFAULT '0',
  "status" TEXT DEFAULT 'Draft',
  "validUntil" TEXT,
  "items" JSONB DEFAULT '[]'::jsonb,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 11. FINANCE INVOICES
CREATE TABLE public.finance_invoices (
  "id" TEXT PRIMARY KEY,
  "invoiceNumber" TEXT,
  "clientId" TEXT,
  "clientName" TEXT,
  "issueDate" TEXT,
  "dueDate" TEXT,
  "items" JSONB DEFAULT '[]'::jsonb,
  "subtotal" TEXT DEFAULT '0',
  "tax" TEXT DEFAULT '0',
  "discount" TEXT DEFAULT '0',
  "total" TEXT DEFAULT '0',
  "status" TEXT DEFAULT 'Draft',
  "notes" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 12. FINANCE EXPENSES
CREATE TABLE public.finance_expenses (
  "id" TEXT PRIMARY KEY,
  "expenseId" TEXT,
  "title" TEXT,
  "category" TEXT,
  "amount" TEXT DEFAULT '0',
  "gst" TEXT DEFAULT '0',
  "gstRate" TEXT DEFAULT '0',
  "gstApplied" BOOLEAN DEFAULT false,
  "total" TEXT DEFAULT '0',
  "date" TEXT,
  "vendor" TEXT,
  "paymentMethod" TEXT,
  "status" TEXT DEFAULT 'Paid',
  "notes" TEXT,
  "receiptName" TEXT,
  "receiptAttached" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 13. FINANCE PAYMENTS
CREATE TABLE public.finance_payments (
  "id" TEXT PRIMARY KEY,
  "invoiceId" TEXT,
  "amount" TEXT DEFAULT '0',
  "method" TEXT,
  "reference" TEXT,
  "paidAt" TEXT,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 14. MARKETING CAMPAIGNS
CREATE TABLE public.marketing_campaigns (
  "id" TEXT PRIMARY KEY,
  "name" TEXT,
  "platform" TEXT,
  "budget" TEXT DEFAULT '0',
  "spent" TEXT DEFAULT '0',
  "status" TEXT DEFAULT 'Active',
  "startDate" TEXT,
  "endDate" TEXT,
  "perf" TEXT,
  "leadsGenerated" TEXT DEFAULT '0',
  "migratedAt" JSONB,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 15. MEETINGS
CREATE TABLE public.meetings (
  "id" TEXT PRIMARY KEY,
  "title" TEXT,
  "date" TEXT,
  "time" TEXT,
  "duration" TEXT,
  "participants" JSONB DEFAULT '[]'::jsonb,
  "link" TEXT,
  "agenda" TEXT,
  "purpose" TEXT,
  "owner" TEXT,
  "client" TEXT,
  "clientId" TEXT,
  "partnerId" TEXT,
  "leadId" TEXT,
  "targetType" TEXT,
  "status" TEXT DEFAULT 'Scheduled',
  "notes" TEXT,
  "createdAt" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 16. REPORTS
CREATE TABLE public.reports (
  "id" TEXT PRIMARY KEY,
  "title" TEXT,
  "type" TEXT,
  "period" TEXT,
  "data" JSONB DEFAULT '{}'::jsonb,
  "generatedBy" TEXT,
  "generatedAt" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 17. TEAM CHAT MESSAGES
CREATE TABLE public.team_chat_messages (
  "id" TEXT PRIMARY KEY,
  "senderId" TEXT,
  "senderName" TEXT,
  "channelId" TEXT DEFAULT 'general',
  "content" TEXT,
  "timestamp" TEXT,
  "attachments" JSONB DEFAULT '[]'::jsonb,
  "reactions" JSONB DEFAULT '{}'::jsonb,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 18. USER PRESENCE
CREATE TABLE public.user_presence (
  "id" TEXT PRIMARY KEY,
  "empId" TEXT,
  "name" TEXT,
  "email" TEXT,
  "role" TEXT,
  "page" TEXT,
  "status" TEXT DEFAULT 'offline',
  "lastSeen" BIGINT,
  "updatedAt" TEXT,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 19. WORKSPACE CONFIG
CREATE TABLE public.workspace_config (
  "id" TEXT PRIMARY KEY,
  "companyName" TEXT DEFAULT 'Verde Labs',
  "settings" JSONB DEFAULT '{}'::jsonb,
  "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
DO $$
DECLARE
  tbl text;
BEGIN
  FOR tbl IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Allow anon all" ON public.%I;', tbl);
    EXECUTE format('CREATE POLICY "Allow anon all" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);', tbl);
  END LOOP;
END $$;

-- ============================================================================
-- REALTIME REPLICATION
-- ============================================================================
DO $$
BEGIN
  EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.team_attendance, public.tasks, public.projects, public.team_employees, public.team_chat_messages, public.user_presence, public.crm_leads, public.finance_expenses';
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;
