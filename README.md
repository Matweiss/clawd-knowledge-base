# Clawd Knowledge Base

Persistent research memory for Research Agent. Never lose intel on prospects.

## Features

- **Company Profiles** — Size, funding, news, research cache
- **Contact Intel** — Roles, tenure, background, notes
- **Meeting History** — Transcripts, summaries, action items
- **Stale Detection** — Auto-flag outdated research
- **Full-Text Search** — Find anything instantly

## Quick Start

```bash
cd /root/.openclaw/workspace
git clone https://github.com/Matweiss/clawd-knowledge-base.git
cd clawd-knowledge-base
npm install
```

### 1. Setup Database

Run `schema.sql` in Supabase SQL Editor.

### 2. Environment Variables

```bash
export SUPABASE_URL="https://nmhbmgtyqutbztdafzjl.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"
```

### 3. Test Connection

```bash
node index.js
```

## Usage

### Basic Operations

```javascript
const KnowledgeBase = require('./index.js');
const kb = new KnowledgeBase();

// Save company research
await kb.upsertCompany({
  name: 'Broken Yolk Cafe',
  size_range: '51-200 employees',
  funding_stage: 'Private',
  research_cache: { /* SearXNG results */ },
  last_researched: new Date()
});

// Get with context
const context = await kb.getBattleCardContext('Broken Yolk Cafe');
// Returns: { company, contacts, recentMeetings, researchStale }

// Check staleness
if (kb.isStale(context.company)) {
  console.log('Research needs refresh!');
}

// Find stale companies
const stale = await kb.getStaleCompanies({
  olderThanDays: 30,
  withActiveDeals: true
});

// Search everything
const results = await kb.searchAll('hiring');
```

### Research Agent Integration

```javascript
// In Research Agent SOUL.md workflow
const KB = require('clawd-knowledge-base');
const SearXNG = require('clawd-searxng/searxng-client.js');

async function researchCompany(name) {
  // 1. Check KB first
  let company = await KB.getCompany(name);
  
  // 2. If missing or stale, research
  if (!company || KB.isStale(company)) {
    const fresh = await SearXNG.search(`${name} news`, { timeRange: 'month' });
    company = await KB.upsertCompany({
      name,
      research_cache: fresh,
      last_researched: new Date()
    });
  }
  
  // 3. Return enriched data
  return KB.getBattleCardContext(name);
}
```

## Data Model

| Table | Purpose | TTL |
|-------|---------|-----|
| `kb_companies` | Company profiles | 90 days |
| `kb_contacts` | People/executives | 30 days |
| `kb_meetings` | Call notes, transcripts | Never |
| `kb_research_logs` | Audit trail | Never |

## API Reference

### Companies
- `getCompany(nameOrId)` — Fetch by name or ID
- `upsertCompany(data)` — Create or update
- `getStaleCompanies(options)` — Find outdated research
- `isStale(company)` — Check if needs refresh

### Contacts
- `getContact(name/email/id)` — Find person
- `upsertContact(data)` — Save contact
- `getContactsByCompany(companyId)` — List company contacts

### Meetings
- `logMeeting(data)` — Save meeting notes
- `getMeetings(filters)` — Query history
- `getLastMeeting(companyId)` — Most recent meeting

### Search
- `searchAll(query)` — Full-text across all tables
- `getBattleCardContext(companyName)` — Complete research package

---
*Part of Clawd Tier 2: Knowledge Infrastructure*
