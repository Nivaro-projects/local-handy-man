import type { BookingRecord, PaymentMethod, TechnicianRecord } from '../types';
import { jobError, type CommissionRule } from '../lib/jobRules';
import { bookingService } from './bookingService';
import { isSupabaseConfigured, supabase } from './supabase';

/** An open job, without the customer's name, number or address. Those arrive once it is accepted. */
export interface JobOffer {
  id: string;
  service_category: string;
  neighborhood: string;
  description: string;
  preferred_date: string;
  time_slot: BookingRecord['timeSlot'];
  created_at: string;
}

export interface JobMoney {
  id: string;
  booking_id: string;
  customer_bill_amount: number;
  commission_amount: number;
  technician_payout_amount: number;
  status: 'Due' | 'Collected';
  created_at: string;
}

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    console.error(`${name} failed:`, error.code, error.message);
    throw new Error(jobError(error.message));
  }
  return data as T;
}

const isLive = (tech: TechnicianRecord) => isSupabaseConfigured() && !tech.isDemo;

export const jobService = {
  isLive,

  offers: async (tech: TechnicianRecord) => (isLive(tech) ? ((await call<JobOffer[]>('open_jobs')) ?? []) : []),

  accept: (id: string) => call<string>('claim_job', { p_booking_id: id }),

  async release(tech: TechnicianRecord, id: string, reason: string) {
    if (isLive(tech)) await call('release_job', { p_booking_id: id, p_reason: reason });
    else await bookingService.reportUnableToAttend(id, reason, tech.id);
  },

  /** A job given out before technicians accepted their own still needs accepting first. */
  async sendPrice(tech: TechnicianRecord, job: BookingRecord, amount: number) {
    if (job.status === 'Assigned') await bookingService.acceptJob(job.id, tech.id);
    await bookingService.sendPrice(job.id, amount);
  },

  async startTravel(tech: TechnicianRecord, job: BookingRecord, minutes: number) {
    if (job.status === 'Assigned') await bookingService.acceptJob(job.id, tech.id);
    await bookingService.startTravel(job.id, minutes);
  },

  arrive: (id: string) => bookingService.markArrived(id),

  async complete(tech: TechnicianRecord, id: string, amount: number, method: PaymentMethod) {
    if (isLive(tech)) await call('complete_job', { p_booking_id: id, p_amount: amount, p_method: method });
    else await bookingService.completeJob(id, amount, method, tech.id);
  },

  async money(tech: TechnicianRecord): Promise<{ jobs: JobMoney[]; rules: CommissionRule[] }> {
    if (!isLive(tech)) return { jobs: [], rules: [] };
    const [jobs, rules] = await Promise.all([
      supabase
        .from('commissions')
        .select('id, booking_id, customer_bill_amount, commission_amount, technician_payout_amount, status, created_at')
        .eq('technician_id', tech.id)
        .order('created_at', { ascending: false })
        .limit(500),
      supabase.from('commission_settings').select('service_name, config_type, rate, fixed_fee'),
    ]);
    if (jobs.error || rules.error) throw new Error('We could not load your earnings.');
    const n = Number;
    return {
      jobs: jobs.data.map((j) => ({
        ...j,
        customer_bill_amount: n(j.customer_bill_amount),
        commission_amount: n(j.commission_amount),
        technician_payout_amount: n(j.technician_payout_amount),
      })) as JobMoney[],
      rules: rules.data as CommissionRule[],
    };
  },
};
