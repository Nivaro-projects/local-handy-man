import type { CommissionRule } from '../lib/jobRules';
import { isSupabaseConfigured, supabase } from './supabase';

export interface SavedRule extends CommissionRule {
  id: string;
}

export interface LedgerRow {
  id: string;
  booking_id: string;
  customer_bill_amount: number;
  commission_amount: number;
  status: 'Due' | 'Collected';
  created_at: string;
  collected_at: string | null;
  technician: { full_name: string; phone: string } | null;
}

/** Commission rates and records. The database lets only admins change either. */
export const commissionService = {
  async rules(): Promise<SavedRule[]> {
    if (!isSupabaseConfigured()) return [];
    const { data, error } = await supabase
      .from('commission_settings')
      .select('id, service_name, config_type, rate, fixed_fee');
    if (error) throw new Error('We could not load the commission rates.');
    return data.map((r) => ({ ...r, rate: Number(r.rate), fixed_fee: Number(r.fixed_fee) }));
  },

  async saveRule(id: string | null, service: string | null, type: CommissionRule['config_type'], value: number): Promise<void> {
    const row = {
      service_name: service,
      config_type: type,
      rate: type === 'percentage' ? value : 0,
      fixed_fee: type === 'fixed' ? value : 0,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = id
      ? await supabase.from('commission_settings').update(row).eq('id', id).select('id')
      : await supabase.from('commission_settings').insert(row).select('id');
    if (error || !data.length) throw new Error('The rate was not saved. Refresh and try again.');
  },

  async removeRule(id: string): Promise<void> {
    const { data, error } = await supabase.from('commission_settings').delete().eq('id', id).select('id');
    if (error || !data.length) throw new Error('The rate was not removed. Refresh and try again.');
  },

  async ledger(): Promise<LedgerRow[]> {
    if (!isSupabaseConfigured()) return [];
    const { data, error } = await supabase
      .from('commissions')
      .select('id, booking_id, customer_bill_amount, commission_amount, status, created_at, collected_at, technician:technicians(full_name, phone)')
      .order('created_at', { ascending: false })
      .limit(1000);
    if (error) throw new Error('We could not load the commission records.');
    return data.map((r) => ({
      ...r,
      customer_bill_amount: Number(r.customer_bill_amount),
      commission_amount: Number(r.commission_amount),
    })) as unknown as LedgerRow[];
  },

  async collect(id: string): Promise<void> {
    const { data, error } = await supabase
      .from('commissions')
      .update({ status: 'Collected', collected_at: new Date().toISOString() })
      .eq('id', id)
      .eq('status', 'Due')
      .select('id');
    if (error || !data.length) throw new Error('This was not marked as collected. Refresh and try again.');
  },
};
