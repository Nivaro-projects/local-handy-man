import { POLICY_VERSION } from '../lib/pageMeta';
import { isOpenService } from './serviceCatalog';
import { 
  BookingFormData, 
  BookingRecord, 
  BookingStatus, 
  Neighborhood, 
  CustomerInvoice,
  ServiceCategory, 
  TimeSlot,
  CommissionConfig,
  CommissionRecord,
  MarketplaceFinancialSummary,
  PaymentMethod
} from '../types';
import { paymentService } from './paymentService';
import { supabase, isSupabaseConfigured } from './supabase';
import { makeReferenceId } from '../lib/referenceId';
import { jobError } from '../lib/jobRules';
import { VISIT_CHARGE } from '../lib/price';

const isValidUuid = (id: unknown): boolean =>
  typeof id === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

/** The price and travel columns of one bookings row. */
export const jobStepsFrom = (row: Record<string, unknown>) => ({
  quoteAmount: Number(row.quote_amount) || undefined,
  approvedAmount: Number(row.approved_amount) || undefined,
  visitCharge: Number(row.visit_charge) || undefined,
  travelStartedAt: (row.travel_started_at as string) || undefined,
  travelMinutes: Number(row.travel_minutes) || undefined,
  arrivedAt: (row.arrived_at as string) || undefined,
});

export type BookingChangeListener = (bookings: BookingRecord[]) => void;

export interface BookingStats {
  total: number;
  newCount: number;
  inProgress: number;
  completed: number;
  commissionCollected: number;
  commissionDue: number;
  estimatedCommission: number;
  totalCustomerBills: number;
  totalTechnicianPayouts: number;
  avgRating: string;
  ratingCount: number;
}

const STORAGE_KEY = 'lh_bookings_data';
const COMMISSIONS_KEY = 'lh_commissions_data';
const COMMISSION_CONFIG_KEY = 'lh_commission_config';

const getStorageItem = (key: string): string | null => {
  try {
    return localStorage.getItem(key) || sessionStorage.getItem(key);
  } catch {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }
};

const setStorageItem = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {}
  try {
    sessionStorage.setItem(key, value);
  } catch {}
};

const removeStorageItem = (key: string): void => {
  try {
    localStorage.removeItem(key);
  } catch {}
  try {
    sessionStorage.removeItem(key);
  } catch {}
};

/**
 * Booking, Commission & Dispatch Service
 * 
 * - Persists within localStorage + sessionStorage so cross-route
 *   navigation and tab refreshes work smoothly.
 * - Starts at ZERO initially.
 * - Separates Customer Bills, Technician Payouts, and Marketplace Commission.
 * - Configurable commission rates (percentage or fixed).
 * - Distinguishes between Commission Due (uncollected) and Commission Collected.
 * - Prevents duplicate commission calculation.
 */
class BookingService {
  private bookings: BookingRecord[] = [];
  private commissions: CommissionRecord[] = [];
  private commissionConfig: CommissionConfig = {
    type: 'percentage',
    rate: 10, // Default: 10% marketplace fee
    updatedAt: new Date().toISOString(),
    updatedBy: 'Default Policy',
  };
  private listeners: Set<BookingChangeListener> = new Set();
  private simulateFailure: boolean = false;

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage(): void {
    try {
      const bData = getStorageItem(STORAGE_KEY);
      this.bookings = bData ? JSON.parse(bData) : [];

      const cData = getStorageItem(COMMISSIONS_KEY);
      this.commissions = cData ? JSON.parse(cData) : [];

      const cfgData = getStorageItem(COMMISSION_CONFIG_KEY);
      if (cfgData) {
        this.commissionConfig = JSON.parse(cfgData);
      }
    } catch (e) {
      console.warn('Error reading booking/commission data from storage:', e);
      this.bookings = [];
      this.commissions = [];
    }
  }

  private saveToStorage(): void {
    try {
      setStorageItem(STORAGE_KEY, JSON.stringify(this.bookings));
      setStorageItem(COMMISSIONS_KEY, JSON.stringify(this.commissions));
      setStorageItem(COMMISSION_CONFIG_KEY, JSON.stringify(this.commissionConfig));
    } catch (e) {
      console.warn('Error saving booking/commission data to storage:', e);
    }
  }

  /**
   * Subscribe to real-time changes in the booking store
   */
  public subscribe(listener: BookingChangeListener): () => void {
    this.listeners.add(listener);
    try {
      listener(this.getAllSessionBookings());
    } catch (e) {
      console.error('Error firing initial booking subscriber:', e);
    }

    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    this.saveToStorage();
    const snapshot = this.getAllSessionBookings();
    this.listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch (e) {
        console.error('Error notifying booking subscriber:', e);
      }
    });
  }

  public setSimulateFailure(value: boolean) {
    this.simulateFailure = value;
  }

  public getSimulateFailure(): boolean {
    return this.simulateFailure;
  }

  /**
   * Drops bookings cached in this browser (names, phones, addresses). The database
   * keeps them. Commission records exist only in this browser, so they stay.
   */
  public clearCachedBookings(): void {
    this.bookings = [];
    this.notifyListeners();
  }

  /**
   * Reset store back to zero
   */
  public resetToZero(): void {
    this.bookings = [];
    this.commissions = [];
    this.commissionConfig = {
      type: 'percentage',
      rate: 10,
      updatedAt: new Date().toISOString(),
      updatedBy: 'Default Policy',
    };
    removeStorageItem(STORAGE_KEY);
    removeStorageItem(COMMISSIONS_KEY);
    removeStorageItem(COMMISSION_CONFIG_KEY);
    paymentService.resetToZero();
    this.notifyListeners();
  }

  /**
   * Creates a new booking with validation, remote Supabase persistence, and simulated network latency
   */
  public async createBooking(
    data: BookingFormData, 
    customerId?: string,
    customerDisplayId?: string
  ): Promise<BookingRecord> {
    if (!isOpenService(data.serviceCategory)) {
      throw new Error(
        `${data.serviceCategory || 'This service'} is not open for booking right now. Choose another service.`
      );
    }

    await new Promise((resolve) => setTimeout(resolve, 600));

    if (this.simulateFailure) {
      throw new Error(
        'Simulated network error: Unable to reach dispatch service. Please check your connection and try again.'
      );
    }

    const referenceId = makeReferenceId('LH');
    const nowIso = new Date().toISOString();

    const targetCustomerId = customerId || data.customerId;
    const dbCustomerId = isValidUuid(targetCustomerId) ? targetCustomerId : null;

    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('bookings')
        .insert({
          id: referenceId,
          customer_id: dbCustomerId,
          customer_display_id: customerDisplayId || null,
          full_name: data.fullName.trim(),
          phone: data.phoneNumber.trim(),
          service_category: data.serviceCategory as ServiceCategory,
          neighborhood: data.neighborhood as Neighborhood,
          address: data.address.trim(),
          description: data.description.trim(),
          preferred_date: data.preferredDate.trim(),
          time_slot: data.timeSlot as TimeSlot,
          service_rating: data.serviceRating || 0,
          status: 'New',
          created_at: nowIso,
          consent_version: POLICY_VERSION,
        });

      if (error) {
        // Log the technical detail; show the user a generic message (no raw DB error).
        console.error('Booking insert failed:', error);
        if (/DUPLICATE_BOOKING/.test(error.message)) {
          throw new Error('You sent this request a moment ago. Open My bookings to see it.');
        }
        if (/BOOKING_LIMIT/.test(error.message)) {
          throw new Error('You have made 5 bookings in the last 24 hours. Please try again tomorrow.');
        }
        throw new Error('We could not save your booking. Please try again.');
      }
    }

    const record: BookingRecord = {
      id: referenceId,
      customerId: targetCustomerId || undefined,
      customerDisplayId: customerDisplayId || undefined,
      fullName: data.fullName.trim(),
      phoneNumber: data.phoneNumber.trim(),
      serviceCategory: data.serviceCategory as ServiceCategory,
      neighborhood: data.neighborhood as Neighborhood,
      address: data.address.trim(),
      description: data.description.trim(),
      preferredDate: data.preferredDate.trim(),
      timeSlot: data.timeSlot as TimeSlot,
      serviceRating: data.serviceRating || 5,
      status: 'New',
      createdAt: nowIso,
      statusHistory: [
        {
          status: 'New',
          timestamp: nowIso,
          note: 'Request received and placed in local dispatch queue.',
        },
      ],
    };

    this.bookings.unshift(record);
    this.saveToStorage();
    this.notifyListeners();
    return record;
  }

  /**
   * Fetches real booking records from Supabase database for dispatch management.
   */
  public async fetchFromSupabase(): Promise<BookingRecord[]> {
    if (!isSupabaseConfigured()) {
      return [...this.bookings];
    }

    try {
      const { data, error } = await supabase
        .from('bookings')
        .select('*, technician:technicians(full_name, phone)')
        .order('created_at', { ascending: false });

      if (error) {
        throw new Error(error.message);
      }

      if (data) {
        const remoteList: BookingRecord[] = data.map((row: any) => ({
          id: row.id,
          customerId: row.customer_id || undefined,
          customerDisplayId: row.customer_display_id || undefined,
          fullName: row.full_name,
          phoneNumber: row.phone,
          serviceCategory: row.service_category as ServiceCategory,
          neighborhood: row.neighborhood as Neighborhood,
          address: row.address,
          description: row.description,
          preferredDate: row.preferred_date,
          timeSlot: row.time_slot as TimeSlot,
          serviceRating: row.service_rating || 0,
          status: row.status as BookingStatus,
          assignedTechnicianId: row.assigned_technician_id || undefined,
          assignedTechnicianDisplayId: row.assigned_technician_display_id || undefined,
          assignedTechnicianName: row.technician?.full_name || undefined,
          assignedTechnicianPhone: row.technician?.phone || undefined,
          finalBillAmount: row.final_bill_amount ? Number(row.final_bill_amount) : undefined,
          ...jobStepsFrom(row),
          createdAt: row.created_at,
          statusHistory: [
            {
              status: row.status as BookingStatus,
              timestamp: row.created_at,
              note: `Current Status: ${row.status}`,
            },
          ],
        }));

        const map = new Map<string, BookingRecord>();
        this.bookings.forEach((b) => map.set(b.id, b));
        remoteList.forEach((b) => map.set(b.id, b));
        this.bookings = Array.from(map.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        this.saveToStorage();
        this.notifyListeners();
      }

      return [...this.bookings];
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to query bookings from Supabase.';
      console.warn('BookingService fetchFromSupabase note:', msg);
      throw new Error(msg);
    }
  }

  /**
   * Fetches authentic customer bookings from Supabase with RLS verification,
   * falling back to local session store.
   */
  public async fetchBookingsForCustomer(
    requesterUid: string | null | undefined,
    targetCustomerId: string
  ): Promise<BookingRecord[]> {
    if (!requesterUid) {
      throw new Error('401 Unauthorized: Authentication required to access customer booking records.');
    }
    if (requesterUid !== targetCustomerId) {
      throw new Error('403 Forbidden: Access denied. Cannot view records belonging to another customer.');
    }

    if (!isSupabaseConfigured() || !isValidUuid(targetCustomerId)) {
      return this.getBookingsForCustomer(requesterUid, targetCustomerId);
    }

    try {
      const [{ data, error }, people] = await Promise.all([
        supabase.from('bookings').select('*').eq('customer_id', targetCustomerId).order('created_at', { ascending: false }),
        // Customers cannot read the technicians table. This gives the name, phone and ID for their own bookings.
        supabase.rpc('my_booking_technicians'),
      ]);
      if (people.error) console.warn('Technician names were not loaded:', people.error.message);
      const technicians = new Map<string, { full_name: string; phone: string; display_id: string | null }>(
        (people.data ?? []).map((t: any) => [t.booking_id, t])
      );

      if (error) {
        throw new Error(error.message);
      }

      if (data) {
        // When only the names failed to load, keep the ones already on screen for the same technician.
        const known = new Map(people.error ? this.bookings.map((b) => [`${b.id} ${b.assignedTechnicianId}`, b]) : []);
        const shown = (row: any) => known.get(`${row.id} ${row.assigned_technician_id}`);
        const remoteList: BookingRecord[] = data.map((row: any) => ({
          id: row.id,
          customerId: row.customer_id || undefined,
          customerDisplayId: row.customer_display_id || undefined,
          fullName: row.full_name,
          phoneNumber: row.phone,
          serviceCategory: row.service_category as ServiceCategory,
          neighborhood: row.neighborhood as Neighborhood,
          address: row.address,
          description: row.description,
          preferredDate: row.preferred_date,
          timeSlot: row.time_slot as TimeSlot,
          serviceRating: row.service_rating || 0,
          status: row.status as BookingStatus,
          assignedTechnicianId: row.assigned_technician_id || undefined,
          assignedTechnicianDisplayId: row.assigned_technician_display_id || technicians.get(row.id)?.display_id || shown(row)?.assignedTechnicianDisplayId,
          assignedTechnicianName: technicians.get(row.id)?.full_name || shown(row)?.assignedTechnicianName,
          assignedTechnicianPhone: technicians.get(row.id)?.phone || shown(row)?.assignedTechnicianPhone,
          finalBillAmount: row.final_bill_amount ? Number(row.final_bill_amount) : undefined,
          ...jobStepsFrom(row),
          createdAt: row.created_at,
          statusHistory: [
            {
              status: row.status as BookingStatus,
              timestamp: row.created_at,
              note: `Current Status: ${row.status}`,
            },
          ],
        }));

        const map = new Map<string, BookingRecord>();
        this.bookings.forEach((b) => map.set(b.id, b));
        remoteList.forEach((b) => map.set(b.id, b));
        this.bookings = Array.from(map.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        this.saveToStorage();
        this.notifyListeners();
      }

      return this.getBookingsForCustomer(requesterUid, targetCustomerId);
    } catch (err: unknown) {
      console.warn('BookingService fetchBookingsForCustomer note:', err);
      return this.getBookingsForCustomer(requesterUid, targetCustomerId);
    }
  }

  /**
   * Writes a booking change to Supabase and waits for the result.
   *
   * Throws when the database returns an error, and also when no row changed:
   * row-level security rejects an update by matching zero rows, without an error,
   * so a missing row count is the only sign that the change was not saved.
   * Does nothing when Supabase is not configured (local demo mode).
   */
  private async persistBookingUpdate(
    bookingId: string,
    patch: Record<string, unknown>,
    scope?: { column: string; value: string }
  ): Promise<void> {
    if (!isSupabaseConfigured()) return;

    let query = supabase.from('bookings').update(patch).eq('id', bookingId);
    if (scope) {
      query = query.eq(scope.column, scope.value);
    }
    const { data, error } = await query.select('id');

    if (error) {
      console.error(`Booking update failed for ${bookingId}:`, error);
      throw new Error('We could not save this change. Please refresh and try again.');
    }
    if (!data || data.length === 0) {
      throw new Error(
        `Booking ${bookingId} was not saved. It may not exist, or this account is not allowed to change it.`
      );
    }
  }

  /**
   * Applies a confirmed change to the local copy of a booking and notifies screens.
   * Returns null when this browser has no local copy (the database is still updated).
   */
  private applyLocalChange(
    bookingId: string,
    mutate: (item: BookingRecord) => void
  ): BookingRecord | null {
    const item = this.bookings.find((b) => b.id === bookingId);
    if (!item) return null;
    mutate(item);
    const updated = { ...item };
    this.notifyListeners();
    return updated;
  }

  /**
   * Advance or change the status of a booking.
   * Saves to the database first; the local copy changes only after the save succeeds.
   */
  public async updateBookingStatus(
    id: string,
    newStatus: BookingStatus,
    note?: string,
    _requesterUid?: string
  ): Promise<BookingRecord | null> {
    await this.persistBookingUpdate(id, { status: newStatus });

    return this.applyLocalChange(id, (item) => {
      item.status = newStatus;
      item.statusHistory.push({
        status: newStatus,
        timestamp: new Date().toISOString(),
        note: note || `Status transitioned to ${newStatus}`,
      });
    });
  }

  /**
   * Customer cancels an unassigned service booking ('New' or 'Contacted').
   * Prevents cancelling jobs once assigned or in-progress.
   */
  public async cancelBooking(
    bookingId: string,
    requesterUid: string | null | undefined,
    reason?: string
  ): Promise<BookingRecord | null> {
    if (!requesterUid) {
      throw new Error('401 Unauthorized: Authentication required to cancel a booking.');
    }

    const item = this.bookings.find((b) => b.id === bookingId);
    if (!item) return null;

    if (item.customerId && item.customerId !== requesterUid) {
      throw new Error('403 Forbidden: You can only cancel your own service bookings.');
    }

    if (item.status !== 'New' && item.status !== 'Contacted') {
      throw new Error(
        `Cannot cancel booking in "${item.status}" status. Only pending or unassigned requests can be cancelled directly.`
      );
    }

    await this.persistBookingUpdate(
      bookingId,
      { status: 'Cancelled' },
      { column: 'customer_id', value: requesterUid }
    );

    return this.applyLocalChange(bookingId, (b) => {
      b.status = 'Cancelled';
      b.statusHistory.push({
        status: 'Cancelled',
        timestamp: new Date().toISOString(),
        note: reason ? `Customer cancelled: "${reason}"` : 'Customer cancelled booking request.',
      });
    });
  }

  /**
   * Admin assigns a technician to a booking
   */
  public async assignTechnician(
    bookingId: string,
    technicianId: string,
    technicianName: string,
    technicianPhone?: string,
    _adminUid?: string,
    technicianDisplayId?: string
  ): Promise<BookingRecord | null> {
    if (isSupabaseConfigured()) {
      if (!_adminUid) {
        throw new Error('401 Unauthorized: Sign in as an administrator to assign technicians.');
      }
      if (!isValidUuid(technicianId)) {
        throw new Error(
          `Technician ${technicianDisplayId || technicianId} has no database record, so the job cannot be assigned to them.`
        );
      }
    }

    await this.persistBookingUpdate(bookingId, {
      status: 'Assigned',
      assigned_technician_id: technicianId,
      assigned_technician_display_id: technicianDisplayId || null,
    });

    return this.applyLocalChange(bookingId, (item) => {
      const nowIso = new Date().toISOString();
      item.status = 'Assigned';
      item.assignedTechnicianId = technicianId;
      item.assignedTechnicianName = technicianName;
      item.assignedTechnicianDisplayId = technicianDisplayId;
      if (technicianPhone) {
        item.assignedTechnicianPhone = technicianPhone;
      }
      item.assignedAt = nowIso;
      item.statusHistory.push({
        status: 'Assigned',
        timestamp: nowIso,
        note: `Job assigned to technician ${technicianName} (ID: ${technicianDisplayId || technicianId})`,
      });
    });
  }

  /**
   * Scope for technician writes: only the technician assigned to the booking may change it.
   */
  private technicianScope(technicianId?: string): { column: string; value: string } | undefined {
    return technicianId ? { column: 'assigned_technician_id', value: technicianId } : undefined;
  }

  /**
   * Technician accepts an assigned job
   */
  public async acceptJob(bookingId: string, technicianId?: string): Promise<BookingRecord | null> {
    await this.persistBookingUpdate(bookingId, { status: 'Accepted' }, this.technicianScope(technicianId));

    return this.applyLocalChange(bookingId, (item) => {
      const nowIso = new Date().toISOString();
      item.status = 'Accepted';
      item.acceptedAt = nowIso;
      item.statusHistory.push({
        status: 'Accepted',
        timestamp: nowIso,
        note: `Technician ${item.assignedTechnicianName || ''} accepted the assignment.`,
      });
    });
  }

  /**
   * Technician reports unable to attend
   */
  public async reportUnableToAttend(
    bookingId: string,
    reason: string,
    technicianId?: string
  ): Promise<BookingRecord | null> {
    await this.persistBookingUpdate(
      bookingId,
      {
        status: 'Contacted',
        assigned_technician_id: null,
        assigned_technician_display_id: null,
      },
      this.technicianScope(technicianId)
    );

    return this.applyLocalChange(bookingId, (item) => {
      const prevTechName = item.assignedTechnicianName;
      item.status = 'Contacted';
      item.unableToAttendReason = reason;
      item.travelStartedAt = item.travelMinutes = item.arrivedAt = undefined;
      item.assignedTechnicianId = undefined;
      item.assignedTechnicianName = undefined;
      item.statusHistory.push({
        status: 'Contacted',
        timestamp: new Date().toISOString(),
        note: `Technician ${prevTechName || ''} reported unable to attend: "${reason}". Returned to dispatch queue.`,
      });
    });
  }

  private async jobStep(name: 'send_price' | 'answer_price' | 'start_travel' | 'mark_arrived', args: Record<string, unknown>): Promise<void> {
    if (!isSupabaseConfigured()) return;
    const { error } = await supabase.rpc(name, args);
    if (error) {
      console.error(`${name} failed:`, error.code, error.message);
      throw new Error(jobError(error.message));
    }
  }

  /** Technician leaves for the visit. No location is read. */
  public async startTravel(bookingId: string, minutes: number): Promise<BookingRecord | null> {
    await this.jobStep('start_travel', { p_booking_id: bookingId, p_minutes: minutes });
    return this.applyLocalChange(bookingId, (item) => {
      item.travelStartedAt = new Date().toISOString();
      item.travelMinutes = minutes;
    });
  }

  public async markArrived(bookingId: string): Promise<BookingRecord | null> {
    await this.jobStep('mark_arrived', { p_booking_id: bookingId });
    return this.applyLocalChange(bookingId, (item) => {
      item.arrivedAt = new Date().toISOString();
    });
  }

  /** Technician tells the customer the price. Work cannot start until the customer agrees. */
  public async sendPrice(bookingId: string, amount: number): Promise<BookingRecord | null> {
    await this.jobStep('send_price', { p_booking_id: bookingId, p_amount: amount });
    return this.applyLocalChange(bookingId, (item) => {
      item.quoteAmount = amount;
    });
  }

  /** Customer answers the price on their screen. The database refuses it if the technician has changed the price since. */
  public async answerPrice(bookingId: string, amount: number, agree: boolean): Promise<BookingRecord | null> {
    try {
      await this.jobStep('answer_price', { p_booking_id: bookingId, p_amount: amount, p_agree: agree });
    } catch (err) {
      const customerId = this.bookings.find((b) => b.id === bookingId)?.customerId;
      if (customerId) await this.fetchBookingsForCustomer(customerId, customerId).catch(() => {});
      throw err;
    }
    return this.applyLocalChange(bookingId, (item) => {
      item.quoteAmount = undefined;
      if (agree) {
        item.approvedAmount = amount;
        item.status = 'In Progress';
      } else if (!item.approvedAmount) {
        item.visitCharge = VISIT_CHARGE;
        item.status = 'Cancelled';
      }
      item.statusHistory.push({
        status: item.status,
        timestamp: new Date().toISOString(),
        note: `Customer ${agree ? 'approved' : 'refused'} the price of ₹${amount}.`,
      });
    });
  }

  // ===============================================================
  // FINANCIAL CALCULATIONS & COMMISSION LOGIC
  // ===============================================================

  /**
   * Calculates marketplace commission and technician payout based on configured rules
   * Separates customer bill, technician payout, and marketplace commission.
   */
  public calculateCommission(amount: number): {
    customerBill: number;
    marketplaceCommission: number;
    technicianPayout: number;
    rateApplied: string;
  } {
    const customerBill = Math.max(0, amount);
    let marketplaceCommission = 0;
    let rateApplied = '';

    if (this.commissionConfig.type === 'percentage') {
      marketplaceCommission = Math.round(customerBill * (this.commissionConfig.rate / 100));
      rateApplied = `${this.commissionConfig.rate}% Commission`;
    } else {
      marketplaceCommission = Math.min(customerBill, this.commissionConfig.rate);
      rateApplied = `Fixed ₹${this.commissionConfig.rate} Fee`;
    }

    const technicianPayout = Math.max(0, customerBill - marketplaceCommission);

    return {
      customerBill,
      marketplaceCommission,
      technicianPayout,
      rateApplied,
    };
  }

  /**
   * Technician marks job complete with verified final bill amount
   * Automatically calculates commission according to active policy
   * Initial status is 'Commission Due' (uncollected until settlement).
   * Prevents duplicate commission calculation if processed multiple times.
   */
  public async completeJob(
    bookingId: string,
    finalBillAmount: number,
    paymentMethod: PaymentMethod = 'Cash on Completion',
    technicianId?: string
  ): Promise<BookingRecord | null> {
    if (!Number.isFinite(finalBillAmount) || finalBillAmount <= 0) {
      throw new Error('Enter the final bill amount in rupees before completing the job.');
    }

    await this.persistBookingUpdate(
      bookingId,
      {
        status: 'Completed',
        final_bill_amount: finalBillAmount,
      },
      this.technicianScope(technicianId)
    );

    const item = this.bookings.find((b) => b.id === bookingId);
    if (!item) return null;

    const nowIso = new Date().toISOString();
    item.status = 'Completed';
    item.completedAt = nowIso;
    item.finalBillAmount = finalBillAmount;
    item.statusHistory.push({
      status: 'Completed',
      timestamp: nowIso,
      note: `Service completed. Final customer bill: ₹${finalBillAmount}.`,
    });

    // Commission Calculation (Idempotent: prevents duplicate commission entries)
    // Note: commission records are still kept in this browser only. Moving them to the
    // database is a separate change (it needs the commission_config migration applied).
    const existingComm = this.commissions.find((c) => c.bookingId === bookingId);
    const calc = this.calculateCommission(finalBillAmount);

    if (!existingComm) {
      const commRecord: CommissionRecord = {
        id: makeReferenceId('COMM'),
        bookingId: item.id,
        technicianId: item.assignedTechnicianId || 'UNASSIGNED',
        customerBill: calc.customerBill,
        marketplaceCommission: calc.marketplaceCommission,
        technicianPayout: calc.technicianPayout,
        status: 'Commission Due', // Uncollected until confirmed settlement
        rateApplied: calc.rateApplied,
        createdAt: nowIso,
      };
      this.commissions.unshift(commRecord);
    } else {
      // Re-calculate if final bill was adjusted
      existingComm.customerBill = calc.customerBill;
      existingComm.marketplaceCommission = calc.marketplaceCommission;
      existingComm.technicianPayout = calc.technicianPayout;
      existingComm.rateApplied = calc.rateApplied;
    }

    // Persist verified payment in paymentService if customer identity is present
    if (item.customerId) {
      try {
        paymentService.recordVerifiedPayment(item.assignedTechnicianId || 'SYSTEM_TECH', {
          bookingId: item.id,
          customerId: item.customerId,
          technicianId: item.assignedTechnicianId,
          amount: finalBillAmount,
          paymentMethod,
          paymentStatus: 'Paid',
          verifiedBy: 'Technician',
          notes: 'Cash/UPI paid directly on completion.',
        });
      } catch (e) {
        // If payment already exists, avoid duplicate
        console.warn('Payment record note:', e);
      }
    }

    const updated = { ...item };
    this.notifyListeners();
    return updated;
  }

  /**
   * Admin updates the configurable marketplace commission policy
   */
  public updateCommissionConfig(
    adminUid: string | null | undefined, 
    newConfig: Partial<CommissionConfig>
  ): CommissionConfig {
    if (!adminUid) {
      throw new Error('401 Unauthorized: Only authenticated administrators can configure commission rates.');
    }

    this.commissionConfig = {
      ...this.commissionConfig,
      ...newConfig,
      updatedAt: new Date().toISOString(),
      updatedBy: adminUid,
    };

    this.notifyListeners();
    return { ...this.commissionConfig };
  }

  public getCommissionConfig(): CommissionConfig {
    return { ...this.commissionConfig };
  }

  /**
   * Admin marks commission as collected (Settled) upon payment verification
   */
  public markCommissionCollected(
    adminUid: string | null | undefined, 
    commissionId: string
  ): CommissionRecord {
    if (!adminUid) {
      throw new Error('401 Unauthorized: Only authenticated administrators can mark commission collected.');
    }

    const comm = this.commissions.find((c) => c.id === commissionId);
    if (!comm) {
      throw new Error(`Commission record #${commissionId} not found.`);
    }

    comm.status = 'Commission Collected';
    comm.collectedAt = new Date().toISOString();
    comm.collectedBy = adminUid;

    this.notifyListeners();
    return { ...comm };
  }

  public getAllCommissions(): CommissionRecord[] {
    return [...this.commissions];
  }

  /**
   * Returns comprehensive marketplace financial summary
   * Separates Total Customer Bills, Technician Payouts, Estimated, Due, and Collected.
   */
  public getFinancialSummary(): MarketplaceFinancialSummary {
    const totalCustomerBills = this.commissions.reduce((sum, c) => sum + c.customerBill, 0);
    const totalTechnicianPayouts = this.commissions.reduce((sum, c) => sum + c.technicianPayout, 0);
    const commissionDue = this.commissions
      .filter((c) => c.status === 'Commission Due')
      .reduce((sum, c) => sum + c.marketplaceCommission, 0);
    const commissionCollected = this.commissions
      .filter((c) => c.status === 'Commission Collected')
      .reduce((sum, c) => sum + c.marketplaceCommission, 0);

    // Estimated Commission for in-progress jobs (Standard inspection benchmark ₹350)
    const inProgressCount = this.bookings.filter(
      (b) => b.status === 'In Progress' || b.status === 'Assigned' || b.status === 'Accepted'
    ).length;
    const estimatedBenchmarkBill = 350;
    const estCalc = this.calculateCommission(estimatedBenchmarkBill);
    const estimatedCommission = inProgressCount * estCalc.marketplaceCommission;

    return {
      totalCustomerBills,
      totalTechnicianPayouts,
      estimatedCommission,
      commissionDue,
      commissionCollected,
      commissionAdjustments: 0,
    };
  }

  /**
   * Get all bookings assigned to a specific technician
   */
  public getBookingsForTechnician(technicianId: string): BookingRecord[] {
    return this.bookings.filter((b) => b.assignedTechnicianId === technicianId);
  }

  /**
   * Seeds isolated demo bookings in memory/sessionStorage for local testing
   */
  public seedDemoBookings(demoCustomerId: string): void {
    if (this.bookings.some((b) => b.customerId === demoCustomerId)) return;

    const now = Date.now();
    const todayStr = new Date().toLocaleDateString('en-GB');

    const demo1: BookingRecord = {
      id: 'LH-2026-1011',
      customerId: demoCustomerId,
      fullName: 'Demo Resident',
      phoneNumber: '9876543210',
      serviceCategory: 'Electrical Repairs',
      neighborhood: 'Perala',
      address: 'H.No 4-12, Near Gandhi Statue, Perala',
      description: 'Ceiling Fan Repair — Regulator replacement and bearing noise fix in living room',
      preferredDate: todayStr,
      timeSlot: 'Morning (8:00 AM – 12:00 PM)',
      serviceRating: 0,
      status: 'Assigned',
      assignedTechnicianId: 'tech-demo-sandbox',
      assignedTechnicianName: 'Ramesh Babu (Demo Electrician)',
      assignedTechnicianPhone: '9848012345',
      createdAt: new Date(now - 3600000).toISOString(),
      statusHistory: [
        {
          status: 'New',
          timestamp: new Date(now - 3600000).toISOString(),
          note: 'Request received and placed in local dispatch queue.',
        },
        {
          status: 'Assigned',
          timestamp: new Date(now - 1800000).toISOString(),
          note: 'Assigned to Ramesh Babu (Perala Electrician)',
        },
      ],
    };

    const demo2: BookingRecord = {
      id: 'LH-2026-1012',
      customerId: demoCustomerId,
      fullName: 'K. Venkat Rao (Demo Resident)',
      phoneNumber: '9876543210',
      serviceCategory: 'Plumbing Repairs',
      neighborhood: 'Paparajuthota',
      address: 'Plot 18, Ward 6, Paparajuthota',
      description: 'Leaking Tap Fix — Kitchen sink mixer and drain pipe leakage repair',
      preferredDate: todayStr,
      timeSlot: 'Afternoon (12:00 PM – 4:00 PM)',
      serviceRating: 5,
      status: 'Completed',
      assignedTechnicianId: 'tech-demo-sandbox',
      assignedTechnicianName: 'Ramesh Babu (Demo Electrician)',
      assignedTechnicianPhone: '9848012345',
      finalBillAmount: 450,
      createdAt: new Date(now - 86400000).toISOString(),
      completedAt: new Date(now - 1800000).toISOString(),
      statusHistory: [
        {
          status: 'Completed',
          timestamp: new Date(now - 1800000).toISOString(),
          note: 'Work completed. Final bill ₹450 collected.',
        },
      ],
    };

    const demo3: BookingRecord = {
      id: 'LH-2026-1013',
      customerId: demoCustomerId,
      fullName: 'Suresh Varma (Demo Resident)',
      phoneNumber: '9876543210',
      serviceCategory: 'Electrical Repairs',
      neighborhood: 'Kothapeta',
      address: 'H.No 12-4, Near Clock Tower, Kothapeta',
      description: 'Main Distribution Box MCB Tripping & Switchboard Inspection',
      preferredDate: todayStr,
      timeSlot: 'Morning (8:00 AM – 12:00 PM)',
      serviceRating: 0,
      status: 'In Progress',
      assignedTechnicianId: 'tech-demo-sandbox',
      assignedTechnicianName: 'Ramesh Babu (Demo Electrician)',
      assignedTechnicianPhone: '9848012345',
      createdAt: new Date(now - 7200000).toISOString(),
      startedAt: new Date(now - 1200000).toISOString(),
      statusHistory: [
        {
          status: 'In Progress',
          timestamp: new Date(now - 1200000).toISOString(),
          note: 'Technician arrived on-site and commenced repair work.',
        },
      ],
    };

    const demo4: BookingRecord = {
      id: 'LH-2026-1014',
      customerId: demoCustomerId,
      fullName: 'Lakshmi Devi (Demo Resident)',
      phoneNumber: '9876543210',
      serviceCategory: 'Plumbing Repairs',
      neighborhood: 'Srinivas Colony',
      address: 'Plot 7, Street 3, Srinivas Colony',
      description: 'Drainage Pipe Blockage — Awaiting replacement PVC parts from hardware store',
      preferredDate: todayStr,
      timeSlot: 'Evening (4:00 PM – 7:30 PM)',
      serviceRating: 0,
      status: 'Accepted',
      unableToAttendReason: 'Specialized plumbing parts required for drainage pipe replacement',
      assignedTechnicianId: 'tech-demo-sandbox',
      assignedTechnicianName: 'Ramesh Babu (Demo Electrician)',
      assignedTechnicianPhone: '9848012345',
      createdAt: new Date(now - 10800000).toISOString(),
      acceptedAt: new Date(now - 5400000).toISOString(),
      statusHistory: [
        {
          status: 'Accepted',
          timestamp: new Date(now - 5400000).toISOString(),
          note: 'Technician accepted job. Specialized plumbing parts required.',
        },
      ],
    };

    this.bookings.push(demo1, demo2, demo3, demo4);
    this.notifyListeners();

    try {
      paymentService.recordVerifiedPayment('system', {
        bookingId: demo2.id,
        customerId: demoCustomerId,
        technicianId: 'tech-demo-sandbox',
        amount: 850,
        paymentMethod: 'UPI',
        paymentStatus: 'Paid',
        notes: 'Demo Payment for Overhead Tank Pipe Repair',
      });
    } catch {
      // Ignored if already exists
    }
  }

  /**
   * Update customer rating on completed booking
   */
  public async updateBookingRating(
    id: string,
    rating: number,
    feedback?: string,
    customerId?: string
  ): Promise<BookingRecord | null> {
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new Error('Choose a rating from 1 to 5 stars.');
    }

    await this.persistBookingUpdate(
      id,
      { service_rating: rating },
      customerId ? { column: 'customer_id', value: customerId } : undefined
    );

    return this.applyLocalChange(id, (item) => {
      item.serviceRating = rating;
      if (feedback) {
        item.statusHistory.push({
          status: item.status,
          timestamp: new Date().toISOString(),
          note: `Customer rated ${rating} : "${feedback}"`,
        });
      }
    });
  }

  /**
   * Strictly authorized getter for customer bookings.
   */
  public getBookingsForCustomer(
    requesterUid: string | null | undefined, 
    targetCustomerId: string
  ): BookingRecord[] {
    if (!requesterUid) {
      throw new Error('401 Unauthorized: Authentication required to access customer booking records.');
    }
    if (requesterUid !== targetCustomerId) {
      throw new Error('403 Forbidden: Access denied. Cannot view records belonging to another customer.');
    }
    return this.bookings
      .filter((b) => b.customerId === targetCustomerId)
      .map((b) => ({ ...b }));
  }

  /**
   * Strictly authorized getter for customer invoices.
   */
  public getInvoicesForCustomer(
    requesterUid: string | null | undefined,
    targetCustomerId: string
  ): CustomerInvoice[] {
    if (!requesterUid) {
      throw new Error('401 Unauthorized: Authentication required to access payment and invoice records.');
    }
    if (requesterUid !== targetCustomerId) {
      throw new Error('403 Forbidden: Access denied. Cannot view payment records belonging to another customer.');
    }
    return this.bookings
      .filter((b) => b.customerId === targetCustomerId && b.status === 'Completed' && b.finalBillAmount)
      .map((b) => {
        const comm = this.commissions.find((c) => c.bookingId === b.id);
        return {
          id: `INV-${b.id.replace('LH-', '')}`,
          bookingId: b.id,
          customerId: targetCustomerId,
          serviceCategory: b.serviceCategory,
          neighborhood: b.neighborhood,
          amount: b.finalBillAmount || 0,
          platformFee: comm ? comm.marketplaceCommission : 0,
          paidAt: b.completedAt || b.createdAt,
          paymentMethod: 'Cash',
          status: 'Paid',
        };
      });
  }

  public getBooking(id: string): BookingRecord | undefined {
    return this.bookings.find((b) => b.id === id);
  }

  public getAllSessionBookings(): BookingRecord[] {
    return [...this.bookings];
  }

  public getStats(): BookingStats {
    const total = this.bookings.length;
    const newCount = this.bookings.filter((b) => b.status === 'New').length;
    const inProgress = this.bookings.filter(
      (b) => b.status === 'Contacted' || b.status === 'Assigned' || b.status === 'Accepted' || b.status === 'In Progress'
    ).length;
    const completed = this.bookings.filter((b) => b.status === 'Completed').length;
    
    const finances = this.getFinancialSummary();

    const ratedBookings = this.bookings.filter((b) => typeof b.serviceRating === 'number' && b.serviceRating > 0);
    const avgRating = ratedBookings.length > 0 
      ? (ratedBookings.reduce((sum, b) => sum + b.serviceRating, 0) / ratedBookings.length).toFixed(1)
      : '0.0';

    return {
      total,
      newCount,
      inProgress,
      completed,
      commissionCollected: finances.commissionCollected,
      commissionDue: finances.commissionDue,
      estimatedCommission: finances.estimatedCommission,
      totalCustomerBills: finances.totalCustomerBills,
      totalTechnicianPayouts: finances.totalTechnicianPayouts,
      avgRating,
      ratingCount: ratedBookings.length,
    };
  }
}

export const bookingService = new BookingService();





