-- Knowledge Base Schema for Supabase
-- Run this in Supabase SQL Editor

-- Enable RLS (Row Level Security) - recommended for production
-- alter table kb_companies enable row level security;

-- Companies table
CREATE TABLE IF NOT EXISTS kb_companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  domain text,
  hubspot_id text UNIQUE,
  size_range text,
  funding_stage text,
  founded_year int,
  headquarters text,
  description text,
  last_researched timestamptz,
  ttl_days int DEFAULT 90,
  research_cache jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Contacts table
CREATE TABLE IF NOT EXISTS kb_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text UNIQUE,
  title text,
  company_id uuid REFERENCES kb_companies(id) ON DELETE SET NULL,
  hubspot_id text UNIQUE,
  linkedin_url text,
  tenure_months int,
  background text,
  last_researched timestamptz,
  ttl_days int DEFAULT 30,
  notes jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Meetings table
CREATE TABLE IF NOT EXISTS kb_meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES kb_companies(id) ON DELETE SET NULL,
  contact_ids uuid[],
  deal_id text,
  meeting_date date NOT NULL,
  transcript text,
  summary text,
  key_points jsonb DEFAULT '[]',
  action_items jsonb DEFAULT '[]',
  next_meeting_date date,
  created_at timestamptz DEFAULT now()
);

-- Research logs (audit trail)
CREATE TABLE IF NOT EXISTS kb_research_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL CHECK (entity_type IN ('company', 'contact')),
  entity_id uuid NOT NULL,
  query text NOT NULL,
  source text NOT NULL,
  results jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_companies_name ON kb_companies USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_companies_hubspot ON kb_companies(hubspot_id);
CREATE INDEX IF NOT EXISTS idx_companies_last_researched ON kb_companies(last_researched);

CREATE INDEX IF NOT EXISTS idx_contacts_name ON kb_contacts USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_contacts_email ON kb_contacts(email);
CREATE INDEX IF NOT EXISTS idx_contacts_company ON kb_contacts(company_id);

CREATE INDEX IF NOT EXISTS idx_meetings_company ON kb_meetings(company_id);
CREATE INDEX IF NOT EXISTS idx_meetings_date ON kb_meetings(meeting_date DESC);
CREATE INDEX IF NOT EXISTS idx_meetings_deal ON kb_meetings(deal_id);

-- Function to auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers
DROP TRIGGER IF EXISTS update_kb_companies_updated_at ON kb_companies;
CREATE TRIGGER update_kb_companies_updated_at
  BEFORE UPDATE ON kb_companies
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_kb_contacts_updated_at ON kb_contacts;
CREATE TRIGGER update_kb_contacts_updated_at
  BEFORE UPDATE ON kb_contacts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
