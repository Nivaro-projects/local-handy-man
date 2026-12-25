import React, { useState, useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthShell } from './auth/AuthShell';
import { ConsentCheck, PolicyLink } from './ConsentCheck';
import { AuthNote, CodeField, OutlineField } from './auth/AuthFields';
import { authService, ConfirmationResult } from '../services/authService';
import { customerService } from '../services/customerService';
import { extractMsg91Message, extractMsg91ReqId, startOtpWidget } from '../services/msg91Service';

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
  const [consent, setConsent] = useState(false);

  const otpInputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<any>(null);

  useEffect(startOtpWidget, []);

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

    if (authMode === 'signup' && !consent) {
      setErrorMsg('Tick the box to create an account.');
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

  const switchMode = (mode: 'login' | 'signup') => {
    setAuthMode(mode);
    setErrorMsg(null);
    setSuccessMsg(null);
    setNotRegistered(false);
  };

  const landing = !showAuthForm && step === 'phone';
  const submitClass =
    'nv-push w-full h-[54px] px-6 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-lg font-semibold cursor-pointer flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed';
  const linkClass = 'py-2 text-base font-medium text-ink underline underline-offset-4 decoration-hairline hover:decoration-ink cursor-pointer';

  const footer = (
    <p>
      Need a repair?{' '}
      <button type="button" onClick={navigateToBooking} className={linkClass}>
        Book a service
      </button>
    </p>
  );

  if (landing) {
    return (
      <AuthShell scene="customer" footer={footer} photoOnPhone>
        <h1 className="text-[40px] sm:text-5xl font-semibold leading-[1.05]">Your repairs, in one place</h1>
        <p className="mt-3 text-lg text-ink-secondary leading-snug">
          Sign in or create an account to track your electrical and plumbing repairs.
        </p>
        <button type="button" onClick={() => setShowAuthForm(true)} className={`${submitClass} mt-9`}>
          Log in or sign up
        </button>
        <button type="button" onClick={navigateToHome} className={`${linkClass} mt-5`}>
          Back to website
        </button>
      </AuthShell>
    );
  }

  const heading =
    step === 'otp'
      ? 'Enter the code'
      : step === 'forgot'
      ? 'Reset your password'
      : authMode === 'signup'
      ? 'Create your account'
      : isBooking
      ? 'Log in to book'
      : 'Log in';
  const intro =
    step === 'forgot'
      ? 'Enter the email on your account and we send you a link to reset your password.'
      : authMode === 'signup'
      ? 'Your name and number go on every booking, so you only type them once.'
      : isBooking
      ? 'New here? Choose Create account. We bring you straight back to your booking.'
      : 'Use your mobile number to see and book your repairs.';

  return (
    <AuthShell scene="customer" footer={footer}>
      <h1 className="text-[40px] sm:text-5xl font-semibold leading-[1.05]">{heading}</h1>
      {step === 'otp' ? (
        <p className="mt-3 text-lg text-ink-secondary">
          Sent to +91 {cleanPhoneDigits(phone)}.{' '}
          <button
            type="button"
            onClick={() => {
              setStep('phone');
              setOtpCode('');
              setErrorMsg(null);
            }}
            className={linkClass}
          >
            Change number
          </button>
        </p>
      ) : (
        <p className="mt-3 text-lg text-ink-secondary leading-snug">{intro}</p>
      )}

      {/* Log in or create an account */}
      {step === 'phone' && (
        <div className="nv-switch mt-7" role="tablist" aria-label="Account mode" data-second={authMode === 'signup' || undefined}>
          <button type="button" role="tab" aria-selected={authMode === 'login'} onClick={() => switchMode('login')}>
            Log in
          </button>
          <button type="button" role="tab" aria-selected={authMode === 'signup'} onClick={() => switchMode('signup')}>
            Create account
          </button>
        </div>
      )}

      {/* STEP 1: MOBILE NUMBER */}
      {step === 'phone' && (
        <form onSubmit={handleSendOtp} className="mt-7 space-y-5" noValidate>
          {authMode === 'signup' && (
            <>
              <div>
                <label htmlFor="signup-fullname" className="nv-label">Full name</label>
                <OutlineField>
                  <input
                    id="signup-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Ramesh Varma"
                    autoComplete="name"
                    required
                    disabled={isLoading}
                  />
                </OutlineField>
              </div>
              <div>
                <label htmlFor="signup-email" className="nv-label">
                  Email address <span className="font-normal text-ink-secondary">(optional)</span>
                </label>
                <OutlineField>
                  <input
                    id="signup-email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => {
                      setCustomerEmail(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="you@example.com"
                    autoComplete="email"
                    disabled={isLoading}
                  />
                </OutlineField>
              </div>
            </>
          )}

          <div>
            <label htmlFor="mobile-input" className="nv-label">Mobile number</label>
            <OutlineField progress={phone.length / 10}>
              <span className="mr-3 text-lg font-medium select-none">+91</span>
              <input
                id="mobile-input"
                className="nv-digits"
                type="tel"
                inputMode="numeric"
                pattern="[0-9]*"
                value={phone}
                onChange={handlePhoneChange}
                placeholder="Enter your number"
                autoComplete="tel-national"
                autoFocus
                required
                disabled={isLoading}
                aria-describedby="mobile-hint"
              />
            </OutlineField>
            <p id="mobile-hint" className="nv-hint">We send a 6-digit code by SMS.</p>
          </div>

          {authMode === 'signup' && (
            <ConsentCheck
              id="signup-consent"
              checked={consent}
              onChange={(on) => {
                setConsent(on);
                setErrorMsg(null);
              }}
              disabled={isLoading}
            >
              I am 18 or older and agree to the <PolicyLink to="/terms">terms</PolicyLink> and{' '}
              <PolicyLink to="/privacy">privacy policy</PolicyLink>.
            </ConsentCheck>
          )}

          {successMsg && <AuthNote tone="ok">{successMsg}</AuthNote>}
          {errorMsg && <AuthNote tone="error">{errorMsg}</AuthNote>}
          {errorMsg && notRegistered && (
            <button type="button" onClick={() => switchMode('signup')} className={linkClass}>
              Create an account
            </button>
          )}

          <button type="submit" disabled={isLoading || cleanPhoneDigits(phone).length !== 10} className={submitClass}>
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Sending code</span>
              </>
            ) : (
              <span>{authMode === 'signup' ? 'Create account' : 'Send code'}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setStep('forgot');
              setErrorMsg(null);
              setSuccessMsg(null);
              setResetSentMsg(null);
            }}
            className={linkClass}
          >
            Lost access to your number?
          </button>
        </form>
      )}

      {/* STEP 2: SMS CODE */}
      {step === 'otp' && (
        <form onSubmit={handleVerifyOtp} className="mt-8 space-y-5" noValidate>
          <div>
            <label htmlFor="otp-input" className="nv-label">6-digit code</label>
            <CodeField
              id="otp-input"
              ref={otpInputRef}
              value={otpCode}
              onChange={setOtpCode}
              autoFocus
              disabled={isLoading}
              invalid={!!errorMsg}
              describedBy={errorMsg ? 'otp-note' : undefined}
            />
          </div>

          {successMsg && <AuthNote tone="ok">{successMsg}</AuthNote>}
          {errorMsg && <AuthNote tone="error" id="otp-note">{errorMsg}</AuthNote>}

          <button type="submit" disabled={isLoading || otpCode.trim().length !== 6} className={submitClass}>
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Checking code</span>
              </>
            ) : (
              <span>{authMode === 'signup' ? 'Create account' : 'Log in'}</span>
            )}
          </button>

          {cooldownSeconds > 0 ? (
            <p className="py-2 text-base text-ink-secondary tabular-nums">You can ask for a new code in {cooldownSeconds}s</p>
          ) : (
            <button type="button" onClick={handleResendOtp} disabled={isLoading} className={linkClass}>
              Resend code
            </button>
          )}
        </form>
      )}

      {/* STEP 3: PASSWORD RESET BY EMAIL */}
      {step === 'forgot' && (
        <form onSubmit={handleSendPasswordReset} className="mt-8 space-y-5" noValidate>
          {resetSentMsg ? (
            <AuthNote tone="ok">{resetSentMsg}</AuthNote>
          ) : (
            <>
              <div>
                <label htmlFor="recovery-email-input" className="nv-label">Registered email address</label>
                <OutlineField>
                  <input
                    id="recovery-email-input"
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    autoFocus
                    required
                  />
                </OutlineField>
              </div>
              {errorMsg && <AuthNote tone="error">{errorMsg}</AuthNote>}
              <button type="submit" disabled={isSendingReset || !forgotEmail.trim()} className={submitClass}>
                {isSendingReset ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                    <span>Sending email</span>
                  </>
                ) : (
                  <span>Send reset email</span>
                )}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setStep('phone');
              setErrorMsg(null);
              setSuccessMsg(null);
              setResetSentMsg(null);
            }}
            className={linkClass}
          >
            Back to mobile login
          </button>
        </form>
      )}
    </AuthShell>
  );
};
