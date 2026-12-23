import React, { useState, useEffect, useRef } from 'react';
import { 
  ArrowLeft, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Phone
} from 'lucide-react';
import { authService, ConfirmationResult } from '../services/authService';
import { customerService } from '../services/customerService';
import { extractMsg91Message, extractMsg91ReqId } from '../services/msg91Service';

interface LoginPageProps {
  initialMode?: 'login' | 'signup';
  onBackToHome?: () => void;
  onLoginSuccess?: () => void;
  onBookService?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  initialMode = 'login',
  onBackToHome,
  onLoginSuccess,
  onBookService,
}) => {
  // Minimal Profile landing step before showing the phone/OTP form
  const [showAuthForm, setShowAuthForm] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'signup' || (params.get('next') || '').startsWith('/book');
  });
  // Sent here by Book now. They go straight back to the booking after this step.
  const [isBooking] = useState<boolean>(() =>
    (new URLSearchParams(window.location.search).get('next') || '').startsWith('/book')
  );

  // Auth mode: 'login' (existing customers) | 'signup' (new customers)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('mode=signup')) {
      return 'signup';
    }
    return initialMode;
  });

  // Authentication Step: 'phone' -> 'otp' -> 'forgot'
  const [step, setStep] = useState<'phone' | 'otp' | 'forgot'>('phone');
  const [fullName, setFullName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetSentMsg, setResetSentMsg] = useState<string | null>(null);

  // Async & Feedback States
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);
  // Set when a login was refused because the number has no Nivaro account
  const [notRegistered, setNotRegistered] = useState(false);

  const otpInputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<any>(null);

  useEffect(() => {
    setAuthMode(initialMode);
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [initialMode]);

  // Auto-bypass login if user already has an active authenticated customer session
  useEffect(() => {
    const activeCustomer = customerService.getCurrentCustomer();
    const activeAuthUser = authService.getCurrentUser();
    if (activeCustomer || activeAuthUser) {
      if (onLoginSuccess) {
        onLoginSuccess();
      } else {
        window.history.pushState({}, '', '/customer');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
      return;
    }

    authService.restoreSession().then((authUser) => {
      if (authUser) {
        const cust = customerService.getCurrentCustomer();
        if (cust || authUser.role === 'customer' || !authUser.role) {
          if (onLoginSuccess) {
            onLoginSuccess();
          } else {
            window.history.pushState({}, '', '/customer');
            window.dispatchEvent(new PopStateEvent('popstate'));
          }
        }
      }
    }).catch(() => {});
  }, [onLoginSuccess]);

  // Cooldown countdown
  useEffect(() => {
    if (cooldownSeconds > 0) {
      timerRef.current = setTimeout(() => {
        setCooldownSeconds((prev) => Math.max(0, prev - 1));
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [cooldownSeconds]);

  // Focus OTP input upon step change
  useEffect(() => {
    if (step === 'otp' && otpInputRef.current) {
      otpInputRef.current.focus();
    }
  }, [step]);

  // Surface MSG91 widget callback errors/dispatch events in React state
  useEffect(() => {
    const onMsg91Failure = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      setIsLoading(false);
      setErrorMsg(extractMsg91Message(detail, 'OTP verification failed. Please try again.'));
    };
    const onMsg91Success = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      const clean = phone.replace(/\D/g, '').slice(-10);
      if (step === 'phone' && !isLoading && /^[6-9]\d{9}$/.test(clean) && !confirmationResult) {
        const reqId = extractMsg91ReqId(detail);
        setConfirmationResult({
          phone: `+91${clean}`,
          isDemo: false,
          provider: 'msg91',
          reqId,
          confirm: async (code: string) => {
            const user = await authService.verifyOtp(
              { phone: `+91${clean}`, isDemo: false, provider: 'msg91', reqId, confirm: async () => ({ user: {} as any }) },
              code
            );
            return { user };
          },
        });
        setStep('otp');
        setCooldownSeconds(60);
        setSuccessMsg(`Code sent to +91 ${clean}.`);
      }
    };
    window.addEventListener('nivaro:msg91-failure', onMsg91Failure);
    window.addEventListener('nivaro:msg91-success', onMsg91Success);
    return () => {
      window.removeEventListener('nivaro:msg91-failure', onMsg91Failure);
      window.removeEventListener('nivaro:msg91-success', onMsg91Success);
    };
  }, [step, isLoading, phone, confirmationResult]);

  const cleanPhoneDigits = (raw: string) => raw.replace(/\D/g, '').slice(-10);

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '');
    // Normalize pasted numbers: strip leading 91 (if 12 digits) or leading 0 (if 11 digits)
    const normalized = raw.length > 10 && raw.startsWith('91')
      ? raw.slice(2, 12)
      : raw.length > 10 && raw.startsWith('0')
      ? raw.slice(1, 11)
      : raw.slice(0, 10);
    setPhone(normalized);
  };

  /**
   * Step 1: Send SMS OTP via Supabase Auth
   */
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (authMode === 'signup' && fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters) to create an account.');
      return;
    }

    if (authMode === 'signup' && customerEmail.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(customerEmail.trim())) {
        setErrorMsg('Please enter a valid email address or leave it blank.');
        return;
      }
    }

    const clean = cleanPhoneDigits(phone);
    if (!/^[6-9]\d{9}$/.test(clean)) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number (e.g. 9876543210).');
      return;
    }

    setNotRegistered(false);
    setIsLoading(true);
    try {
      // Only registered customers get a login OTP; new numbers must create an account first.
      let registered: boolean;
      try {
        registered = await authService.checkPhoneRegistered(clean);
      } catch (checkErr: unknown) {
        setErrorMsg(
          checkErr instanceof Error && checkErr.message
            ? checkErr.message
            : 'Could not check your number right now. Please try again.'
        );
        return;
      }

      if (authMode === 'login' && !registered) {
        setNotRegistered(true);
        setErrorMsg('This number is not registered with Nivaro. Create an account to book a service.');
        return;
      }

      if (authMode === 'signup' && registered) {
        setAuthMode('login');
        setSuccessMsg('This number already has a Nivaro account. Log in with it below.');
        return;
      }

      const result = await authService.sendPhoneOtp(clean);
      setConfirmationResult(result);
      setStep('otp');
      setCooldownSeconds(60);
      setSuccessMsg(`Code sent to +91 ${clean}.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to dispatch verification code.';
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Resend SMS OTP
   */
  const handleResendOtp = async () => {
    if (cooldownSeconds > 0 || isLoading) return;
    setErrorMsg(null);

    if (authMode === 'signup' && fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters) to create an account.');
      return;
    }

    if (authMode === 'signup' && customerEmail.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(customerEmail.trim())) {
        setErrorMsg('Please enter a valid email address or leave it blank.');
        return;
      }
    }

    const clean = cleanPhoneDigits(phone);
    setIsLoading(true);
    try {
      const result = await authService.sendPhoneOtp(clean);
      setConfirmationResult(result);
      setCooldownSeconds(60);
      setSuccessMsg(`New code sent to +91 ${clean}.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to resend verification code.';
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Step 2: Verify the 6-digit OTP with Supabase Auth
   */
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanOtp = otpCode.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrorMsg('Please enter the 6-digit verification code.');
      return;
    }

    setIsLoading(true);
    try {
      const authUser = await authService.verifyOtp(confirmationResult, cleanOtp, {
        intent: authMode,
        fullName: authMode === 'signup' ? fullName.trim() : undefined,
        email: authMode === 'signup' && customerEmail.trim() ? customerEmail.trim() : undefined,
      });
      const serverCustomer = authService.lastVerifiedCustomer;

      customerService.handleAuthenticatedSession(
        authUser.uid,
        authUser.phoneNumber || cleanPhoneDigits(phone),
        serverCustomer?.full_name ||
          (authMode === 'signup' ? fullName.trim() : '') ||
          authUser.displayName ||
          undefined,
        authMode === 'signup' && customerEmail.trim() ? customerEmail.trim() : undefined
      );

      setSuccessMsg('Number verified. Opening your account.');

      setTimeout(() => {
        setIsLoading(false);
        if (onLoginSuccess) {
          onLoginSuccess();
        } else {
          window.history.pushState({}, '', '/customer');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
      }, 600);
    } catch (err: unknown) {
      setIsLoading(false);
      const msg = err instanceof Error ? err.message : 'Verification failed. Please check the code.';
      setErrorMsg(msg);
    }
  };

  /**
   * Step 3: Send Customer Password Reset Email via Supabase Auth
   */
  const handleSendPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setResetSentMsg(null);

    const email = forgotEmail.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setIsSendingReset(true);
    try {
      await authService.sendCustomerPasswordReset(email);
      setResetSentMsg(
        `If an account exists for ${email}, a secure password recovery link has been dispatched to your email address. Please click the link to reset your password.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to Send reset email.';
      setErrorMsg(msg);
    } finally {
      setIsSendingReset(false);
    }
  };

  const navigateToHome = () => {
    if (onBackToHome) {
      onBackToHome();
    } else {
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const navigateToBooking = () => {
    if (onBookService) {
      onBookService();
    } else {
      window.history.pushState({}, '', '/book');
      window.dispatchEvent(new PopStateEvent('popstate'));
      const el = document.getElementById('booking');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="auth-screen min-h-screen w-full bg-canvas text-ink flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans selection:bg-brand/20 selection:text-ink">
      <div className="w-full max-w-7xl bg-surface-elevated rounded-2xl border border-hairline shadow-hover overflow-hidden grid grid-cols-1 lg:grid-cols-2 min-h-[640px] lg:min-h-[720px]">
        
        {/* ========================================================================= */}
        {/* LEFT COLUMN: THE LOGIN FORM                                               */}
        {/* ========================================================================= */}
        <div className="flex flex-col justify-between p-6 sm:p-10 lg:p-14 xl:p-16 h-full">
          
          {/* Top Bar: Brand Logo & Back to Home */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={navigateToHome}
              className="flex items-center text-left cursor-pointer focus:outline-none"
              title="Return to Nivaro homepage"
            >
              {/* Nivaro logo on its white backing */}
              <div className="h-11 px-3.5 py-1.5 rounded-xl nv-logo-plate flex items-center shadow-subtle transition-transform">
                <img
                  src="/brand/nivaro-logo-horizontal.png"
                  alt="Nivaro"
                  className="h-7 w-auto object-contain"
                  width={643}
                  height={160}
                />
              </div>
            </button>

            <button
              type="button"
              onClick={navigateToHome}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-ink hover:text-ink py-1.5 px-3 rounded-full hover:bg-surface-subtle border border-transparent hover:border-hairline transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to website</span>
            </button>
          </div>

          {/* Form Content Area (Centered) */}
          <main className="my-auto py-8 sm:py-10 max-w-md w-full mx-auto">

            {!showAuthForm && step === 'phone' ? (
              <div className="space-y-6">
                <div>
                  <h1 className="text-3xl sm:text-4xl font-semibold text-ink">
                    Profile
                  </h1>
                  <p className="text-sm text-ink-secondary mt-2 leading-relaxed">
                    Sign in or create an account to track your electrical and plumbing repairs.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAuthForm(true)}
                  className="w-full py-4 px-6 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm sm:text-base transition-colors cursor-pointer min-h-[50px]"
                >
                  Log in or sign up
                </button>

                <button
                  type="button"
                  onClick={navigateToHome}
                  className="w-full py-3 px-4 rounded-full bg-surface-subtle hover:bg-hairline text-ink border border-hairline text-sm font-medium transition-colors cursor-pointer min-h-[44px]"
                >
                  About Nivaro
                </button>
              </div>
            ) : (
            <>
            {/* Existing Customer (Log In) vs New Customer (Create Account) Switcher */}
            {step === 'phone' && (
              <div className="mb-6 grid grid-cols-2 p-1 rounded-full bg-surface-subtle border border-hairline" role="tablist" aria-label="Account mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'login'}
                  onClick={() => {
                    setAuthMode('login');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    setNotRegistered(false);
                  }}
                  className={`py-2.5 px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-surface-elevated text-ink shadow-subtle'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  Log in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'signup'}
                  onClick={() => {
                    setAuthMode('signup');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    setNotRegistered(false);
                  }}
                  className={`py-2.5 px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                    authMode === 'signup'
                      ? 'bg-surface-elevated text-ink shadow-subtle'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  Create account
                </button>
              </div>
            )}
            
            {/* Header Text */}
            <div className="mb-8">
              <h1 className="text-3xl sm:text-4xl font-semibold text-ink">
                {authMode === 'signup' ? 'Create your account' : isBooking ? 'Log in to book' : 'Log in'}
              </h1>
              <p className="text-sm text-ink font-medium mt-2 leading-relaxed">
                {authMode === 'signup'
                  ? 'Your name and number go on every booking, so you only type them once.'
                  : isBooking
                  ? 'New here? Choose Create account. We bring you straight back to your booking.'
                  : 'Use your mobile number to see and book your repairs.'}
              </p>
            </div>

            {/* Error Message Alert */}
            {errorMsg && (
              <div role="alert" className="mb-5 p-3.5 rounded-2xl bg-status-error-soft border border-hairline text-status-error-text text-xs sm:text-sm font-semibold flex items-start gap-2.5 animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-status-error-text shrink-0 mt-0.5" />
                <span className="flex-1">
                  {errorMsg}
                  {notRegistered && step === 'phone' && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signup');
                        setErrorMsg(null);
                        setNotRegistered(false);
                      }}
                      className="block mt-2 underline font-semibold text-brand cursor-pointer"
                    >
                      Create an account
                    </button>
                  )}
                </span>
              </div>
            )}

            {/* Success Message Alert */}
            {successMsg && (
              <div role="status" className="mb-5 p-3.5 rounded-2xl bg-status-success-soft border border-hairline text-status-success-text text-xs sm:text-sm font-semibold flex items-center gap-2.5 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0" />
                <span className="flex-1">{successMsg}</span>
              </div>
            )}

            {/* STEP 1: MOBILE NUMBER INPUT */}
            {step === 'phone' && (
              <form onSubmit={handleSendOtp} className="space-y-4" noValidate>
                {authMode === 'signup' && (
                  <>
                    <div>
                      <label htmlFor="signup-fullname" className="block text-xs font-semibold text-ink mb-2">
                        Full name <span className="text-status-error-text">*</span>
                      </label>
                      <div className="rounded-full border border-hairline bg-surface-elevated px-5 py-3.5 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 transition-colors shadow-subtle">
                        <input
                          id="signup-fullname"
                          type="text"
                          value={fullName}
                          onChange={(e) => {
                            setFullName(e.target.value);
                            if (errorMsg) setErrorMsg(null);
                          }}
                          placeholder="e.g. Ramesh Varma"
                          required
                          disabled={isLoading}
                          className="w-full bg-transparent text-sm font-semibold text-ink placeholder-ink-muted focus:outline-none disabled:opacity-60"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="signup-email" className="block text-xs font-semibold text-ink mb-2">
                        Email address <span className="text-xs font-normal text-ink-secondary">(Optional)</span>
                      </label>
                      <div className="rounded-full border border-hairline bg-surface-elevated px-5 py-3.5 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 transition-colors shadow-subtle">
                        <input
                          id="signup-email"
                          type="email"
                          value={customerEmail}
                          onChange={(e) => {
                            setCustomerEmail(e.target.value);
                            if (errorMsg) setErrorMsg(null);
                          }}
                          placeholder="you@example.com"
                          disabled={isLoading}
                          className="w-full bg-transparent text-sm font-semibold text-ink placeholder-ink-muted focus:outline-none disabled:opacity-60"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="mobile-input" className="block text-xs font-semibold text-ink mb-2">
                    Mobile number
                  </label>
                  
                  {/* Pill-shaped, fully rounded input field */}
                  <div className="relative rounded-full border border-hairline bg-surface-elevated px-5 py-3.5 flex items-center gap-3 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 transition-colors shadow-subtle">
                    <div className="flex items-center gap-1.5 pr-3 text-ink font-semibold text-sm select-none shrink-0">
                      <Phone className="w-3.5 h-3.5 text-brand" />
                      <span>+91</span>
                    </div>
                    <input
                      id="mobile-input"
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={phone}
                      onChange={handlePhoneChange}
                      placeholder="Enter your number"
                      maxLength={10}
                      autoFocus
                      required
                      disabled={isLoading}
                      className="w-full bg-transparent text-sm font-semibold text-ink placeholder-ink-muted focus:outline-none disabled:opacity-60"
                    />
                  </div>
                  <p className="mt-2 text-xs text-ink pl-3">
                    We send a 6-digit code by SMS.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isLoading || cleanPhoneDigits(phone).length !== 10}
                  className="w-full mt-2 py-4 px-6 rounded-full bg-primary hover:bg-primary-hover active:scale-[0.99] text-on-primary font-semibold text-sm sm:text-base transition-colors duration-150 cursor-pointer min-h-[50px] flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending code</span>
                    </>
                  ) : (
                    <span>{authMode === 'signup' ? 'Create account' : 'Send code'}</span>
                  )}
                </button>

                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('forgot');
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      setResetSentMsg(null);
                    }}
                    className="text-xs text-ink hover:underline font-semibold cursor-pointer"
                  >
                    Lost access to your number?
                  </button>
                </div>
              </form>
            )}

            {/* STEP 2: VERIFY OTP PASSCODE */}
            {step === 'otp' && (
              <form onSubmit={handleVerifyOtp} className="space-y-4" noValidate>
                <div className="rounded-2xl bg-surface-subtle border border-hairline p-3.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-ink block text-xs font-semibold">Code sent to</span>
                    <span className="font-semibold text-ink text-sm">+91 {cleanPhoneDigits(phone)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('phone');
                      setOtpCode('');
                      setErrorMsg(null);
                    }}
                    className="text-xs font-semibold text-brand hover:underline cursor-pointer"
                  >
                    Change number
                  </button>
                </div>

                <div>
                  <label htmlFor="otp-input" className="block text-xs font-semibold text-ink mb-2">
                    6-Digit verification code
                  </label>
                  
                  {/* Pill-shaped rounded OTP input */}
                  <div className="rounded-full border-2 border-hairline bg-surface-elevated px-5 py-3 flex items-center justify-center focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 transition-colors shadow-subtle">
                    <input
                      id="otp-input"
                      ref={otpInputRef}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      maxLength={6}
                      autoFocus
                      required
                      disabled={isLoading}
                      className="w-full text-center tracking-[0.5em] text-2xl font-semibold text-ink placeholder-ink-muted focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                {/* Resend OTP info */}
                <div className="flex items-center justify-between text-xs font-medium px-2">
                  <span className="text-ink">
                    {cooldownSeconds > 0
                      ? `Resend available in ${cooldownSeconds}s`
                      : "Didn't receive the SMS?"}
                  </span>
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={cooldownSeconds > 0 || isLoading}
                    className="font-semibold text-brand hover:underline disabled:text-ink-muted disabled:no-underline disabled:cursor-not-allowed cursor-pointer"
                  >
                    Resend code
                  </button>
                </div>

                {/* Primary Button */}
                <button
                  type="submit"
                  disabled={isLoading || otpCode.trim().length !== 6}
                  className="w-full py-4 px-6 rounded-full bg-primary hover:bg-primary-hover active:scale-[0.99] text-on-primary font-semibold text-sm sm:text-base transition-colors duration-150 cursor-pointer min-h-[50px] flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Checking code</span>
                    </>
                  ) : (
                    <span>{authMode === 'signup' ? 'Create account' : 'Log in'}</span>
                  )}
                </button>
              </form>
            )}

            {/* STEP 3: FORGOT PASSWORD EMAIL RECOVERY */}
            {step === 'forgot' && (
              <form onSubmit={handleSendPasswordReset} className="space-y-4" noValidate>
                <div className="rounded-2xl bg-surface-subtle border border-hairline p-3.5 text-xs text-ink font-medium leading-relaxed">
                  Enter the email on your account and we send you a link to reset your password.
                </div>

                {resetSentMsg ? (
                  <div role="status" className="p-4 rounded-2xl bg-status-success-soft border border-hairline text-status-success-text text-xs sm:text-sm font-semibold flex items-start gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-status-success-text shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{resetSentMsg}</span>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="recovery-email-input" className="block text-xs font-semibold text-ink mb-2">
                      Registered email address
                    </label>
                    <div className="relative rounded-full border border-hairline bg-surface-elevated px-5 py-3.5 flex items-center gap-3 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 transition-colors shadow-subtle">
                      <input
                        id="recovery-email-input"
                        type="email"
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="customer@example.com"
                        autoFocus
                        required
                        className="w-full bg-transparent text-sm font-semibold text-ink placeholder-ink-muted focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {!resetSentMsg && (
                  <button
                    type="submit"
                    disabled={isSendingReset || !forgotEmail.trim()}
                    className="w-full mt-2 py-4 px-6 rounded-full bg-primary hover:bg-primary-hover active:scale-[0.99] text-on-primary font-semibold text-sm sm:text-base transition-colors duration-150 cursor-pointer min-h-[50px] flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSendingReset ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Sending email</span>
                      </>
                    ) : (
                      <span>Send reset email</span>
                    )}
                  </button>
                )}

                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('phone');
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      setResetSentMsg(null);
                    }}
                    className="text-xs text-ink hover:underline font-semibold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to mobile login</span>
                  </button>
                </div>
              </form>
            )}
            </>
            )}

          </main>

          {/* Bottom Link: Need a repair? Book a service */}
          <div className="pt-6 border-t border-hairline text-center">
            <p className="text-xs sm:text-sm text-ink">
              Need a repair?{' '}
              <button
                type="button"
                onClick={navigateToBooking}
                className="font-semibold text-brand hover:text-brand underline transition-colors cursor-pointer"
              >
                Book a service
              </button>
            </p>
          </div>

        </div>

        {/* ========================================================================= */}
        {/* RIGHT COLUMN: THE VISUAL SHOWCASE (Hidden on mobile/tablet, 50% on desktop) */}
        {/* ========================================================================= */}
        <div className="hidden lg:flex flex-col justify-between p-6 xl:p-8 bg-surface-elevated border-l border-hairline">
          
          <figure className="h-full flex flex-col justify-center">
            <img
              src="/handyman-showcase.png"
              alt="Nivaro technician with tools in a tidy home"
              className="w-full rounded-2xl object-cover"
              width={560}
              height={420}
            />
            <figcaption className="mt-8">
              <h2 className="text-2xl xl:text-3xl font-semibold text-ink leading-tight">
                You see the price before any work starts
              </h2>
              <p className="mt-2 text-lg text-ink-secondary">
                Electricians and plumbers for homes in and around Chirala
              </p>
            </figcaption>
          </figure>
        </div>

      </div>
    </div>
  );
};
