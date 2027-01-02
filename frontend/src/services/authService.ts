import { User as SupabaseUser } from '@supabase/supabase-js';
import { 
  supabase, 
  isSupabaseConfigured, 
  isDemoModeAllowed, 
  getSupabaseConfigStatus 
} from './supabase';
import { AdminProfile } from '../types';
import { BffError, bffFetch } from '../lib/bffClient';
import { hasRecoveryParam } from '../lib/recovery';
import {
  isMsg91Available,
  retryMsg91Otp,
  sendMsg91Otp,
  verifyMsg91Otp,
} from './msg91Service';

export interface AppAuthUser {
  id: string;
  uid: string; // backwards compatibility with existing UI
  email?: string;
  phone?: string;
  phoneNumber?: string; // backwards compatibility
  displayName?: string;
  role?: 'customer' | 'technician' | 'admin';
  isDemo?: boolean;
  app_metadata?: Record<string, any>;
  user_metadata?: Record<string, any>;
  getIdTokenResult?: () => Promise<{ claims: Record<string, any> }>;
  getIdToken?: (forceRefresh?: boolean) => Promise<string>;
}

export interface AuthStateSubscriber {
  (user: AppAuthUser | null): void;
}

export interface VerificationRateLimitInfo {
  canResend: boolean;
  remainingSeconds: number;
  attemptsCount: number;
  maxAttempts: number;
}

export interface ConfirmationResult {
  phone: string;
  isDemo: boolean;
  provider?: 'msg91' | 'supabase';
  reqId?: string;
  confirm: (code: string) => Promise<{ user: AppAuthUser }>;
}

/** What the customer is doing when they verify an OTP. Technicians omit it. */
export interface CustomerVerifyOptions {
  intent: 'login' | 'signup';
  fullName?: string;
  email?: string;
}

export interface VerifiedCustomerInfo {
  id: string;
  display_id: string;
  full_name: string;
}

const RESEND_COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS_PER_WINDOW = 3;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

class AuthService {
  private activeConfirmation: ConfirmationResult | null = null;
  private lastSentTimestamp: number = 0;
  private attemptsInWindow: number = 0;
  private windowStartTimestamp: number = 0;
  private isOtpRequestInProgress: boolean = false;
  private subscribers: Set<AuthStateSubscriber> = new Set();
  private currentUser: AppAuthUser | null = null;
  private currentDemoUser: AppAuthUser | null = null;
  private isPasswordRecoveryActive: boolean = false;
  private recoverySubscribers: Set<(isActive: boolean) => void> = new Set();
  private restoring: Promise<AppAuthUser | null> | null = null;
  private lastAdminResetAt = 0;

  private isRecoverySession(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return sessionStorage.getItem('lh_password_recovery_active') === 'true';
    } catch {
      return false;
    }
  }

  constructor() {
    // Check if initial URL indicates an incoming password recovery session
    const hasInitialRecoveryParam = typeof window !== 'undefined' && (
      hasRecoveryParam(window.location.search, window.location.hash) ||
      this.isRecoverySession()
    );
    if (hasInitialRecoveryParam) {
      this.isPasswordRecoveryActive = true;
      try {
        sessionStorage.setItem('lh_password_recovery_active', 'true');
      } catch {}
    }

    // Listen to real Supabase Auth session updates
    if (typeof window !== 'undefined') {
      try {
        supabase.auth.onAuthStateChange((event, session) => {
          if (event === 'PASSWORD_RECOVERY') {
            this.isPasswordRecoveryActive = true;
            try { sessionStorage.setItem('lh_password_recovery_active', 'true'); } catch {}
            this.notifyRecoverySubscribers(true);
            // Do not notify normal subscribers to prevent automatically opening the main admin console
            return;
          }

          if (event === 'SIGNED_OUT') {
            this.isPasswordRecoveryActive = false;
            try { sessionStorage.removeItem('lh_password_recovery_active'); } catch {}
            this.notifyRecoverySubscribers(false);
            this.currentUser = null;
            this.currentDemoUser = null;
            this.notifySubscribers(null);
            return;
          }

          // In Supabase PKCE flow, code exchange triggers SIGNED_IN event.
          // If recovery was flagged or recovery URL params exist, hold recovery mode and do not auto-login to dashboard.
          const isUrlRecovery = 
            hasRecoveryParam(window.location.search, window.location.hash) ||
            this.isRecoverySession();

          if (this.isPasswordRecoveryActive || (event === 'SIGNED_IN' && isUrlRecovery)) {
            this.isPasswordRecoveryActive = true;
            try { sessionStorage.setItem('lh_password_recovery_active', 'true'); } catch {}
            this.notifyRecoverySubscribers(true);
            return;
          }

          if (session?.user) {
            // If in recovery mode, pause normal session notification
            if (this.isPasswordRecoveryActive) {
              return;
            }
            const mapped = this.mapSupabaseUser(session.user);
            this.currentUser = mapped;
            this.currentDemoUser = null;
            this.notifySubscribers(mapped);
          } else if (!this.currentDemoUser) {
            this.currentUser = null;
            this.notifySubscribers(null);
          }
        });

        // Proactively restore active session from storage
        this.restoreSession().catch(() => {});
      } catch (e) {
        console.warn('Supabase auth listener initialization note:', e);
      }
    }
  }

  /**
   * Proactively restores valid session from Supabase Auth persistence (localStorage)
   */
  public restoreSession(): Promise<AppAuthUser | null> {
    // Everybody who asks while a restore is running gets its answer, never an early "signed out".
    this.restoring ??= this.readSession().finally(() => {
      this.restoring = null;
    });
    return this.restoring;
  }

  private async readSession(): Promise<AppAuthUser | null> {
    if (this.currentDemoUser) return this.currentDemoUser;
    if (this.currentUser) return this.currentUser;

    if (typeof window === 'undefined' || !isSupabaseConfigured()) {
      return null;
    }

    try {
      const { data, error } = await supabase.auth.getSession();
      if (!error && data?.session?.user) {
        if (!this.isPasswordRecoveryActive) {
          const mapped = this.mapSupabaseUser(data.session.user);
          this.currentUser = mapped;
          this.currentDemoUser = null;
          this.notifySubscribers(mapped);
          return mapped;
        }
      }
    } catch (err) {
      console.warn('Session restoration note:', err);
    }

    // A login or the auth listener may have signed someone in while getSession() was running.
    return this.currentDemoUser ?? this.currentUser;
  }

  private mapSupabaseUser(user: SupabaseUser): AppAuthUser {
    // Admin is resolved by /api/me from public.admin_users. Email addresses and
    // JWT metadata never grant it; user_metadata is client-writable.
    const role: 'customer' | 'technician' =
      user.app_metadata?.role === 'technician' || user.user_metadata?.role === 'technician'
        ? 'technician'
        : 'customer';

    const displayName = user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || 'User';

    return {
      id: user.id,
      uid: user.id,
      email: user.email,
      phone: user.phone,
      phoneNumber: user.phone,
      displayName,
      role,
      isDemo: false,
      app_metadata: user.app_metadata,
      user_metadata: user.user_metadata,
      getIdTokenResult: async () => ({
        claims: {
          role,
          email: user.email,
          phone: user.phone,
          ...(user.app_metadata || {}),
        },
      }),
      getIdToken: async () => {
        const { data } = await supabase.auth.getSession();
        return data.session?.access_token || '';
      },
    };
  }

  private notifySubscribers(user: AppAuthUser | null): void {
    this.subscribers.forEach((sub) => {
      try {
        sub(user);
      } catch (err) {
        console.error('Error in auth subscriber:', err);
      }
    });
  }

  /**
   * Safe DOM helper for reCAPTCHA container compatibility (kept for backward-compatible call signatures)
   */
  public setupRecaptcha(_containerId: string): { clear: () => void } {
    return {
      clear: () => {},
    };
  }

  /**
   * Check rate-limiting and cooldown status
   */
  public getRateLimitInfo(): VerificationRateLimitInfo {
    const now = Date.now();
    
    if (now - this.windowStartTimestamp > LOCKOUT_WINDOW_MS) {
      this.attemptsInWindow = 0;
      this.windowStartTimestamp = now;
    }

    const elapsedSeconds = Math.floor((now - this.lastSentTimestamp) / 1000);
    const remainingSeconds = Math.max(0, RESEND_COOLDOWN_SECONDS - elapsedSeconds);

    const isLockedOut = this.attemptsInWindow >= MAX_ATTEMPTS_PER_WINDOW;
    const canResend = !isLockedOut && remainingSeconds === 0;

    return {
      canResend,
      remainingSeconds,
      attemptsCount: this.attemptsInWindow,
      maxAttempts: MAX_ATTEMPTS_PER_WINDOW,
    };
  }

  /**
   * Formats raw 10-digit Indian phone number to E.164 standard (+91XXXXXXXXXX)
   */
  public formatToE164(rawPhone: string): string {
    const cleaned = rawPhone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      throw new Error('Please enter a valid 10-digit Indian mobile number.');
    }
    return `+91${cleaned}`;
  }

  /**
   * Initiates real phone OTP verification through Supabase Auth (or Sandboxed Demo Mode on localhost)
   */
  public async sendPhoneOtp(
    rawPhone: string,
    _appVerifier?: any
  ): Promise<ConfirmationResult> {
    const e164Phone = this.formatToE164(rawPhone);
    const now = Date.now();

    if (now - this.windowStartTimestamp > LOCKOUT_WINDOW_MS) {
      this.attemptsInWindow = 0;
      this.windowStartTimestamp = now;
    }

    if (this.attemptsInWindow >= MAX_ATTEMPTS_PER_WINDOW) {
      const waitMinutes = Math.ceil((LOCKOUT_WINDOW_MS - (now - this.windowStartTimestamp)) / 60000);
      throw new Error(
        `Too many verification requests. To protect your account, please wait ${waitMinutes} minute(s) before requesting a new OTP.`
      );
    }

    const elapsedSeconds = Math.floor((now - this.lastSentTimestamp) / 1000);
    if (this.lastSentTimestamp > 0 && elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
      const waitSeconds = RESEND_COOLDOWN_SECONDS - elapsedSeconds;
      throw new Error(`Please wait ${waitSeconds} second(s) before requesting another code.`);
    }

    if (this.isOtpRequestInProgress) {
      throw new Error('A verification request is already in progress. Please wait a moment.');
    }

    // Prefer MSG91 OTP Widget when loaded and initialized in browser
    if (isMsg91Available()) {
      const clean10 = e164Phone.slice(-10);
      this.isOtpRequestInProgress = true;
      try {
        const shouldRetry =
          this.activeConfirmation?.provider === 'msg91' &&
          this.activeConfirmation.phone === e164Phone &&
          Boolean(this.activeConfirmation.reqId);

        const dispatchRes = shouldRetry
          ? await retryMsg91Otp(this.activeConfirmation?.reqId)
          : await sendMsg91Otp(clean10);

        const confirmation: ConfirmationResult = {
          phone: e164Phone,
          isDemo: false,
          provider: 'msg91',
          reqId: dispatchRes.reqId,
          confirm: async (code: string) => {
            const user = await this.verifyOtp(confirmation, code);
            return { user };
          },
        };

        this.activeConfirmation = confirmation;
        this.lastSentTimestamp = Date.now();
        this.attemptsInWindow += 1;
        return confirmation;
      } catch (err: unknown) {
        throw new Error((err as Error).message || 'Failed to dispatch SMS verification code.');
      } finally {
        this.isOtpRequestInProgress = false;
      }
    }

    // Live Supabase Auth Phone OTP Verification
    if (!isSupabaseConfigured()) {
      throw new Error(
        'SMS verification service is currently unavailable. Live Supabase credentials and an active SMS provider are required. Please try again later or contact support.'
      );
    }

    this.isOtpRequestInProgress = true;
    try {
      const { error } = await supabase.auth.signInWithOtp({
        phone: e164Phone,
      });

      if (error) {
        const errMsg = (error.message || '').toLowerCase();
        const errCode = (error as any).code || '';
        if (
          errMsg.includes('unsupported phone provider') ||
          errCode === 'phone_provider_disabled' ||
          errMsg.includes('provider is disabled')
        ) {
          throw new Error(
            'SMS provider is not configured in Supabase. Please enable Phone provider & Twilio/SMS gateway in Supabase Dashboard (Auth > Providers > Phone).'
          );
        }
        throw new Error(error.message);
      }

      const confirmation: ConfirmationResult = {
        phone: e164Phone,
        isDemo: false,
        confirm: async (code: string) => {
          const user = await this.verifyOtp(confirmation, code);
          return { user };
        },
      };

      this.activeConfirmation = confirmation;
      this.lastSentTimestamp = Date.now();
      this.attemptsInWindow += 1;
      return confirmation;
    } catch (err: unknown) {
      throw new Error((err as Error).message || 'Failed to dispatch SMS verification code.');
    } finally {
      this.isOtpRequestInProgress = false;
    }
  }

  /**
   * Confirms verification code with strict provider verification.
   * Universal OTPs like '123456' or test bypasses are completely rejected.
   */
  /** Last customer row returned by the server after an MSG91 verify, if any. */
  public lastVerifiedCustomer: VerifiedCustomerInfo | null = null;

  /**
   * Asks the server whether a 10-digit mobile number already has a Nivaro
   * customer account. Used before sending a login or signup OTP.
   */
  public async checkPhoneRegistered(phone10: string): Promise<boolean> {
    const res = await bffFetch<{ registered: boolean }>('/auth/phone-status', {
      method: 'POST',
      body: { phone: phone10 },
    });
    return Boolean(res?.registered);
  }

  public async verifyOtp(
    confirmationResult: ConfirmationResult | null,
    verificationCode: string,
    customerOptions?: CustomerVerifyOptions
  ): Promise<AppAuthUser> {
    const targetConfirmation = confirmationResult || this.activeConfirmation;
    const cleanCode = verificationCode.trim();

    if (!targetConfirmation) {
      throw new Error('No active verification session. Please request a new OTP first.');
    }

    if (!/^\d{6}$/.test(cleanCode)) {
      throw new Error('Please enter a valid 6-digit verification code.');
    }

    // Customer login and signup must be checked against the customers table
    // on the server. The direct Supabase OTP path can't do that, so it is not
    // allowed for customers.
    if (customerOptions && targetConfirmation.provider !== 'msg91' && !targetConfirmation.isDemo) {
      throw new Error('Login is temporarily unavailable. Please refresh the page and try again.');
    }

    if (targetConfirmation.provider === 'msg91') {
      try {
        const { accessToken } = await verifyMsg91Otp(cleanCode, targetConfirmation.reqId);
        const sessionResp = await bffFetch<{
          access_token: string;
          refresh_token: string;
          customer?: VerifiedCustomerInfo | null;
        }>(
          '/auth/msg91-verify',
          {
            method: 'POST',
            body: {
              accessToken,
              phone: targetConfirmation.phone,
              ...(customerOptions
                ? {
                    intent: customerOptions.intent,
                    fullName: customerOptions.fullName,
                    email: customerOptions.email,
                  }
                : {}),
            },
          }
        );
        this.lastVerifiedCustomer = sessionResp.customer ?? null;

        const { data, error } = await supabase.auth.setSession({
          access_token: sessionResp.access_token,
          refresh_token: sessionResp.refresh_token,
        });

        if (error || !data.user) {
          throw new Error(error?.message || 'Failed to establish authenticated session.');
        }

        this.activeConfirmation = null;
        this.attemptsInWindow = 0;
        const mapped = this.mapSupabaseUser(data.user);
        this.currentDemoUser = null;
        this.currentUser = mapped;
        this.notifySubscribers(mapped);
        return mapped;
      } catch (err: unknown) {
        throw new Error((err as Error).message || 'Verification failed. Please try again.');
      }
    }

    if (!isSupabaseConfigured()) {
      throw new Error(
        'SMS verification service is currently unavailable. Live Supabase credentials and an active SMS provider are required. Please try again later or contact support.'
      );
    }

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        phone: targetConfirmation.phone,
        token: cleanCode,
        type: 'sms',
      });

      if (error || !data.user) {
        throw new Error(error?.message || 'Invalid or expired verification code. Please check your SMS and try again.');
      }

      this.activeConfirmation = null;
      this.attemptsInWindow = 0;
      const mapped = this.mapSupabaseUser(data.user);
      this.currentDemoUser = null;
      this.currentUser = mapped;
      this.notifySubscribers(mapped);
      return mapped;
    } catch (err: unknown) {
      throw new Error((err as Error).message || 'Verification failed. Please try again.');
    }
  }

  /**
   * Development-only one-click customer demo login for localhost testing.
   */
  public loginDemoCustomer(): AppAuthUser {
    if (!isDemoModeAllowed()) {
      throw new Error('403 Forbidden: Demo authentication is strictly disabled in production.');
    }

    const demoCustomer: AppAuthUser = {
      id: 'customer-demo-sandbox',
      uid: 'customer-demo-sandbox',
      email: 'customer.demo@clrservices.local',
      phoneNumber: '',
      displayName: 'Resident (Demo Sandbox)',
      isDemo: true,
      getIdTokenResult: async () => ({ claims: { role: 'customer', isDemo: true } }),
      getIdToken: async () => 'mock-demo-customer-jwt',
    };

    this.currentDemoUser = demoCustomer;
    this.notifySubscribers(demoCustomer);
    return demoCustomer;
  }

  // ===============================================================
  // ADMINISTRATOR AUTHENTICATION (SUPABASE AUTH & DEMO ISOLATION)
  // ===============================================================

  /**
   * Verifies if a user has administrator privileges
   */
  public async isUserAdmin(user: AppAuthUser | SupabaseUser | null): Promise<boolean> {
    return (await this.checkAdmin(user)) === 'yes';
  }

  /** Asks the server. 'unknown' means it could not answer, which is not the same as no. */
  public async checkAdmin(user: AppAuthUser | SupabaseUser | null): Promise<'yes' | 'no' | 'unknown'> {
    if (!user) return 'no';

    // Sandboxed demo admin in local development has no real JWT.
    if ((user as any).isDemo && isDemoModeAllowed() && (user as any).role === 'admin') {
      return 'yes';
    }

    try {
      const profile = await bffFetch<{ role: string }>('/me');
      return profile.role === 'admin' ? 'yes' : 'no';
    } catch (err) {
      return err instanceof BffError && err.status < 500 ? 'no' : 'unknown';
    }
  }

  /**
   * Authenticates administrator using Supabase Auth with verified credentials
   */
  public async loginAdmin(emailOrId: string, password: string): Promise<AdminProfile> {
    const cleanEmail = emailOrId.trim();
    if (!cleanEmail || !password) {
      throw new Error('Enter your email and password.');
    }

    const resolvedEmail = cleanEmail;
    const noMatch = 'That email and password do not match.';
    const noAnswer = 'We could not log you in just now. Check your internet and try again.';

    if (!isSupabaseConfigured()) {
      throw new Error(
        'Supabase credentials not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment to log in with live administrator credentials.'
      );
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: resolvedEmail,
      password,
    });

    if (error || !data.user) {
      if (error?.status === 429) throw new Error('Too many tries. Wait a few minutes and try again.');
      if (error && (!error.status || error.status >= 500)) throw new Error(noAnswer);
      throw new Error(noMatch);
    }

    // The same words for a wrong password and for an account that is not an admin.
    const answer = await this.checkAdmin(data.user);
    if (answer !== 'yes') {
      await supabase.auth.signOut();
      throw new Error(answer === 'no' ? noMatch : noAnswer);
    }

    const mapped = this.mapSupabaseUser(data.user);
    this.currentDemoUser = null;
    this.notifySubscribers(mapped);

    return {
      uid: mapped.uid,
      email: mapped.email || resolvedEmail,
      displayName: mapped.displayName || 'Administrator',
      role: 'admin',
      tokenIssuedAt: new Date().toISOString(),
      isDemo: false,
    };
  }

  /**
   * Development-only one-click admin demo login for localhost testing.
   * Strictly blocked in production builds.
   */
  public loginDemoAdmin(): AdminProfile {
    if (!isDemoModeAllowed()) {
      throw new Error('403 Forbidden: Demo authentication is strictly disabled in production.');
    }

    const demoAdmin: AppAuthUser = {
      id: 'admin-demo-sandbox',
      uid: 'admin-demo-sandbox',
      email: 'admin.demo@clrservices.local',
      displayName: 'Admin Dispatch (Local Demo Sandbox)',
      role: 'admin',
      isDemo: true,
      getIdTokenResult: async () => ({ claims: { role: 'admin', isDemo: true } }),
      getIdToken: async () => 'mock-demo-admin-jwt',
    };

    this.currentDemoUser = demoAdmin;
    this.notifySubscribers(demoAdmin);

    return {
      uid: demoAdmin.uid,
      email: demoAdmin.email!,
      displayName: demoAdmin.displayName!,
      role: 'admin',
      tokenIssuedAt: new Date().toISOString(),
      isDemo: true,
    };
  }

  /**
   * Initiates password reset via Supabase Auth
   */
  public async sendAdminPasswordReset(adminEmail: string): Promise<void> {
    const resolvedEmail = adminEmail.trim();
    if (!resolvedEmail) {
      throw new Error('Enter your email address.');
    }

    if (!isSupabaseConfigured()) {
      if (isDemoModeAllowed()) {
        return; // Simulated success in local demo mode
      }
      throw new Error('Supabase credentials not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
    }

    const wait = Math.ceil((this.lastAdminResetAt + 60_000 - Date.now()) / 1000);
    if (wait > 0) throw new Error(`Wait ${wait} seconds before asking for another link.`);

    // Neutral address: the email shows it, and anyone can ask for one.
    const { error } = await supabase.auth.resetPasswordForEmail(resolvedEmail, {
      redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined,
    });

    // Supabase refuses only addresses that have an account (too soon, email limit), so a refusal must look like success.
    if (error && !error.status) {
      throw new Error('We could not reach the server. Check your internet and try again.');
    }
    this.lastAdminResetAt = Date.now();
  }

  /**
   * Subscribe to recovery state changes (fires when PASSWORD_RECOVERY event is triggered)
   */
  public onPasswordRecovery(callback: (isActive: boolean) => void): () => void {
    this.recoverySubscribers.add(callback);
    callback(this.isPasswordRecoveryActive);
    return () => {
      this.recoverySubscribers.delete(callback);
    };
  }

  private notifyRecoverySubscribers(active: boolean): void {
    this.recoverySubscribers.forEach((cb) => {
      try {
        cb(active);
      } catch (err) {
        console.error('Error notifying recovery subscriber:', err);
      }
    });
  }

  public isRecoveryMode(): boolean {
    return this.isPasswordRecoveryActive;
  }

  public setRecoveryMode(active: boolean): void {
    this.isPasswordRecoveryActive = active;
    try {
      if (active) {
        sessionStorage.setItem('lh_password_recovery_active', 'true');
      } else {
        sessionStorage.removeItem('lh_password_recovery_active');
      }
    } catch {}
    this.notifyRecoverySubscribers(active);
  }

  /**
   * Inspects current browser URL for Supabase Auth recovery tokens, PKCE codes, or error states.
   * Handles exchangeCodeForSession if PKCE code parameter (?code=...) is found.
   */
  public async checkPasswordRecoveryUrl(): Promise<{ isRecovery: boolean; error: string | null }> {
    if (typeof window === 'undefined') {
      return { isRecovery: false, error: null };
    }

    const searchParams = new URLSearchParams(window.location.search);
    const hashString = window.location.hash.startsWith('#') 
      ? window.location.hash.substring(1) 
      : window.location.hash;
    const hashParams = new URLSearchParams(hashString);

    // 1. Check for errors passed by Supabase Auth (e.g., otp_expired or access_denied)
    const errorParam = searchParams.get('error') || hashParams.get('error');
    const errorCode = searchParams.get('error_code') || hashParams.get('error_code');
    const errorDesc = searchParams.get('error_description') || hashParams.get('error_description');

    if (errorParam || errorCode || errorDesc) {
      const decodedDesc = errorDesc ? decodeURIComponent(errorDesc).replace(/\+/g, ' ') : null;
      let friendlyError = decodedDesc || 'The password reset link is invalid or has expired.';
      if (errorCode === 'otp_expired' || friendlyError.toLowerCase().includes('expired')) {
        friendlyError = 'The password reset link has expired or has already been used. Please request a new password reset email.';
      }
      this.isPasswordRecoveryActive = true;
      this.notifyRecoverySubscribers(true);
      return { isRecovery: true, error: friendlyError };
    }

    // 2. Check for PKCE Authorization Code: ?code=...
    const code = searchParams.get('code');
    if (code) {
      this.isPasswordRecoveryActive = true;
      try { sessionStorage.setItem('lh_password_recovery_active', 'true'); } catch {}
      this.notifyRecoverySubscribers(true);

      if (!isSupabaseConfigured()) {
        return { isRecovery: false, error: 'Supabase credentials not configured.' };
      }

      // Pre-check: if detectSessionInUrl already successfully recovered the session, avoid redundant exchange error
      try {
        const { data: earlySession } = await supabase.auth.getSession();
        if (earlySession?.session?.user) {
          this.isPasswordRecoveryActive = true;
          try { sessionStorage.setItem('lh_password_recovery_active', 'true'); } catch {}
          this.notifyRecoverySubscribers(true);
          return { isRecovery: true, error: null };
        }
      } catch {
        // Continue to explicit exchange attempt
      }

      // Brief yield to allow in-flight detectSessionInUrl exchange to complete
      await new Promise((resolve) => setTimeout(resolve, 150));
      try {
        const { data: retrySession } = await supabase.auth.getSession();
        if (retrySession?.session?.user) {
          this.isPasswordRecoveryActive = true;
          try { sessionStorage.setItem('lh_password_recovery_active', 'true'); } catch {}
          this.notifyRecoverySubscribers(true);
          return { isRecovery: true, error: null };
        }
      } catch {}

      try {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          // If code was already exchanged by detectSessionInUrl, check if session is active
          const { data: sessionData } = await supabase.auth.getSession();
          if (sessionData?.session?.user) {
            this.isPasswordRecoveryActive = true;
            try { sessionStorage.setItem('lh_password_recovery_active', 'true'); } catch {}
            this.notifyRecoverySubscribers(true);
            return { isRecovery: true, error: null };
          }
          return { 
            isRecovery: true, 
            error: error.message.toLowerCase().includes('expired') || error.message.toLowerCase().includes('both')
              ? 'The password reset link has expired or has already been used. Please request a new password reset email.'
              : error.message 
          };
        }

        if (data?.session) {
          this.isPasswordRecoveryActive = true;
          try { sessionStorage.setItem('lh_password_recovery_active', 'true'); } catch {}
          this.notifyRecoverySubscribers(true);
          return { isRecovery: true, error: null };
        }
      } catch (err: unknown) {
        // Fallback check before surfacing error
        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData?.session?.user) {
          this.isPasswordRecoveryActive = true;
          try { sessionStorage.setItem('lh_password_recovery_active', 'true'); } catch {}
          this.notifyRecoverySubscribers(true);
          return { isRecovery: true, error: null };
        }
        return { isRecovery: true, error: (err as Error).message || 'Failed to exchange verification code.' };
      }
    }

    // 3. Check for implicit recovery flow in hash or search
    const type = hashParams.get('type') || searchParams.get('type');
    if (type === 'recovery') {
      this.isPasswordRecoveryActive = true;
      try { sessionStorage.setItem('lh_password_recovery_active', 'true'); } catch {}
      this.notifyRecoverySubscribers(true);
      return { isRecovery: true, error: null };
    }

    // 4. Check if auth listener or storage already flagged recovery active
    if (this.isPasswordRecoveryActive || this.isRecoverySession()) {
      return { isRecovery: true, error: null };
    }

    return { isRecovery: false, error: null };
  }

  /**
   * Identifies the role of the user in the active recovery session.
   */
  public async getRecoveryUserRole(): Promise<'admin' | 'technician' | 'customer' | null> {
    try {
      const { data } = await supabase.auth.getSession();
      if (!data?.session?.user) return null;

      const profile = await bffFetch<{ role: 'admin' | 'technician' | 'customer' }>('/me');
      return profile.role;
    } catch {
      return null;
    }
  }

  /**
   * Universal password update method that safely detects the recovery user's role,
   * performs strict admin privilege validation if updating an admin account,
   * and terminates the temporary session to require fresh login.
   */
  public async updateRecoveryPassword(newPassword: string): Promise<{ success: boolean; role: 'admin' | 'technician' | 'customer' }> {
    const cleanPassword = newPassword.trim();
    if (!cleanPassword || cleanPassword.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    if (!isSupabaseConfigured()) {
      if (isDemoModeAllowed()) {
        this.isPasswordRecoveryActive = false;
        this.notifyRecoverySubscribers(false);
        return { success: true, role: 'customer' };
      }
      throw new Error('Supabase credentials not configured.');
    }

    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData?.session?.user) {
      throw new Error('No active recovery session found. Please open the password reset link from your email again.');
    }

    const role = (await this.getRecoveryUserRole()) ?? 'customer';

    const { data, error } = await supabase.auth.updateUser({
      password: cleanPassword,
    });

    if (error) {
      throw new Error(error.message || 'Failed to update password.');
    }

    if (!data.user) {
      throw new Error('Supabase did not return updated user record. Please try again.');
    }

    this.isPasswordRecoveryActive = false;
    try { sessionStorage.removeItem('lh_password_recovery_active'); } catch {}
    this.notifyRecoverySubscribers(false);

    // Clean up recovery tokens from URL
    if (typeof window !== 'undefined') {
      const cleanPath = role === 'admin' ? '/admin' : role === 'technician' ? '/technician' : '/login';
      window.history.replaceState({}, document.title, cleanPath);
    }

    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('SignOut after recovery password reset note:', e);
    }

    this.notifySubscribers(null);
    return { success: true, role };
  }

  /**
   * Securely updates administrator profile (display name, email) via Supabase Auth.
   * Updates only metadata; does not touch password or role.
   */
  public async updateAdminProfile(displayName: string, email: string): Promise<void> {
    if (!isSupabaseConfigured()) {
      return; // local demo: state only
    }
    const payload: { data?: Record<string, any>; email?: string } = {
      data: { fullName: displayName.trim(), displayName: displayName.trim() },
    };
    if (email && email.trim()) {
      payload.email = email.trim().toLowerCase();
    }
    const { error } = await supabase.auth.updateUser(payload);
    if (error) {
      throw new Error(error.message || 'Failed to update admin profile.');
    }
  }

  /**
   * Securely updates administrator password via Supabase Auth updateUser.
   * Requires a valid, active password recovery or authenticated session.
   */
  public async updateAdminPassword(newPassword: string): Promise<void> {
    const cleanPassword = newPassword.trim();
    if (!cleanPassword || cleanPassword.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    if (!isSupabaseConfigured()) {
      if (isDemoModeAllowed()) {
        this.isPasswordRecoveryActive = false;
        this.notifyRecoverySubscribers(false);
        return; // Dev simulation
      }
      throw new Error('Supabase credentials not configured. Cannot update password.');
    }

    // Verify recovery or active session exists
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData?.session?.user) {
      throw new Error('No active recovery session found. Please open the password reset link from your email again.');
    }

    const sessionUser = sessionData.session.user;
    const isAdmin = await this.isUserAdmin(sessionUser);
    if (!isAdmin) {
      await supabase.auth.signOut();
      this.isPasswordRecoveryActive = false;
      this.notifyRecoverySubscribers(false);
      throw new Error('403 Forbidden: Access denied. This account does not possess administrator privileges.');
    }

    // Execute genuine password update in Supabase Auth
    const { data, error } = await supabase.auth.updateUser({
      password: cleanPassword,
    });

    if (error) {
      throw new Error(error.message || 'Failed to update administrator password.');
    }

    if (!data.user) {
      throw new Error('Supabase did not return updated user record. Please try again.');
    }

    // Successfully updated!
    this.isPasswordRecoveryActive = false;
    try { sessionStorage.removeItem('lh_password_recovery_active'); } catch {}
    this.notifyRecoverySubscribers(false);

    // Clean up URL parameters (remove code, hash tokens) so browser reload doesn't trigger recovery again
    if (typeof window !== 'undefined') {
      const cleanUrl = window.location.pathname.includes('/admin') ? '/admin' : window.location.pathname;
      window.history.replaceState({}, document.title, cleanUrl);
    }

    // Sign out to enforce fresh login with the new password
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('SignOut after password reset note:', e);
    }

    this.notifySubscribers(null);
  }

  // ===============================================================
  // TECHNICIAN AUTHENTICATION (SUPABASE AUTH & DEMO ISOLATION)
  // ===============================================================

  /**
   * Registers a technician with Supabase Auth using verified Phone SMS OTP
   * without requiring an email address.
   */
  public async registerTechnicianWithPhoneOtp(
    confirmation: ConfirmationResult | null,
    otpCode: string,
    password?: string,
    optionalEmail?: string
  ): Promise<AppAuthUser> {
    if (!confirmation || !otpCode) {
      throw new Error('Please enter the 6-digit verification code sent to your mobile.');
    }

    // 1. Verify SMS OTP via Supabase Auth (or demo isolation)
    const verifiedUser = await this.verifyOtp(confirmation, otpCode);

    // 2. If an optional password or optional email was provided and Supabase is configured, update user credentials
    if (isSupabaseConfigured() && !verifiedUser.isDemo) {
      const updatePayload: { password?: string; email?: string; data?: Record<string, any> } = {
        data: { role: 'technician' },
      };
      if (password && password.length >= 8) {
        updatePayload.password = password.trim();
      }
      if (optionalEmail && optionalEmail.trim()) {
        updatePayload.email = optionalEmail.trim().toLowerCase();
      }

      try {
        const { error: updateErr } = await supabase.auth.updateUser(updatePayload);
        if (updateErr) {
          console.warn('Optional credentials update note:', updateErr.message);
        }
      } catch (err) {
        console.warn('Optional credentials update exception:', err);
      }
    }

    return verifiedUser;
  }

  /**
   * Registers a technician with Supabase Auth via email credentials
   */
  public async registerTechnicianAuth(email: string, password: string): Promise<AppAuthUser> {
    if (!email || !password || password.length < 8) {
      throw new Error('Technician registration requires a valid email and password (minimum 8 characters).');
    }

    if (!isSupabaseConfigured()) {
      throw new Error('Supabase credentials not configured. Please configure your live environment variables.');
    }

    const trimmedEmail = email.trim().toLowerCase();

    const { data, error } = await supabase.auth.signUp({
      email: trimmedEmail,
      password,
      options: {
        data: {
          role: 'technician',
        },
      },
    });

    if (error || !data.user) {
      throw new Error(error?.message || 'Failed to register technician credentials.');
    }

    // In Supabase GoTrue, when an email is already registered, signUp returns a user with empty identities.
    // Prevent using an uncommitted/existing user reference for profile creation.
    if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      // Attempt to establish session with the existing account using provided password
      const { data: existingSignIn, error: existingErr } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (existingErr || !existingSignIn?.user || !existingSignIn?.session) {
        throw new Error('This email is already registered with an account. Please log in with your existing password or use a different email.');
      }

      return this.mapSupabaseUser(existingSignIn.user);
    }

    // For new signups, ensure active authenticated session is established before profile insertion
    if (!data.session) {
      const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (signInErr || !signInData?.session) {
        if (signInErr?.message?.toLowerCase().includes('email not confirmed')) {
          throw new Error('Account created! A confirmation email has been dispatched. Please confirm your email address before partner profile registration.');
        }
        // Fallback session check
        const { data: curSession } = await supabase.auth.getSession();
        if (!curSession?.session?.user) {
          throw new Error('Registration completed but an active authentication session could not be established. Please log in directly.');
        }
      }
    }

    return this.mapSupabaseUser(data.user);
  }

  /**
   * Logs in a technician via Supabase Auth using either registered Email or Phone number
   */
  public async loginTechnicianAuth(identifier: string, password: string): Promise<AppAuthUser> {
    if (!identifier || !password) {
      throw new Error('Please enter both your registered Phone/Email and Password.');
    }

    if (!isSupabaseConfigured()) {
      throw new Error(
        'Supabase credentials not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local to log in.'
      );
    }

    const trimmed = identifier.trim();
    const isEmail = trimmed.includes('@');

    let signInCredentials: { email?: string; phone?: string; password: string };
    if (isEmail) {
      signInCredentials = { email: trimmed.toLowerCase(), password };
    } else {
      const cleanPhone = trimmed.replace(/\D/g, '').slice(-10);
      signInCredentials = { phone: `+91${cleanPhone}`, password };
    }

    const { data, error } = await supabase.auth.signInWithPassword(signInCredentials as any);

    if (error || !data.user) {
      throw new Error(error?.message || 'Invalid technician credentials. Access denied.');
    }

    const mapped = this.mapSupabaseUser(data.user);
    this.currentDemoUser = null;
    this.notifySubscribers(mapped);
    return mapped;
  }

  /**
   * Development-only one-click technician demo login for localhost testing.
   * Strictly blocked in production builds.
   */
  public loginDemoTechnician(): AppAuthUser {
    if (!isDemoModeAllowed()) {
      throw new Error('403 Forbidden: Demo authentication is strictly disabled in production.');
    }

    const demoTech: AppAuthUser = {
      id: 'tech-demo-sandbox',
      uid: 'tech-demo-sandbox',
      email: 'ramesh.electrician.demo@clrservices.local',
      phone: '9848012345',
      phoneNumber: '9848012345',
      displayName: 'Ramesh Babu (Demo Electrician)',
      role: 'technician',
      isDemo: true,
      user_metadata: {
        fullName: 'Ramesh Babu (Demo Electrician)',
        phoneNumber: '9848012345',
        trade: 'Electrical Repairs',
        neighborhood: 'Perala',
        status: 'Approved',
        availability: 'Available',
      },
      getIdTokenResult: async () => ({ claims: { role: 'technician', isDemo: true } }),
      getIdToken: async () => 'mock-demo-tech-jwt',
    };

    this.currentDemoUser = demoTech;
    this.notifySubscribers(demoTech);
    return demoTech;
  }

  /**
   * Dispatches password reset email to technician
   */
  public async sendTechnicianPasswordReset(email: string): Promise<void> {
    if (!email || !email.includes('@')) {
      throw new Error('Please enter a valid technician email address.');
    }

    if (!isSupabaseConfigured()) {
      if (isDemoModeAllowed()) return;
      throw new Error('Supabase credentials not configured.');
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/technician` : undefined,
    });

    if (error) {
      throw new Error(error.message || 'Failed to dispatch technician password reset email.');
    }
  }

  /**
   * Securely updates technician password via Supabase Auth updateUser
   */
  public async updateTechnicianPassword(newPassword: string): Promise<void> {
    const cleanPassword = newPassword.trim();
    if (!cleanPassword || cleanPassword.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    if (!isSupabaseConfigured()) {
      if (isDemoModeAllowed()) {
        this.isPasswordRecoveryActive = false;
        this.notifyRecoverySubscribers(false);
        return;
      }
      throw new Error('Supabase credentials not configured.');
    }

    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData?.session?.user) {
      throw new Error('No active recovery session found. Please open the password reset link from your email again.');
    }

    const { data, error } = await supabase.auth.updateUser({
      password: cleanPassword,
    });

    if (error) {
      throw new Error(error.message || 'Failed to update technician password.');
    }

    if (!data.user) {
      throw new Error('Supabase did not return updated user record. Please try again.');
    }

    this.isPasswordRecoveryActive = false;
    try { sessionStorage.removeItem('lh_password_recovery_active'); } catch {}
    this.notifyRecoverySubscribers(false);

    if (typeof window !== 'undefined') {
      window.history.replaceState({}, document.title, '/technician');
    }

    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('SignOut after technician password reset note:', e);
    }
    this.notifySubscribers(null);
  }

  /**
   * Dispatches password reset email to customer via Supabase Auth
   */
  public async sendCustomerPasswordReset(email: string): Promise<void> {
    if (!email || !email.includes('@')) {
      throw new Error('Please enter a valid customer email address.');
    }

    if (!isSupabaseConfigured()) {
      if (isDemoModeAllowed()) return;
      throw new Error('Supabase credentials not configured.');
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/customer` : undefined,
    });

    if (error) {
      throw new Error(error.message || 'Failed to dispatch customer password reset email.');
    }
  }

  /**
   * Securely updates customer password via Supabase Auth updateUser
   */
  public async updateCustomerPassword(newPassword: string): Promise<void> {
    const cleanPassword = newPassword.trim();
    if (!cleanPassword || cleanPassword.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    if (!isSupabaseConfigured()) {
      if (isDemoModeAllowed()) {
        this.isPasswordRecoveryActive = false;
        this.notifyRecoverySubscribers(false);
        return;
      }
      throw new Error('Supabase credentials not configured.');
    }

    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData?.session?.user) {
      throw new Error('No active recovery session found. Please open the password reset link from your email again.');
    }

    const { data, error } = await supabase.auth.updateUser({
      password: cleanPassword,
    });

    if (error) {
      throw new Error(error.message || 'Failed to update customer password.');
    }

    if (!data.user) {
      throw new Error('Supabase did not return updated user record. Please try again.');
    }

    this.isPasswordRecoveryActive = false;
    try { sessionStorage.removeItem('lh_password_recovery_active'); } catch {}
    this.notifyRecoverySubscribers(false);

    if (typeof window !== 'undefined') {
      window.history.replaceState({}, document.title, '/customer');
    }

    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('SignOut after customer password reset note:', e);
    }
    this.notifySubscribers(null);
  }

  /**
   * Sign out current user from all sessions
   */
  public async logout(): Promise<void> {
    this.activeConfirmation = null;
    this.currentDemoUser = null;
    this.currentUser = null;
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('Supabase signOut note:', e);
    }
    this.notifySubscribers(null);
  }

  /**
   * Returns current authenticated user (or active dev demo user)
   */
  public getCurrentUser(): AppAuthUser | null {
    if (this.currentDemoUser) {
      return this.currentDemoUser;
    }
    return this.currentUser;
  }

  /**
   * Get fresh token
   */
  public async getIdToken(_forceRefresh = false): Promise<string | null> {
    if (this.currentDemoUser) {
      return 'mock-demo-jwt-token';
    }
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || null;
  }

  /**
   * Subscribe to auth changes and ensure session restoration if pending
   */
  public subscribe(callback: AuthStateSubscriber): () => void {
    this.subscribers.add(callback);
    const existing = this.getCurrentUser();
    if (existing) {
      callback(existing);
    } else {
      this.restoreSession().catch(() => {});
    }

    return () => {
      this.subscribers.delete(callback);
    };
  }
}

export const authService = new AuthService();
export { isSupabaseConfigured, isDemoModeAllowed, getSupabaseConfigStatus };





