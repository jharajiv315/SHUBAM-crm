-- Normalized 3NF/BCNF schema for Subhak Real Estate CRM
-- Includes Groups A, B, C, D, F + audit_logs + Phase 1 simulation tables (message_templates, demo_messages).
-- Composite (company_id, id) foreign keys prevent cross-tenant reference anomalies.

-- ============================================================================
-- Group A — Tenancy & Users
-- ============================================================================

CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  logo_url TEXT,
  contact_email TEXT,
  address TEXT,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  currency TEXT NOT NULL DEFAULT 'INR',
  lead_sources TEXT[] NOT NULL DEFAULT ARRAY['Website', 'Referral', 'Walk-in', 'WhatsApp', 'Employee', 'Other'],
  daily_campaign_cap INT NOT NULL DEFAULT 500 CHECK (daily_campaign_cap > 0),
  daily_warning_threshold INT NOT NULL DEFAULT 450 CHECK (daily_warning_threshold >= 0 AND daily_warning_threshold <= daily_campaign_cap),
  first_response_sla_min INT NOT NULL DEFAULT 60 CHECK (first_response_sla_min > 0),
  round_robin_enabled BOOLEAN NOT NULL DEFAULT false,
  round_robin_last_user_id UUID,
  employee_drafts_enabled BOOLEAN NOT NULL DEFAULT true,
  reminders_enabled BOOLEAN NOT NULL DEFAULT true,
  whatsapp_connected BOOLEAN NOT NULL DEFAULT false,
  whatsapp_last_sync TIMESTAMPTZ,
  ai_enabled BOOLEAN NOT NULL DEFAULT true,
  ai_greeting TEXT NOT NULL DEFAULT 'Hello! Which location are you considering?',
  ai_collect_prefs TEXT,
  ai_escalation_prefs TEXT,
  matching_weights JSONB NOT NULL DEFAULT '[30,25,15,10,10,10]'::jsonb
    CHECK (jsonb_typeof(matching_weights) = 'array' AND jsonb_array_length(matching_weights) = 6),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  auth_user_id UUID UNIQUE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'EMPLOYEE' CHECK (role IN ('ADMIN', 'EMPLOYEE')),
  password_hash TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users (lower(email));
CREATE INDEX IF NOT EXISTS users_company_role_idx ON users (company_id, role, active);

DO $$ BEGIN
  ALTER TABLE companies
    ADD CONSTRAINT companies_round_robin_last_user_fkey
    FOREIGN KEY (round_robin_last_user_id) REFERENCES users(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS user_permissions (
  user_id UUID PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  can_view_unassigned_leads BOOLEAN NOT NULL DEFAULT false,
  can_manage_properties BOOLEAN NOT NULL DEFAULT false,
  can_create_campaigns BOOLEAN NOT NULL DEFAULT true,
  can_export_reports BOOLEAN NOT NULL DEFAULT false,
  can_take_over_ai BOOLEAN NOT NULL DEFAULT true,
  updated_by_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, user_id) REFERENCES users(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, updated_by_id) REFERENCES users(company_id, id) ON DELETE SET NULL
);

-- ============================================================================
-- Group B — Leads, Imports & Timeline
-- ============================================================================

CREATE TABLE IF NOT EXISTS customer_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  uploaded_by_id UUID,
  file_name TEXT NOT NULL,
  column_mapping JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_rows INT NOT NULL CHECK (total_rows >= 0),
  inserted_count INT NOT NULL DEFAULT 0 CHECK (inserted_count >= 0),
  duplicate_count INT NOT NULL DEFAULT 0 CHECK (duplicate_count >= 0),
  failed_count INT NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED', 'FAILED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, uploaded_by_id) REFERENCES users(company_id, id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  owner_id UUID,
  import_id UUID,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  budget BIGINT NOT NULL DEFAULT 0 CHECK (budget >= 0),
  preferred_location TEXT,
  bhk SMALLINT CHECK (bhk IS NULL OR bhk >= 0),
  property_type TEXT CHECK (property_type IS NULL OR property_type IN ('APARTMENT', 'VILLA', 'PLOT', 'OFFICE')),
  possession_pref TEXT CHECK (possession_pref IS NULL OR possession_pref IN ('READY', 'UNDER_CONSTRUCTION')),
  intent TEXT NOT NULL DEFAULT 'BUY' CHECK (intent IN ('BUY', 'RENT')),
  amenities TEXT[] NOT NULL DEFAULT '{}'::text[],
  lead_source TEXT NOT NULL DEFAULT 'Other',
  stage TEXT NOT NULL DEFAULT 'NEW' CHECK (stage IN ('NEW', 'CONTACTED', 'INTERESTED', 'SITE_VISIT', 'NEGOTIATION', 'CONVERTED', 'LOST', 'NOT_INTERESTED')),
  priority TEXT NOT NULL DEFAULT 'WARM' CHECK (priority IN ('HOT', 'WARM', 'COLD')),
  priority_score SMALLINT NOT NULL DEFAULT 0 CHECK (priority_score BETWEEN 0 AND 100),
  loss_reason TEXT,
  notes TEXT,
  human_handling BOOLEAN NOT NULL DEFAULT false,
  consent_status TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (consent_status IN ('OPTED_IN', 'OPTED_OUT', 'UNKNOWN')),
  consent_source TEXT,
  consent_recorded_at TIMESTAMPTZ,
  opted_out_at TIMESTAMPTZ,
  first_enquiry_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  first_response_at TIMESTAMPTZ,
  last_interaction_at TIMESTAMPTZ,
  archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, phone),
  CHECK (stage <> 'LOST' OR loss_reason IS NOT NULL),
  CHECK (consent_status <> 'OPTED_OUT' OR opted_out_at IS NOT NULL),
  FOREIGN KEY (company_id, owner_id) REFERENCES users(company_id, id) ON DELETE SET NULL,
  FOREIGN KEY (company_id, import_id) REFERENCES customer_imports(company_id, id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS customers_owner_idx ON customers (company_id, owner_id, archived);
CREATE INDEX IF NOT EXISTS customers_stage_idx ON customers (company_id, stage);
CREATE INDEX IF NOT EXISTS customers_location_idx ON customers (company_id, preferred_location);

CREATE TABLE IF NOT EXISTS lead_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL,
  from_user_id UUID,
  to_user_id UUID,
  assigned_by_id UUID,
  method TEXT NOT NULL DEFAULT 'MANUAL' CHECK (method IN ('MANUAL', 'ROUND_ROBIN', 'IMPORT')),
  reason TEXT,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, customer_id) REFERENCES customers(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, from_user_id) REFERENCES users(company_id, id) ON DELETE SET NULL,
  FOREIGN KEY (company_id, to_user_id) REFERENCES users(company_id, id) ON DELETE SET NULL,
  FOREIGN KEY (company_id, assigned_by_id) REFERENCES users(company_id, id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS lead_assignments_customer_idx ON lead_assignments (customer_id, assigned_at DESC);

CREATE TABLE IF NOT EXISTS customer_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL,
  author_id UUID,
  type TEXT NOT NULL CHECK (type IN ('NOTE', 'CALL', 'STAGE_CHANGE', 'CONSENT_CHANGE', 'AI_PREVIEW', 'SYSTEM')),
  summary TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, customer_id) REFERENCES customers(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, author_id) REFERENCES users(company_id, id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS customer_activities_timeline_idx ON customer_activities (customer_id, created_at DESC);

-- ============================================================================
-- Group C — Properties & Sharing
-- ============================================================================

CREATE TABLE IF NOT EXISTS properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  price BIGINT NOT NULL CHECK (price > 0),
  bhk SMALLINT NOT NULL CHECK (bhk > 0),
  property_type TEXT NOT NULL CHECK (property_type IN ('APARTMENT', 'VILLA', 'PLOT', 'OFFICE')),
  intent TEXT NOT NULL DEFAULT 'BUY' CHECK (intent IN ('BUY', 'RENT')),
  possession TEXT NOT NULL CHECK (possession IN ('READY', 'UNDER_CONSTRUCTION')),
  availability TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (availability IN ('AVAILABLE', 'RESERVED', 'SOLD', 'ARCHIVED')),
  amenities TEXT[] NOT NULL DEFAULT '{}'::text[],
  description TEXT,
  created_by_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, created_by_id) REFERENCES users(company_id, id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS properties_search_idx ON properties (company_id, availability, location);
CREATE INDEX IF NOT EXISTS properties_price_idx ON properties (company_id, price);

CREATE TABLE IF NOT EXISTS property_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  property_id UUID NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('IMAGE', 'VIDEO', 'BROCHURE')),
  title TEXT,
  storage_bucket TEXT NOT NULL DEFAULT 'subhak-private',
  storage_key TEXT NOT NULL,
  url TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INT NOT NULL CHECK (size_bytes > 0),
  sort_order INT NOT NULL DEFAULT 0,
  is_cover BOOLEAN NOT NULL DEFAULT false,
  uploaded_by_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, property_id) REFERENCES properties(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, uploaded_by_id) REFERENCES users(company_id, id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS property_media_prop_idx ON property_media (property_id, sort_order);

CREATE TABLE IF NOT EXISTS property_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL,
  property_id UUID NOT NULL,
  shared_by_id UUID,
  message_id UUID,
  channel TEXT NOT NULL DEFAULT 'MANUAL' CHECK (channel IN ('MANUAL', 'WHATSAPP', 'AI')),
  shared_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, customer_id) REFERENCES customers(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, property_id) REFERENCES properties(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, shared_by_id) REFERENCES users(company_id, id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS property_shares_customer_idx ON property_shares (customer_id, shared_at DESC);

-- ============================================================================
-- Group D — Site Visits & Follow-ups
-- ============================================================================

CREATE TABLE IF NOT EXISTS site_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL,
  property_id UUID NOT NULL,
  assigned_to_id UUID,
  created_by_id UUID,
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED')),
  notes TEXT,
  feedback TEXT,
  confirmation_sent_at TIMESTAMPTZ,
  reminder_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, customer_id) REFERENCES customers(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, property_id) REFERENCES properties(company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, assigned_to_id) REFERENCES users(company_id, id) ON DELETE SET NULL,
  FOREIGN KEY (company_id, created_by_id) REFERENCES users(company_id, id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS site_visits_no_conflict_idx
  ON site_visits (company_id, assigned_to_id, scheduled_at)
  WHERE status = 'SCHEDULED' AND assigned_to_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL,
  assigned_to_id UUID,
  created_by_id UUID,
  source_visit_id UUID,
  kind TEXT NOT NULL DEFAULT 'GENERAL' CHECK (kind IN ('NEW_ENQUIRY', 'NO_RESPONSE', 'POST_VISIT', 'NEGOTIATION', 'REACTIVATION', 'GENERAL')),
  title TEXT NOT NULL,
  notes TEXT,
  due_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'COMPLETED', 'MISSED', 'CANCELLED')),
  completed_at TIMESTAMPTZ,
  reminder_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, customer_id) REFERENCES customers(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, assigned_to_id) REFERENCES users(company_id, id) ON DELETE SET NULL,
  FOREIGN KEY (company_id, created_by_id) REFERENCES users(company_id, id) ON DELETE SET NULL,
  FOREIGN KEY (company_id, source_visit_id) REFERENCES site_visits(company_id, id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS follow_ups_due_idx ON follow_ups (company_id, status, due_at);
CREATE INDEX IF NOT EXISTS follow_ups_assignee_idx ON follow_ups (assigned_to_id, status, due_at);

-- ============================================================================
-- Phase 1 Local Communication Simulation Tables (Extended in Phase 2)
-- ============================================================================

CREATE TABLE IF NOT EXISTS message_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'MARKETING' CHECK (category IN ('MARKETING', 'UTILITY')),
  language TEXT NOT NULL DEFAULT 'English',
  header TEXT,
  body TEXT NOT NULL,
  footer TEXT,
  status TEXT NOT NULL DEFAULT 'Demo approved',
  created_by_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, created_by_id) REFERENCES users(company_id, id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS demo_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL,
  author_id UUID,
  direction TEXT NOT NULL DEFAULT 'OUTBOUND' CHECK (direction IN ('INBOUND', 'OUTBOUND')),
  body TEXT NOT NULL,
  attachment JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, customer_id) REFERENCES customers(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, author_id) REFERENCES users(company_id, id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS demo_messages_customer_idx ON demo_messages (customer_id, created_at DESC);

-- ============================================================================
-- Group F — Campaigns, Usage, Notifications & Audit Logs
-- ============================================================================

CREATE TABLE IF NOT EXISTS campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  created_by_id UUID,
  approved_by_id UUID,
  template_id UUID,
  property_id UUID,
  name TEXT NOT NULL,
  location_filter TEXT,
  audience_filters JSONB NOT NULL DEFAULT '{}'::jsonb,
  media_url TEXT,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SCHEDULED', 'RUNNING', 'PAUSED', 'COMPLETED', 'CANCELLED', 'FAILED')),
  eligible_count INT NOT NULL DEFAULT 0 CHECK (eligible_count >= 0),
  excluded_count INT NOT NULL DEFAULT 0 CHECK (excluded_count >= 0),
  queued_count INT NOT NULL DEFAULT 0 CHECK (queued_count >= 0),
  sent_count INT NOT NULL DEFAULT 0 CHECK (sent_count >= 0),
  delivered_count INT NOT NULL DEFAULT 0 CHECK (delivered_count >= 0),
  read_count INT NOT NULL DEFAULT 0 CHECK (read_count >= 0),
  failed_count INT NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  replied_count INT NOT NULL DEFAULT 0 CHECK (replied_count >= 0),
  scheduled_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, created_by_id) REFERENCES users(company_id, id) ON DELETE SET NULL,
  FOREIGN KEY (company_id, approved_by_id) REFERENCES users(company_id, id) ON DELETE SET NULL,
  FOREIGN KEY (company_id, template_id) REFERENCES message_templates(company_id, id) ON DELETE SET NULL,
  FOREIGN KEY (company_id, property_id) REFERENCES properties(company_id, id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS campaign_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL,
  customer_id UUID NOT NULL,
  message_id UUID,
  status TEXT NOT NULL DEFAULT 'ELIGIBLE' CHECK (status IN ('ELIGIBLE', 'EXCLUDED', 'QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'REPLIED')),
  exclusion_reason TEXT CHECK (exclusion_reason IS NULL OR exclusion_reason IN ('NO_CONSENT', 'OPTED_OUT', 'OUT_OF_SCOPE', 'DUPLICATE', 'CAP_REACHED')),
  resolved_vars JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message TEXT,
  replied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, customer_id),
  FOREIGN KEY (company_id, campaign_id) REFERENCES campaigns(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, customer_id) REFERENCES customers(company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS campaign_recipients_status_idx ON campaign_recipients (campaign_id, status);

CREATE TABLE IF NOT EXISTS daily_message_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  usage_date DATE NOT NULL,
  category TEXT NOT NULL DEFAULT 'MARKETING' CHECK (category IN ('MARKETING', 'UTILITY', 'AUTHENTICATION', 'SERVICE')),
  sent_count INT NOT NULL DEFAULT 0 CHECK (sent_count >= 0),
  delivered_count INT NOT NULL DEFAULT 0 CHECK (delivered_count >= 0),
  failed_count INT NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  estimated_cost_inr NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (estimated_cost_inr >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, usage_date, category)
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  entity_type TEXT,
  entity_id UUID,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, user_id) REFERENCES users(company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS notifications_unread_idx ON notifications (user_id, read_at, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  actor_id UUID,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, actor_id) REFERENCES users(company_id, id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS audit_logs_company_idx ON audit_logs (company_id, created_at DESC);

-- ============================================================================
-- Triggers & Supabase Row Level Security
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'companies','users','user_permissions','customers','properties',
    'site_visits','follow_ups','message_templates','campaigns',
    'campaign_recipients','daily_message_usage'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', tbl, tbl);
  END LOOP;
END $$;

ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE property_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE property_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE demo_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_message_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
