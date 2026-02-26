/**
 * Knowledge Base Client
 * Persistent research storage for Clawd Agent Swarm
 */

const { createClient } = require('@supabase/supabase-js');

class KnowledgeBase {
  constructor() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
    
    if (!url || !key) {
      throw new Error('SUPABASE_URL and SUPABASE_KEY required');
    }
    
    this.supabase = createClient(url, key);
  }

  // ============== COMPANIES ==============
  
  async getCompany(identifier) {
    // Try by ID first, then by name
    let query = this.supabase
      .from('kb_companies')
      .select('*');
      
    if (identifier.includes('-')) {
      query = query.eq('id', identifier);
    } else {
      query = query.ilike('name', `%${identifier}%`);
    }
    
    const { data, error } = await query.single();
    if (error && error.code !== 'PGRST116') throw error;
    return data;
  }

  async upsertCompany(data) {
    const { name, ...rest } = data;
    
    const { data: existing } = await this.supabase
      .from('kb_companies')
      .select('id')
      .ilike('name', name)
      .single();
    
    if (existing) {
      // Update
      const { data: updated, error } = await this.supabase
        .from('kb_companies')
        .update({ ...rest, updated_at: new Date() })
        .eq('id', existing.id)
        .select()
        .single();
      
      if (error) throw error;
      return updated;
    } else {
      // Insert
      const { data: inserted, error } = await this.supabase
        .from('kb_companies')
        .insert({ name, ...rest })
        .select()
        .single();
      
      if (error) throw error;
      return inserted;
    }
  }

  async getStaleCompanies(options = {}) {
    const { olderThanDays = 30, withActiveDeals = false } = options;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - olderThanDays);
    
    let query = this.supabase
      .from('kb_companies')
      .select('*')
      .lt('last_researched', cutoff.toISOString());
    
    if (withActiveDeals) {
      query = query.not('hubspot_id', 'is', null);
    }
    
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  isStale(company) {
    if (!company.last_researched) return true;
    
    const ttl = company.ttl_days || 90;
    const last = new Date(company.last_researched);
    const stale = new Date();
    stale.setDate(stale.getDate() - ttl);
    
    return last < stale;
  }

  // ============== CONTACTS ==============

  async getContact(identifier) {
    let query = this.supabase.from('kb_contacts').select('*, company:kb_companies(*)');
    
    if (identifier.includes('@')) {
      query = query.eq('email', identifier);
    } else if (identifier.includes('-')) {
      query = query.eq('id', identifier);
    } else {
      query = query.ilike('name', `%${identifier}%`);
    }
    
    const { data, error } = await query.single();
    if (error && error.code !== 'PGRST116') throw error;
    return data;
  }

  async upsertContact(data) {
    const { name, email, ...rest } = data;
    
    const { data: existing } = await this.supabase
      .from('kb_contacts')
      .select('id')
      .eq('email', email)
      .single();
    
    if (existing) {
      const { data: updated, error } = await this.supabase
        .from('kb_contacts')
        .update({ name, ...rest, updated_at: new Date() })
        .eq('id', existing.id)
        .select()
        .single();
      
      if (error) throw error;
      return updated;
    } else {
      const { data: inserted, error } = await this.supabase
        .from('kb_contacts')
        .insert({ name, email, ...rest })
        .select()
        .single();
      
      if (error) throw error;
      return inserted;
    }
  }

  async getContactsByCompany(companyId) {
    const { data, error } = await this.supabase
      .from('kb_contacts')
      .select('*')
      .eq('company_id', companyId);
    
    if (error) throw error;
    return data || [];
  }

  // ============== MEETINGS ==============

  async logMeeting(data) {
    const { data: inserted, error } = await this.supabase
      .from('kb_meetings')
      .insert(data)
      .select()
      .single();
    
    if (error) throw error;
    return inserted;
  }

  async getMeetings(filters = {}) {
    let query = this.supabase
      .from('kb_meetings')
      .select('*, company:kb_companies(name)')
      .order('meeting_date', { ascending: false });
    
    if (filters.companyId) {
      query = query.eq('company_id', filters.companyId);
    }
    if (filters.dealId) {
      query = query.eq('deal_id', filters.dealId);
    }
    if (filters.limit) {
      query = query.limit(filters.limit);
    }
    
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  async getLastMeeting(companyId) {
    const { data, error } = await this.supabase
      .from('kb_meetings')
      .select('*')
      .eq('company_id', companyId)
      .order('meeting_date', { ascending: false })
      .limit(1)
      .single();
    
    if (error && error.code !== 'PGRST116') throw error;
    return data;
  }

  // ============== BATTLE CARD CONTEXT ==============

  async getBattleCardContext(companyName) {
    const company = await this.getCompany(companyName);
    if (!company) return null;
    
    const [contacts, meetings, stale] = await Promise.all([
      this.getContactsByCompany(company.id),
      this.getMeetings({ companyId: company.id, limit: 3 }),
      this.isStale(company)
    ]);
    
    return {
      company,
      contacts,
      recentMeetings: meetings,
      researchStale: stale,
      daysSinceResearch: company.last_researched 
        ? Math.floor((Date.now() - new Date(company.last_researched)) / (1000 * 60 * 60 * 24))
        : null
    };
  }

  // ============== SEARCH ==============

  async searchAll(query) {
    // Search companies
    const { data: companies } = await this.supabase
      .from('kb_companies')
      .select('*')
      .or(`name.ilike.%${query}%,description.ilike.%${query}%`)
      .limit(10);
    
    // Search contacts
    const { data: contacts } = await this.supabase
      .from('kb_contacts')
      .select('*, company:kb_companies(name)')
      .or(`name.ilike.%${query}%,title.ilike.%${query}%`)
      .limit(10);
    
    // Search meetings
    const { data: meetings } = await this.supabase
      .from('kb_meetings')
      .select('*, company:kb_companies(name)')
      .or(`summary.ilike.%${query}%,transcript.ilike.%${query}%`)
      .limit(10);
    
    return {
      companies: companies || [],
      contacts: contacts || [],
      meetings: meetings || []
    };
  }
}

module.exports = KnowledgeBase;

// CLI usage
if (require.main === module) {
  const kb = new KnowledgeBase();
  
  // Test connection
  kb.getCompany('Test').then(() => {
    console.log('✅ Knowledge Base connected');
  }).catch(err => {
    console.error('❌ Connection failed:', err.message);
    process.exit(1);
  });
}
