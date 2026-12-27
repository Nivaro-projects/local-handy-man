import { CustomerProfile } from '../types';
import { authService } from './authService';
import { supabase, isSupabaseConfigured } from './supabase';

export type CustomerChangeListener = (currentCustomer: CustomerProfile | null) => void;

const STORAGE_KEY = 'lh_customers_data';
const CURRENT_CUSTOMER_KEY = 'lh_current_customer_id';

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

class CustomerService {
  private customers: CustomerProfile[] = [];
  private currentCustomerId: string | null = null;
  private listeners: Set<CustomerChangeListener> = new Set();

  constructor() {
    this.loadFromStorage();
    // A customer is only signed in when Supabase has a live session for them.
    // The id remembered in the browser is not trusted on its own; the auth
    // subscription below restores it once the session is confirmed.
    if (this.currentCustomerId && !this.currentCustomerId.includes('demo')) {
      this.currentCustomerId = null;
    }
    authService.subscribe((authUser) => {
      if (authUser) {
        this.handleAuthenticatedSession(authUser.uid, authUser.phoneNumber || undefined);
      } else if (this.currentCustomerId && !this.currentCustomerId.includes('demo')) {
        this.currentCustomerId = null;
        this.notifyListeners();
      }
    });
  }

  private loadFromStorage(): void {
    try {
      const data = getStorageItem(STORAGE_KEY);
      this.customers = data ? JSON.parse(data) : [];
      this.currentCustomerId = getStorageItem(CURRENT_CUSTOMER_KEY);
    } catch (e) {
      console.warn('Error reading customers from storage:', e);
      this.customers = [];
      this.currentCustomerId = null;
    }
  }

  private saveToStorage(): void {
    try {
      setStorageItem(STORAGE_KEY, JSON.stringify(this.customers));
      if (this.currentCustomerId) {
        setStorageItem(CURRENT_CUSTOMER_KEY, this.currentCustomerId);
      } else {
        removeStorageItem(CURRENT_CUSTOMER_KEY);
      }
    } catch (e) {
      console.warn('Error saving customers to storage:', e);
    }
  }

  public subscribe(listener: CustomerChangeListener): () => void {
    this.listeners.add(listener);
    try {
      listener(this.getCurrentCustomer());
    } catch (e) {
      console.error('Error firing initial customer subscriber:', e);
    }

    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    this.saveToStorage();
    const current = this.getCurrentCustomer();
    this.listeners.forEach((listener) => {
      try {
        listener(current);
      } catch (e) {
        console.error('Error notifying customer subscriber:', e);
      }
    });
  }

  /**
   * Returns current authenticated customer profile strictly verifying active auth
   */
  public getCurrentCustomer(): CustomerProfile | null {
    if (!this.currentCustomerId) return null;
    return this.customers.find((c) => c.id === this.currentCustomerId) || null;
  }

  /**
   * Strictly authorized getter for a customer profile.
   * Enforces that the requester's authenticated UID matches the target customerId.
   */
  public getAuthorizedProfile(requesterUid: string, targetCustomerId: string): CustomerProfile {
    if (!requesterUid) {
      throw new Error('401 Unauthorized: Authentication required to access customer profile.');
    }
    if (requesterUid !== targetCustomerId) {
      throw new Error('403 Forbidden: Access denied. Cannot access profile belonging to another customer.');
    }
    const profile = this.customers.find((c) => c.id === targetCustomerId);
    if (!profile) {
      throw new Error('404 Not Found: Customer profile not found.');
    }
    return { ...profile };
  }

  /**
   * Called upon successful cryptographic provider authentication (e.g. Supabase Phone OTP or Email)
   */
  public handleAuthenticatedSession(
    uid: string, 
    phoneNumber?: string, 
    fullName?: string,
    email?: string
  ): CustomerProfile {
    if (!uid) {
      throw new Error('Cannot establish customer session without verified provider UID.');
    }

    const cleanPhone = (phoneNumber || '').replace(/\D/g, '').slice(-10);
    const existingIndex = this.customers.findIndex((c) => c.id === uid);

    if (existingIndex !== -1) {
      const existing = this.customers[existingIndex];
      // Keep existing displayId or generate sequential displayId
      const stableDisplayId = existing.displayId || `CUS-${String(this.customers.length).padStart(5, '0')}`;
      const updated: CustomerProfile = {
        ...existing,
        displayId: stableDisplayId,
        phoneNumber: cleanPhone || existing.phoneNumber,
        fullName: fullName?.trim() || existing.fullName,
        email: email?.trim() || existing.email,
        authProvider: uid.includes('demo') ? 'demo-sandbox' : 'supabase-auth',
        isDemo: uid.includes('demo'),
      };
      this.customers[existingIndex] = updated;
      this.currentCustomerId = uid;
      this.notifyListeners();
      this.syncWithDatabase(uid, fullName, email);
      return updated;
    }

    // Allocate stable sequential 5-digit display ID
    const initialDisplayId = `CUS-${String(this.customers.length + 1).padStart(5, '0')}`;
    const newCustomer: CustomerProfile = {
      id: uid, // Stable Provider UUID
      displayId: initialDisplayId,
      fullName: (fullName || '').trim() || (uid.includes('demo') ? ' Resident (Demo Sandbox)' : 'Resident'),
      phoneNumber: cleanPhone || '',
      email: email?.trim() || undefined,
      authProvider: uid.includes('demo') ? 'demo-sandbox' : 'supabase-auth',
      isDemo: uid.includes('demo'),
      createdAt: new Date().toISOString(),
    };

    this.customers.unshift(newCustomer);
    this.currentCustomerId = uid;
    this.notifyListeners();

    this.syncWithDatabase(uid, fullName, email);

    return newCustomer;
  }

  /**
   * Makes the customers row and this browser's copy agree after sign-in.
   * The database is the source of truth across devices, so a returning customer on a
   * new phone gets their saved name back instead of a "Resident" placeholder. A name
   * or email typed at this sign-in is written to the database. Rows are never created here. Runs in the background;
   * failures are logged, not swallowed.
   */
  private syncWithDatabase(uid: string, typedName?: string, typedEmail?: string): void {
    if (typeof window === 'undefined' || !isSupabaseConfigured() || uid.includes('demo')) return;
    void this.syncCustomerRow(uid, typedName?.trim() || undefined, typedEmail?.trim() || undefined);
  }

  /** The awaitable part of syncWithDatabase (public so tests can await it). */
  public async syncCustomerRow(uid: string, typedName?: string, typedEmail?: string): Promise<void> {
    try {
      const { data: row, error } = await supabase
        .from('customers')
        .select('display_id, full_name, phone, email')
        .eq('id', uid)
        .maybeSingle();
      if (error) {
        console.error('Could not load customer profile:', error.message);
        return;
      }

      const local = this.customers.find((c) => c.id === uid);
      if (!local) return;

      if (!row) {
        // The server creates the row during signup (backend/api/auth/msg91-verify), never the
        // browser. No row means this sign-in is not a Nivaro customer account (for
        // example a technician), so don't show a customer session.
        this.customers = this.customers.filter((c) => c.id !== uid);
        if (this.currentCustomerId === uid) this.currentCustomerId = null;
        this.notifyListeners();
        return;
      }

      const changes: Record<string, string> = {};
      if (typedName && typedName !== row.full_name) changes.full_name = typedName;
      if (typedEmail && typedEmail !== row.email) changes.email = typedEmail;
      if (Object.keys(changes).length > 0) {
        const { error: updateError } = await supabase.from('customers').update(changes).eq('id', uid);
        if (updateError) console.error('Could not update customer profile:', updateError.message);
      }

      this.applyRow(uid, {
        display_id: row.display_id,
        full_name: typedName || row.full_name,
        email: typedEmail || row.email,
        phone: row.phone,
      });
    } catch (err) {
      console.error('Customer profile sync failed:', err);
    }
  }

  /** Shows details just saved on the server without waiting for the next sign-in. */
  public applySavedProfile(saved: { fullName: string; phone: string; email: string }): void {
    if (!this.currentCustomerId) return;
    this.applyRow(this.currentCustomerId, { full_name: saved.fullName, phone: saved.phone, email: saved.email });
  }

  private applyRow(uid: string, row: { display_id?: string | null; full_name?: string | null; phone?: string | null; email?: string | null }): void {
    const idx = this.customers.findIndex((c) => c.id === uid);
    if (idx === -1) return;
    const current = this.customers[idx];
    const next: CustomerProfile = {
      ...current,
      displayId: row.display_id || current.displayId,
      fullName: row.full_name?.trim() || current.fullName,
      email: row.email || current.email,
      phoneNumber: row.phone?.replace(/\D/g, '').slice(-10) || current.phoneNumber,
    };
    if (next.phoneNumber !== current.phoneNumber || next.displayId !== current.displayId || next.fullName !== current.fullName || next.email !== current.email) {
      this.customers[idx] = next;
      this.notifyListeners();
    }
  }

  /**
   * Quick demo customer login for localhost development testing
   */
  public loginDemoCustomer(): CustomerProfile {
    const authUser = authService.loginDemoCustomer();
    return this.handleAuthenticatedSession(
      authUser.uid,
      '9876543210',
      ' Resident (Demo Sandbox)',
      'customer.demo@clrservices.local'
    );
  }

  /**
   * Securely logs out the customer
   */
  public async logout(): Promise<void> {
    this.currentCustomerId = null;
    // Don't leave a customer's name, phone and email on a shared device.
    if (isSupabaseConfigured()) this.customers = this.customers.filter((c) => c.id.includes('demo'));
    try {
      await authService.logout();
    } catch (e) {
      console.warn('Error during provider sign out:', e);
    }
    this.notifyListeners();
  }

  public resetToZero(): void {
    this.customers = [];
    this.currentCustomerId = null;
    this.notifyListeners();
  }
}

export const customerService = new CustomerService();






