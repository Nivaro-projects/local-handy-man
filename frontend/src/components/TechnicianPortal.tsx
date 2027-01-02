import React, { useState, useEffect, useCallback, useRef } from 'react';
import { CheckCircle2, KeyRound, X, ShieldAlert, Mail, Loader2 } from 'lucide-react';
import { 
  BookingRecord, 
  BookingStatus,
  Neighborhood, 
  ServiceCategory, 
  TechnicianAvailability, 
  TechnicianRecord, 
  TechnicianRegistrationData 
} from '../types';
import { technicianService } from '../services/technicianService';
import { useServices } from '../services/serviceCatalog';
import { bookingService, jobStepsFrom } from '../services/bookingService';
import { AuthShell } from './auth/AuthShell';
import { TechnicianHome } from './technician/TechnicianHome';
import { TechnicianMenu } from './technician/TechnicianMenu';
import { TechnicianWelcome } from './technician/TechnicianWelcome';
import { LogoutDialog } from './account/LogoutDialog';
import { AuthNote, CodeField, OutlineField, SecretField } from './auth/AuthFields';
import { ConsentCheck, PolicyLink } from './ConsentCheck';
import { navigateTo } from '../lib/navigate';
import { startOtpWidget } from '../services/msg91Service';
import { newPasswordProblem } from '../lib/newPassword';
import { authService, ConfirmationResult } from '../services/authService';
import { supabase, isSupabaseConfigured, isDemoModeAllowed } from '../services/supabase';
import { clearCachedCustomerData } from '../services/clearCachedData';

interface TechnicianPortalProps {
  onBackToHome?: () => void;
  initialTab?: 'login' | 'register';
}

const NEIGHBORHOODS: Neighborhood[] = [
  'Paparajuthota',
  'Perala',
  'Kothapeta',
  'Srinivas Colony',
  'Vadarevu',
];

export const TechnicianPortal: React.FC<TechnicianPortalProps> = ({ 
  onBackToHome,
  initialTab 
}) => {
  // Current logged in technician
  const [currentTech, setCurrentTech] = useState<TechnicianRecord | null>(() => {
    return technicianService.getCurrentTechnician();
  });

  // Auth Tab: 'login' | 'register'
  const [authTab, setAuthTab] = useState<'login' | 'register'>(() => {
    if (typeof window !== 'undefined') {
      const search = window.location.search;
      const hash = window.location.hash;
      if (search.includes('tab=register') || search.includes('register') || hash.includes('register')) {
        return 'register';
      }
    }
    if (initialTab) return initialTab;
    return 'login';
  });

  useEffect(startOtpWidget, []);

  // Keep authTab in sync if initialTab or URL search changes
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const search = window.location.search;
      const hash = window.location.hash;
      if (search.includes('tab=register') || search.includes('register') || hash.includes('register')) {
        setAuthTab('register');
        return;
      }
    }
    if (initialTab) {
      setAuthTab(initialTab);
    }
  }, [initialTab]);

  // Login form state
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password');
  const [loginPhoneOrEmail, setLoginPhoneOrEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Technician Phone OTP login state
  const [techOtpPhone, setTechOtpPhone] = useState('');
  const [techOtpStep, setTechOtpStep] = useState<'phone' | 'otp'>('phone');
  const [techOtpCode, setTechOtpCode] = useState('');
  const [techConfirmation, setTechConfirmation] = useState<any>(null);
  const [techOtpCooldown, setTechOtpCooldown] = useState(0);

  // Forgot Password Modal state (Supabase Auth)
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmailOrPhone, setForgotEmailOrPhone] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetSentMessage, setResetSentMessage] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);

  // Modal focus management
  const forgotModalRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedElement = useRef<HTMLElement | null>(null);

  // Recovery Flow State (Supabase Auth)
  const [isRecoveryMode, setIsRecoveryMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const isTechPath = window.location.pathname.includes('/technician') || window.location.hash.includes('#technician');
      if (isTechPath) {
        const s = window.location.search;
        const h = window.location.hash;
        return s.includes('code=') || s.includes('type=recovery') || h.includes('type=recovery') || s.includes('error=') || h.includes('error=') || authService.isRecoveryMode();
      }
    }
    return false;
  });
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoverySuccess, setRecoverySuccess] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Register form state
  const services = useServices();
  const [regStep, setRegStep] = useState<'details' | 'otp'>('details');
  const [regData, setRegData] = useState<TechnicianRegistrationData>({
    fullName: '',
    phoneNumber: '',
    email: '',
    serviceCategory: '',
    neighborhood: 'Perala',
  });
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regOtpCode, setRegOtpCode] = useState('');
  const [regConfirmation, setRegConfirmation] = useState<ConfirmationResult | null>(null);
  const [regOtpCooldown, setRegOtpCooldown] = useState<number>(0);
  const [regErrors, setRegErrors] = useState<Record<string, string>>({});
  const [regConsent, setRegConsent] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);

  // Dashboard & Job States
  const [techBookings, setTechBookings] = useState<BookingRecord[]>([]);
  const [isLoadingBookings, setIsLoadingBookings] = useState(false);
  const [bookingsQueryError, setBookingsQueryError] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [justRegistered, setJustRegistered] = useState(false);

  // Sync current technician and subscribe to real-time technician changes
  useEffect(() => {
    technicianService.fetchFromSupabase().catch(() => {});

    // Proactively restore active technician session from persistence or Supabase session
    technicianService.restoreTechnicianSession().then((restored) => {
      if (restored) {
        setCurrentTech({ ...restored });
      }
    }).catch(() => {});

    const unsubTech = technicianService.subscribe(() => {
      const updated = technicianService.getCurrentTechnician();
      setCurrentTech(updated ? { ...updated } : null);
    });

    return () => unsubTech();
  }, []);

  // Listen to recovery session and check recovery parameters on mount
  useEffect(() => {
    const unsubRecovery = authService.onPasswordRecovery((active) => {
      const isTechPath = window.location.pathname.includes('/technician') || window.location.hash.includes('#technician');
      if (active && isTechPath) {
        setIsRecoveryMode(true);
      }
    });

    const verifyRecoveryUrl = async () => {
      const isTechPath = window.location.pathname.includes('/technician') || window.location.hash.includes('#technician');
      if (isTechPath) {
        const res = await authService.checkPasswordRecoveryUrl();
        if (res.isRecovery) {
          setIsRecoveryMode(true);
          if (res.error) {
            setRecoveryError(res.error);
          }
        }
      }
    };
    verifyRecoveryUrl();

    return () => {
      unsubRecovery();
    };
  }, []);

  // Load bookings for authenticated technician
  const loadBookings = useCallback(async () => {
    if (!currentTech) {
      setTechBookings([]);
      return;
    }

    setIsLoadingBookings(true);
    setBookingsQueryError(null);

    try {
      if (isSupabaseConfigured() && currentTech.supabaseUid) {
        const { data, error } = await supabase
          .from('bookings')
          .select('*')
          .eq('assigned_technician_id', currentTech.id)
          .order('created_at', { ascending: false });

        if (error) {
          throw new Error(error.message || 'We could not load your jobs.');
        }

        if (data) {
          const mapped: BookingRecord[] = data.map((row: any) => ({
            id: row.id,
            customerId: row.customer_id || undefined,
            customerDisplayId: row.customer_display_id || undefined,
            fullName: row.full_name,
            phoneNumber: row.phone,
            serviceCategory: row.service_category,
            neighborhood: row.neighborhood,
            address: row.address,
            description: row.description,
            preferredDate: row.preferred_date,
            timeSlot: row.time_slot,
            serviceRating: row.service_rating || 0,
            status: row.status as BookingStatus,
            assignedTechnicianId: row.assigned_technician_id || undefined,
            assignedTechnicianDisplayId: row.assigned_technician_display_id || undefined,
            finalBillAmount: row.final_bill_amount ? Number(row.final_bill_amount) : undefined,
            ...jobStepsFrom(row),
            createdAt: row.created_at,
            statusHistory: [
              {
                status: row.status,
                timestamp: row.created_at,
                note: `Current Status: ${row.status}`,
              }
            ],
          }));

          setTechBookings(mapped);
          return;
        }
      }

      // Local sandbox fallback
      const assigned = bookingService.getBookingsForTechnician(currentTech.id);
      setTechBookings(assigned);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to query technician jobs from database.';
      setBookingsQueryError(msg);
    } finally {
      setIsLoadingBookings(false);
    }
  }, [currentTech]);

  // Subscribe to real-time bookings assigned to this technician
  useEffect(() => {
    if (!currentTech) {
      setTechBookings([]);
      return;
    }

    loadBookings();

    const unsubBookings = bookingService.subscribe(() => {
      loadBookings();
    });

    return () => unsubBookings();
  }, [currentTech, loadBookings]);

  // Tick down OTP cooldowns
  useEffect(() => {
    if (techOtpCooldown > 0) {
      const timer = setTimeout(() => {
        setTechOtpCooldown((prev) => Math.max(0, prev - 1));
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [techOtpCooldown]);

  useEffect(() => {
    if (regOtpCooldown > 0) {
      const timer = setTimeout(() => {
        setRegOtpCooldown((prev) => Math.max(0, prev - 1));
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [regOtpCooldown]);

  // Modal focus management for password reset modal
  useEffect(() => {
    if (showForgotModal && forgotModalRef.current) {
      // Store the previously focused element
      previouslyFocusedElement.current = document.activeElement as HTMLElement;
      
      // Focus the first focusable element in the modal
      const focusableElements = forgotModalRef.current.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      const firstElement = focusableElements[0];
      firstElement?.focus();

      // Trap focus within modal
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Tab') {
          const focusableElements = forgotModalRef.current?.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          );
          const firstElement = focusableElements?.[0];
          const lastElement = focusableElements?.[focusableElements.length - 1];

          if (e.shiftKey && document.activeElement === firstElement) {
            e.preventDefault();
            lastElement?.focus();
          } else if (!e.shiftKey && document.activeElement === lastElement) {
            e.preventDefault();
            firstElement?.focus();
          }
        } else if (e.key === 'Escape') {
          setShowForgotModal(false);
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        window.removeEventListener('keydown', handleKeyDown);
        // Restore focus to the element that opened the modal
        previouslyFocusedElement.current?.focus();
      };
    }
  }, [showForgotModal]);

  // Handle Login via Password (Supabase Auth)
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    const identifier = loginPhoneOrEmail.trim();
    if (!identifier || !loginPassword) {
      setLoginError('Please enter both your registered Phone/Email and Password.');
      return;
    }

    setIsLoggingIn(true);
    try {
      let loginIdentifier = identifier;
      let matchedTech: TechnicianRecord | null = null;

      // If entered as phone number, find the registered technician
      if (/^[6-9]\d{9}$/.test(identifier.replace(/\D/g, '').slice(-10))) {
        const cleanPhone = identifier.replace(/\D/g, '').slice(-10);
        matchedTech = technicianService.findByPhone(cleanPhone);
        // If technician profile has a registered email, use it; otherwise use phone directly
        loginIdentifier = matchedTech?.email || cleanPhone;
      } else {
        matchedTech = technicianService.findByEmail(identifier);
      }

      // 1. Authenticate with Supabase Auth (supports email or phone number directly)
      const authUser = await authService.loginTechnicianAuth(loginIdentifier, loginPassword);

      // 2. Synchronize and retrieve the technician profile from Supabase
      const tech = await technicianService.syncTechnicianProfileOnLogin(authUser.uid, identifier);

      // 3. Handle missing profiles safely: do not create new accounts on login flow
      if (!tech) {
        await authService.logout();
        throw new Error('Access denied: No technician partner profile found for this account. Please register as a partner first.');
      }

      if (tech.status === 'Rejected') {
        setCurrentTech(tech);
        throw new Error(`Access restricted: Your technician application was not approved. ${tech.rejectedReason || ''}`);
      }

      setCurrentTech(tech);
      setLoginPhoneOrEmail('');
      setLoginPassword('');
    } catch (err: any) {
      setLoginError(err.message || 'Invalid technician credentials. Access denied.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Safe isolated demo technician login for localhost sandbox
  const handleQuickDemoSession = () => {
    try {
      setLoginError(null);
      const demoTech = technicianService.loginDemoTechnicianSession();
      // Seed demo jobs in sandbox for realistic display
      bookingService.seedDemoBookings('tech-demo-sandbox');
      setCurrentTech(demoTech);
      setNotification(`Logged in as demo partner: ${demoTech.fullName}`);
      setTimeout(() => setNotification(null), 4000);
    } catch (err: any) {
      setLoginError(err.message || 'Demo technician authentication failed.');
    }
  };

  // Handle Technician Phone OTP
  const handleSendTechOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoggingIn) return;
    setLoginError(null);

    const cleanPhone = techOtpPhone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setLoginError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setIsLoggingIn(true);
    try {
      const result = await authService.sendPhoneOtp(cleanPhone);
      setTechConfirmation(result);
      setTechOtpStep('otp');
      setTechOtpCooldown(60);
      setNotification(`Code sent to +91 ${cleanPhone}.`);
      setTimeout(() => setNotification(null), 4000);
    } catch (err: any) {
      setLoginError(err.message || 'Failed to dispatch verification SMS.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleVerifyTechOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoggingIn) return;
    setLoginError(null);

    const cleanCode = techOtpCode.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setLoginError('Please enter the 6-digit verification code.');
      return;
    }

    setIsLoggingIn(true);
    try {
      const authUser = await authService.verifyOtp(techConfirmation, cleanCode);
      const cleanPhone = techOtpPhone.replace(/\D/g, '').slice(-10);
      // Read from the database, so this also works on a phone that has never been used before.
      // Accounts that are not approved only reach the waiting screen (VIEW 2).
      const tech = await technicianService.syncTechnicianProfileOnLogin(authUser.uid, cleanPhone);
      if (!tech) {
        await authService.logout();
        throw new Error('This number is not registered as a technician. Please join as a partner first.');
      }

      setCurrentTech(tech);
      setTechOtpPhone('');
      setTechOtpCode('');
      setTechOtpStep('phone');
      setNotification(`Welcome back, ${tech.fullName}!`);
      setTimeout(() => setNotification(null), 4000);
    } catch (err: any) {
      setLoginError(err.message || 'Invalid or expired verification code.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Handle Forgot Password via Supabase Authentication
  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setResetSentMessage(null);

    const input = forgotEmailOrPhone.trim();
    if (!input) {
      setForgotError('Please enter your registered email or 10-digit mobile number.');
      return;
    }

    setIsSendingReset(true);
    try {
      const emailToSend = input;
      if (!input.includes('@')) {
        throw new Error('A reset link needs an email address. To reset with your phone, log in with an SMS code, open the menu and choose Password.');
      }

      await authService.sendTechnicianPasswordReset(emailToSend);
      setResetSentMessage(`A secure password reset link was sent to ${emailToSend}. Please open the link in your email to reset your credentials.`);
    } catch (err: any) {
      setForgotError(err.message || 'Failed to dispatch password reset email.');
    } finally {
      setIsSendingReset(false);
    }
  };

  // Secure Technician Password Update via Supabase Auth updateUser
  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);
    setRecoverySuccess(null);

    const cleanNew = newPassword.trim();
    const problem = newPasswordProblem(cleanNew);
    if (problem) {
      setRecoveryError(problem);
      return;
    }

    setIsUpdatingPassword(true);
    try {
      await authService.updateTechnicianPassword(cleanNew);
      setRecoverySuccess(
        'Password changed. Log in with the new one.'
      );
      setNewPassword('');
      setTimeout(() => {
        setIsRecoveryMode(false);
        setRecoverySuccess(null);
        setNotification('Password changed. Log in with the new one.');
        setTimeout(() => setNotification(null), 5000);
      }, 3500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update technician password.';
      setRecoveryError(msg);
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // Validate Register Form
  const validateReg = (): boolean => {
    const errors: Record<string, string> = {};

    if (!regData.fullName.trim() || regData.fullName.trim().length < 2) {
      errors.fullName = 'Full Name must be at least 2 characters.';
    }

    const cleanPhone = regData.phoneNumber.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      errors.phoneNumber = 'Enter a valid 10-digit Indian mobile number (e.g. 9876543210).';
    }

    if (regData.email && regData.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regData.email.trim())) {
      errors.email = 'Please enter a valid email address.';
    }

    if (!regData.serviceCategory) {
      errors.serviceCategory = 'Choose the work you do.';
    }

    if (!regData.neighborhood) {
      errors.neighborhood = 'Please select your primary locality.';
    }

    const passwordProblem = newPasswordProblem(regPassword);
    if (passwordProblem) {
      errors.password = passwordProblem;
    }

    if (!regConsent) {
      errors.general = 'Tick the box to join.';
    }

    setRegErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Step 1: Send SMS OTP for technician partner registration
  const handleInitiateRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRegistering) return;
    if (!validateReg()) return;

    const cleanPhone = regData.phoneNumber.replace(/\D/g, '').slice(-10);
    const cleanEmail = regData.email?.trim().toLowerCase() || null;

    // Check duplicate phone or email in registered technicians
    if (technicianService.findByPhone(cleanPhone)) {
      setRegErrors({ phoneNumber: `Mobile number +91 ${cleanPhone} is already registered as a technician.` });
      return;
    }
    if (cleanEmail && technicianService.findByEmail(cleanEmail)) {
      setRegErrors({ email: `Email ${cleanEmail} is already registered with a technician profile.` });
      return;
    }

    setIsRegistering(true);
    setRegErrors({});
    try {
      const result = await authService.sendPhoneOtp(cleanPhone);
      setRegConfirmation(result);
      setRegStep('otp');
      setRegOtpCooldown(60);
      setNotification(`Code sent to +91 ${cleanPhone}.`);
      setTimeout(() => setNotification(null), 4000);
    } catch (err: any) {
      setRegErrors({ general: err.message || 'Failed to dispatch verification SMS.' });
    } finally {
      setIsRegistering(false);
    }
  };

  // Step 2: Verify SMS OTP & Create Partner Application with normalized email (null if omitted)
  const handleVerifyRegisterOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRegistering) return;
    setRegErrors({});

    const cleanCode = regOtpCode.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setRegErrors({ otp: 'Please enter the 6-digit verification code.' });
      return;
    }

    setIsRegistering(true);
    try {
      const cleanPhone = regData.phoneNumber.replace(/\D/g, '').slice(-10);
      const normalizedEmail = regData.email?.trim() || null;

      // 1. Verify Phone OTP with Supabase Auth to establish authenticated session
      const authUser = await authService.registerTechnicianWithPhoneOtp(
        regConfirmation,
        cleanCode,
        regPassword.trim() || undefined,
        normalizedEmail || undefined
      );

      // 2. Register technician profile with normalized email (null if omitted, never placeholder fake emails)
      const tech = await technicianService.registerTechnician({
        ...regData,
        phoneNumber: cleanPhone,
        email: normalizedEmail || undefined,
      }, authUser.uid);

      setCurrentTech(tech);
      setJustRegistered(true);
      setRegStep('details');
      setRegOtpCode('');
      setRegPassword('');
    } catch (err: any) {
      setRegErrors({ otp: err.message || 'Registration verification failed. Please check the code and try again.' });
    } finally {
      setIsRegistering(false);
    }
  };

  const [askingLogout, setAskingLogout] = useState(false);
  const logoutDialog = (
    <LogoutDialog open={askingLogout} onCancel={() => setAskingLogout(false)} onLogout={() => void handleLogout()} />
  );

  // Handle Logout
  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch (e) {
      console.warn('Error signing out from auth service:', e);
    }
    technicianService.logout();
    setMenuOpen(false);
    setJustRegistered(false);
    clearCachedCustomerData();
    setCurrentTech(null);
    setLoginError(null);
    setTechBookings([]);
  };

  // Saved in the database first. The dashboard shows any problem.
  const handleToggleDuty = async () => {
    if (!currentTech) return;
    const next: TechnicianAvailability = currentTech.availability === 'Available' ? 'Offline' : 'Available';
    setCurrentTech({ ...(await technicianService.setAvailabilityAsync(currentTech.id, next)) });
  };

  const handleNavigateHome = () => {
    if (onBackToHome) onBackToHome();
    else navigateTo('/');
  };

  const submitClass =
    'nv-push w-full h-[54px] px-6 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-lg font-semibold cursor-pointer flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed';
  const linkClass =
    'py-2 text-base font-medium text-ink underline underline-offset-4 decoration-hairline hover:decoration-ink cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

  // =========================================================================
  // VIEW: RECOVERY SCREEN (When Technician opens email reset link)
  // =========================================================================
  if (isRecoveryMode) {
    return (
      <AuthShell scene="technician" reloadHome>
        <h1 className="text-[40px] sm:text-5xl font-semibold leading-[1.05]">Set a new password</h1>
        <p className="mt-3 text-lg text-ink-secondary leading-snug">For your Nivaro technician account.</p>

        {recoverySuccess ? (
          <div className="mt-8 space-y-6">
            <AuthNote tone="ok">{recoverySuccess}</AuthNote>
            <button
              type="button"
              onClick={() => {
                setIsRecoveryMode(false);
                setRecoverySuccess(null);
              }}
              className={submitClass}
            >
              Return to technician login
            </button>
          </div>
        ) : (
          <form onSubmit={handleResetPasswordSubmit} className="mt-8 space-y-5" noValidate>
            <SecretField
              id="tech-new-password"
              label="New password"
              value={newPassword}
              onChange={(v) => {
                setNewPassword(v);
                if (recoveryError) setRecoveryError(null);
              }}
              shown={showNewPassword}
              onShownChange={setShowNewPassword}
              autoComplete="new-password"
              invalid={!!recoveryError}
              describedBy={recoveryError ? 'tech-recovery-error' : undefined}
            />
            {recoveryError && <AuthNote tone="error" id="tech-recovery-error">{recoveryError}</AuthNote>}
            {recoveryError?.toLowerCase().includes('expired') && (
              <button
                type="button"
                onClick={() => {
                  setIsRecoveryMode(false);
                  setRecoveryError(null);
                  setShowForgotModal(true);
                }}
                className={linkClass}
              >
                Request a new password reset email
              </button>
            )}
            <button type="submit" disabled={isUpdatingPassword} className={submitClass}>
              {isUpdatingPassword && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
              <span>{isUpdatingPassword ? 'Saving password' : 'Save password'}</span>
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={() => {
            setIsRecoveryMode(false);
            setRecoveryError(null);
            setRecoverySuccess(null);
          }}
          className={`${linkClass} mt-5`}
        >
          Back to technician sign in
        </button>
      </AuthShell>
    );
  }

  // =========================================================================
  // VIEW 1: AUTHENTICATION (When No Technician Logged In)
  // =========================================================================
  if (!currentTech) {
    const waitingForCode =
      (authTab === 'login' && loginMethod === 'otp' && techOtpStep === 'otp') ||
      (authTab === 'register' && regStep === 'otp');

    return (
      <>
      <AuthShell
        scene="technician"
        footer={
          <p>
            Looking for a repair at home?{' '}
            <button type="button" onClick={handleNavigateHome} className={linkClass}>
              Go to the customer website
            </button>
          </p>
        }
      >
        <h1 className="text-[40px] sm:text-5xl font-semibold leading-[1.05]">
          {waitingForCode ? 'Enter the code' : authTab === 'register' ? 'Join as a professional' : 'Technician log in'}
        </h1>
        {!waitingForCode && (
          <p className="mt-3 text-lg text-ink-secondary leading-snug">
            {authTab === 'register'
              ? 'Tell us about your work. Our team checks every application before sending jobs.'
              : 'See your jobs for today and update them as you go.'}
          </p>
        )}

        {notification && <AuthNote tone="ok" className="mt-5">{notification}</AuthNote>}

        {!waitingForCode && (
          <div className="nv-switch mt-7" role="tablist" aria-label="Technician authentication" data-second={authTab === 'register' || undefined}>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'login'}
              onClick={() => { setAuthTab('login'); setLoginError(null); }}
            >
              Log in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'register'}
              onClick={() => { setAuthTab('register'); setRegErrors({}); }}
            >
              Join as partner
            </button>
          </div>
        )}

        {/* LOG IN WITH A PASSWORD */}
        {authTab === 'login' && loginMethod === 'password' && (
          <form onSubmit={handleLoginSubmit} className="mt-7 space-y-5" noValidate>
            <div>
              <label htmlFor="login-phone-email" className="nv-label">Registered mobile or email</label>
              <OutlineField>
                <input
                  id="login-phone-email"
                  type="text"
                  value={loginPhoneOrEmail}
                  onChange={(e) => setLoginPhoneOrEmail(e.target.value)}
                  placeholder="Mobile number or email"
                  autoComplete="username"
                  autoCapitalize="none"
                  required
                  aria-describedby={loginError ? 'login-error' : undefined}
                  aria-invalid={loginError ? 'true' : 'false'}
                />
              </OutlineField>
            </div>

            <SecretField
              id="login-password"
              toggleId="login-password-toggle"
              label="Password"
              value={loginPassword}
              onChange={setLoginPassword}
              shown={showLoginPassword}
              onShownChange={setShowLoginPassword}
              autoComplete="current-password"
              placeholder="Your password"
              invalid={!!loginError}
              describedBy={loginError ? 'login-error' : undefined}
            />

            {loginError && <AuthNote tone="error" id="login-error">{loginError}</AuthNote>}

            <button type="submit" disabled={isLoggingIn} className={submitClass}>
              <span>{isLoggingIn ? 'Logging in' : 'Log in'}</span>
            </button>

            <div className="flex flex-wrap justify-between gap-x-6">
              <button
                type="button"
                onClick={() => { setLoginMethod('otp'); setLoginError(null); setTechOtpStep('phone'); }}
                className={linkClass}
              >
                Use an SMS code instead
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowForgotModal(true);
                  setForgotEmailOrPhone(loginPhoneOrEmail);
                  setForgotError(null);
                  setResetSentMessage(null);
                }}
                className={linkClass}
              >
                Forgot password?
              </button>
            </div>
          </form>
        )}

        {/* LOG IN WITH AN SMS CODE: THE NUMBER */}
        {authTab === 'login' && loginMethod === 'otp' && techOtpStep === 'phone' && (
          <form onSubmit={handleSendTechOtp} className="mt-7 space-y-5" noValidate>
            <div>
              <label htmlFor="tech-otp-phone" className="nv-label">Registered mobile number</label>
              <OutlineField progress={techOtpPhone.length / 10}>
                <span className="mr-3 text-lg font-medium select-none">+91</span>
                <input
                  id="tech-otp-phone"
                  className="nv-digits"
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={techOtpPhone}
                  onChange={(e) => setTechOtpPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="Enter your number"
                  autoComplete="tel-national"
                  maxLength={10}
                  required
                  aria-describedby={loginError ? 'login-error' : 'tech-otp-hint'}
                  aria-invalid={loginError ? 'true' : 'false'}
                />
              </OutlineField>
              <p id="tech-otp-hint" className="nv-hint">For approved technicians. We send a 6-digit code by SMS.</p>
            </div>
            {loginError && <AuthNote tone="error" id="login-error">{loginError}</AuthNote>}
            <button
              type="submit"
              disabled={isLoggingIn || techOtpPhone.replace(/\D/g, '').length !== 10}
              className={submitClass}
            >
              <span>{isLoggingIn ? 'Sending code' : 'Send code'}</span>
            </button>
            <button type="button" onClick={() => { setLoginMethod('password'); setLoginError(null); }} className={linkClass}>
              Use your password instead
            </button>
          </form>
        )}

        {/* LOG IN WITH AN SMS CODE: THE CODE */}
        {authTab === 'login' && loginMethod === 'otp' && techOtpStep === 'otp' && (
          <form onSubmit={handleVerifyTechOtp} className="mt-3 space-y-5" noValidate>
            <p className="text-lg text-ink-secondary">
              Sent to +91 {techOtpPhone.replace(/\D/g, '').slice(-10)}.{' '}
              <button
                type="button"
                onClick={() => { setTechOtpStep('phone'); setTechOtpCode(''); setLoginError(null); }}
                className={linkClass}
              >
                Edit number
              </button>
            </p>
            <div>
              <label htmlFor="tech-otp-code" className="nv-label">6-digit code</label>
              <CodeField
                id="tech-otp-code"
                value={techOtpCode}
                onChange={setTechOtpCode}
                invalid={!!loginError}
                describedBy={loginError ? 'login-error' : undefined}
                autoFocus
              />
            </div>
            {loginError && <AuthNote tone="error" id="login-error">{loginError}</AuthNote>}
            <button type="submit" disabled={isLoggingIn || techOtpCode.trim().length !== 6} className={submitClass}>
              <span>{isLoggingIn ? 'Checking code' : 'Log in'}</span>
            </button>
            {techOtpCooldown > 0 ? (
              <p className="py-2 text-base text-ink-secondary tabular-nums">You can ask for a new code in {techOtpCooldown}s</p>
            ) : (
              <button type="button" onClick={handleSendTechOtp} disabled={isLoggingIn} className={linkClass}>
                Resend code
              </button>
            )}
          </form>
        )}

        {/* Quick Demo Technician Login (local developer sandbox only) */}
        {authTab === 'login' && isDemoModeAllowed() && (
          <button type="button" onClick={handleQuickDemoSession} className={`${linkClass} mt-3`}>
            Quick demo technician login (developers)
          </button>
        )}

        {/* REGISTRATION: DETAILS */}
        {authTab === 'register' && regStep === 'details' && (
          <form onSubmit={handleInitiateRegister} className="mt-7 space-y-5" noValidate>
            <div>
              <label htmlFor="reg-full-name" className="nv-label">Full name</label>
              <OutlineField>
                <input
                  id="reg-full-name"
                  type="text"
                  value={regData.fullName}
                  onChange={(e) => setRegData({ ...regData, fullName: e.target.value })}
                  placeholder="Ramesh Kumar"
                  autoComplete="name"
                  aria-describedby={regErrors.fullName ? 'reg-full-name-error' : undefined}
                  aria-invalid={regErrors.fullName ? 'true' : 'false'}
                />
              </OutlineField>
              {regErrors.fullName && <p id="reg-full-name-error" className="nv-hint nv-hint-strong">{regErrors.fullName}</p>}
            </div>

            <div>
              <label htmlFor="reg-phone" className="nv-label">Mobile number</label>
              <OutlineField progress={Math.min(10, regData.phoneNumber.replace(/\D/g, '').length) / 10}>
                <span className="mr-3 text-lg font-medium select-none">+91</span>
                <input
                  id="reg-phone"
                  className="nv-digits"
                  type="tel"
                  inputMode="numeric"
                  value={regData.phoneNumber}
                  onChange={(e) => setRegData({ ...regData, phoneNumber: e.target.value })}
                  placeholder="Enter your number"
                  autoComplete="tel-national"
                  maxLength={10}
                  aria-describedby={regErrors.phoneNumber ? 'reg-phone-error' : undefined}
                  aria-invalid={regErrors.phoneNumber ? 'true' : 'false'}
                />
              </OutlineField>
              {regErrors.phoneNumber && <p id="reg-phone-error" className="nv-hint nv-hint-strong">{regErrors.phoneNumber}</p>}
            </div>

            <div>
              <label htmlFor="reg-email" className="nv-label">
                Email <span className="font-normal text-ink-secondary">(optional)</span>
              </label>
              <OutlineField>
                <input
                  id="reg-email"
                  type="email"
                  value={regData.email}
                  onChange={(e) => setRegData({ ...regData, email: e.target.value })}
                  placeholder="ramesh@example.com"
                  autoComplete="email"
                  aria-describedby={regErrors.email ? 'reg-email-error' : undefined}
                  aria-invalid={regErrors.email ? 'true' : 'false'}
                />
              </OutlineField>
              {regErrors.email && <p id="reg-email-error" className="nv-hint nv-hint-strong">{regErrors.email}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-5">
              <div>
                <label htmlFor="reg-specialization" className="nv-label">Your work</label>
                <OutlineField>
                  <select
                    id="reg-specialization"
                    value={regData.serviceCategory}
                    onChange={(e) => setRegData({ ...regData, serviceCategory: e.target.value as ServiceCategory })}
                    aria-describedby={regErrors.serviceCategory ? 'reg-specialization-error' : undefined}
                    aria-invalid={regErrors.serviceCategory ? 'true' : 'false'}
                  >
                    <option value="" disabled>Choose</option>
                    {services.filter((s) => s.is_active).map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
                  </select>
                </OutlineField>
                {regErrors.serviceCategory && <p id="reg-specialization-error" className="nv-hint nv-hint-strong">{regErrors.serviceCategory}</p>}
              </div>
              <div>
                <label htmlFor="reg-locality" className="nv-label">Your area</label>
                <OutlineField>
                  <select
                    id="reg-locality"
                    value={regData.neighborhood}
                    onChange={(e) => setRegData({ ...regData, neighborhood: e.target.value as Neighborhood })}
                    aria-describedby={regErrors.neighborhood ? 'reg-locality-error' : undefined}
                    aria-invalid={regErrors.neighborhood ? 'true' : 'false'}
                  >
                    {NEIGHBORHOODS.map((nh) => (
                      <option key={nh} value={nh}>{nh}</option>
                    ))}
                  </select>
                </OutlineField>
                {regErrors.neighborhood && <p id="reg-locality-error" className="nv-hint nv-hint-strong">{regErrors.neighborhood}</p>}
              </div>
            </div>

            <SecretField
              id="reg-password"
              toggleId="reg-password-toggle"
              label="Create a password"
              value={regPassword}
              onChange={setRegPassword}
              shown={showRegPassword}
              onShownChange={setShowRegPassword}
              autoComplete="new-password"
              invalid={!!regErrors.password}
            />

            <ConsentCheck id="reg-consent" checked={regConsent} onChange={setRegConsent} disabled={isRegistering}>
              I am 18 or older and agree to the <PolicyLink to="/terms">terms</PolicyLink> and{' '}
              <PolicyLink to="/privacy">privacy policy</PolicyLink>.
            </ConsentCheck>

            {Object.values(regErrors).some(Boolean) && (
              <AuthNote tone="error">{regErrors.general || 'Check the details above and try again.'}</AuthNote>
            )}

            <button type="submit" disabled={isRegistering} className={submitClass}>
              <span>{isRegistering ? 'Sending code' : 'Send code'}</span>
            </button>
          </form>
        )}

        {/* REGISTRATION: SMS CODE */}
        {authTab === 'register' && regStep === 'otp' && (
          <form onSubmit={handleVerifyRegisterOtp} className="mt-3 space-y-5" noValidate>
            <p className="text-lg text-ink-secondary">
              Sent to +91 {regData.phoneNumber.replace(/\D/g, '').slice(-10)}.{' '}
              <button
                type="button"
                onClick={() => { setRegStep('details'); setRegOtpCode(''); setRegErrors({}); }}
                className={linkClass}
              >
                Edit details
              </button>
            </p>
            <div>
              <label htmlFor="reg-otp-code" className="nv-label">6-digit code</label>
              <CodeField
                id="reg-otp-code"
                value={regOtpCode}
                onChange={setRegOtpCode}
                invalid={!!regErrors.otp}
                describedBy={regErrors.otp ? 'reg-otp-error' : undefined}
                autoFocus
              />
            </div>
            {(regErrors.otp || regErrors.general) && (
              <AuthNote tone="error" id="reg-otp-error">{regErrors.otp || regErrors.general}</AuthNote>
            )}
            <button type="submit" disabled={isRegistering || regOtpCode.trim().length !== 6} className={submitClass}>
              <span>{isRegistering ? 'Sending application' : 'Send application'}</span>
            </button>
            {regOtpCooldown > 0 ? (
              <p className="py-2 text-base text-ink-secondary tabular-nums">You can ask for a new code in {regOtpCooldown}s</p>
            ) : (
              <button type="button" onClick={handleInitiateRegister} disabled={isRegistering} className={linkClass}>
                Resend code
              </button>
            )}
          </form>
        )}
      </AuthShell>

        {/* Password Reset Modal */}
        {showForgotModal && (
          <div 
            ref={forgotModalRef}
            className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="forgot-modal-title"
          >
            <div className="bg-surface-elevated rounded-2xl border border-hairline max-w-md w-full p-6 sm:p-8 space-y-5 shadow-hover animate-in fade-in zoom-in-95">
              
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-surface-subtle p-1 border border-hairline flex items-center justify-center">
                    <KeyRound className="w-5 h-5 text-ink" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 id="forgot-modal-title" className="text-xl font-semibold text-ink">
                      Reset technician password
                    </h3>
                    <p className="text-base text-ink font-medium">
                      Verified technician password reset
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="p-1.5 rounded-lg text-ink hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {forgotError && (
                <div role="alert" className="p-3 rounded-xl bg-surface-subtle text-ink text-base font-semibold flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-ink shrink-0" />
                  <span>{forgotError}</span>
                </div>
              )}

              {resetSentMessage ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-status-success-soft border border-hairline text-status-success-text text-base font-semibold flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-status-success-text shrink-0 mt-0.5" />
                    <p>{resetSentMessage}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotModal(false);
                      setResetSentMessage(null);
                    }}
                    className="w-full py-3 rounded-full bg-primary text-on-primary font-semibold text-base cursor-pointer hover:bg-primary-hover"
                  >
                    Return to technician login
                  </button>
                </div>
              ) : (
                <form onSubmit={handleForgotSubmit} className="space-y-4" noValidate>
                  <p className="text-base text-ink leading-relaxed font-medium">
                    Enter your registered email address or 10-digit mobile number. A verified password reset link will be dispatched securely.
                  </p>

                  <div>
                    <label className="block text-base font-semibold text-ink mb-1">
                      Registered email or 10-digit mobile
                    </label>
                    <input
                      type="text"
                      value={forgotEmailOrPhone}
                      onChange={(e) => setForgotEmailOrPhone(e.target.value)}
                      placeholder="e.g. tech@nivaro.in or 9876543210"
                      required
                      className="w-full px-4 py-2.5 rounded-full border border-hairline text-base font-medium text-ink bg-surface-subtle focus:outline-none focus:border-ink"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowForgotModal(false)}
                      className="px-5 py-2.5 rounded-full bg-surface-elevated border border-hairline hover:bg-surface-subtle text-ink font-semibold text-base cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSendingReset}
                      className="px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-semibold text-base flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Mail className="w-3.5 h-3.5 text-white" />
                      <span>{isSendingReset ? 'Sending link' : 'Send reset link'}</span>
                    </button>
                  </div>
                </form>
              )}

            </div>
          </div>
        )}
      </>
    );
  }

  const accountMenu = (
    <>
      {logoutDialog}
      <TechnicianMenu
        open={menuOpen}
        tech={currentTech}
        onClose={() => setMenuOpen(false)}
        onSaved={() => void technicianService.refreshCurrentTechnician()}
        onDuty={handleToggleDuty}
        onLogout={() => setAskingLogout(true)}
      />
    </>
  );

  // =========================================================================
  // VIEW 2: PENDING APPROVAL GATE (also refused and blocked accounts)
  // =========================================================================
  if (currentTech.status !== 'Approved') {
    return (
      <>
        <TechnicianWelcome
          tech={currentTech}
          justRegistered={justRegistered}
          onCelebrated={() => setJustRegistered(false)}
          onCheck={() => technicianService.refreshCurrentTechnician()}
          onOpenMenu={() => setMenuOpen(true)}
        />
        {accountMenu}
      </>
    );
  }

  // =========================================================================
  // VIEW 3: APPROVED TECHNICIAN
  // =========================================================================
  return (
    <>
      <TechnicianHome
        tech={currentTech}
        jobs={techBookings}
        loading={isLoadingBookings}
        loadError={bookingsQueryError}
        onReload={loadBookings}
        onDuty={handleToggleDuty}
        onOpenMenu={() => setMenuOpen(true)}
      />
      {accountMenu}
    </>
  );
};
