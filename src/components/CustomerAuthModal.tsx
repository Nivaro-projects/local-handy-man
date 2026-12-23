import React, { useState, useEffect, useRef } from 'react';
// Minimal inline SVGs (no decorative icon library)
import { 
  authService, 
  ConfirmationResult, 
  VerificationRateLimitInfo
} from '../services/authService';
import { customerService } from '../services/customerService';
import { extractMsg91Message, extractMsg91ReqId } from '../services/msg91Service';

interface CustomerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  defaultTab?: 'login' | 'signup';
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  // Step 1: 'phone' -> Step 2: 'otp' -> Step 3: 'forgot'
  const [step, setStep] = useState<'phone' | 'otp' | 'forgot'>('phone');
  
  // Form fields
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetSentMsg, setResetSentMsg] = useState<string | null>(null);

  // Auth confirmation & rate-limiting state
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [rateLimitInfo, setRateLimitInfo] = useState<VerificationRateLimitInfo>(() => authService.getRateLimitInfo());
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);
  // 'login' for numbers that already have an account, 'signup' for new ones
  const [intent, setIntent] = useState<'login' | 'signup'>('login');
  
  // UI states
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const otpInputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<any>(null);

  // Synchronize cooldown timer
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

  // Focus OTP input upon transitioning to step 2
  useEffect(() => {
    if (step === 'otp' && otpInputRef.current) {
      otpInputRef.current.focus();
    }
  }, [step]);

  // Surface MSG91 widget callback errors/dispatch events in React modal state
  useEffect(() => {
    if (!isOpen) return;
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
        setSuccessMsg(`SMS verification code sent to +91 ${clean}.`);
      }
    };
    window.addEventListener('nivaro:msg91-failure', onMsg91Failure);
    window.addEventListener('nivaro:msg91-success', onMsg91Success);
    return () => {
      window.removeEventListener('nivaro:msg91-failure', onMsg91Failure);
      window.removeEventListener('nivaro:msg91-success', onMsg91Success);
    };
  }, [isOpen, step, isLoading, phone, confirmationResult]);

  // Reset modal state when closed or opened
  useEffect(() => {
    if (isOpen) {
      const activeCustomer = customerService.getCurrentCustomer();
      const activeAuthUser = authService.getCurrentUser();
      if (activeCustomer || activeAuthUser) {
        onSuccess();
        onClose();
        return;
      }
      setErrorMsg(null);
      setSuccessMsg(null);
      setOtpCode('');
      setRateLimitInfo(authService.getRateLimitInfo());
    } else {
      setStep('phone');
      setConfirmationResult(null);
      setIsLoading(false);
      setCustomerEmail('');
      setForgotEmail('');
      setResetSentMsg(null);
    }
  }, [isOpen, onSuccess, onClose]);

  if (!isOpen) return null;

  // Clean raw phone to 10 digits
  const cleanPhoneDigits = (raw: string) => raw.replace(/\D/g, '').slice(-10);

  /**
   * Step 1: Send SMS OTP via Supabase Auth
   */
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const clean = cleanPhoneDigits(phone);
    if (!/^[6-9]\d{9}$/.test(clean)) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number (e.g. 9876543210).');
      return;
    }

    if (customerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      setErrorMsg('Please enter a valid email address, or leave it blank.');
      return;
    }

    setIsLoading(true);

    try {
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
      if (!registered && fullName.trim().length < 2) {
        setErrorMsg('This number is not registered with Nivaro. Enter your full name to create an account and book a service.');
        return;
      }
      setIntent(registered ? 'login' : 'signup');

      const result = await authService.sendPhoneOtp(clean);
      setConfirmationResult(result);
      setStep('otp');
      setCooldownSeconds(60);
      setRateLimitInfo(authService.getRateLimitInfo());
      setSuccessMsg(`SMS verification code sent to +91 ${clean}.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send verification SMS.';
      setErrorMsg(msg);
      setRateLimitInfo(authService.getRateLimitInfo());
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

    const clean = cleanPhoneDigits(phone);
    setIsLoading(true);

    try {
      const result = await authService.sendPhoneOtp(clean);
      setConfirmationResult(result);
      setCooldownSeconds(60);
      setRateLimitInfo(authService.getRateLimitInfo());
      setSuccessMsg(`A new verification code has been generated for +91 ${clean}.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to resend verification SMS.';
      setErrorMsg(msg);
      setRateLimitInfo(authService.getRateLimitInfo());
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
      // Verify OTP through AuthService
      const cleanEmail = customerEmail.trim() || undefined;
      const authUser = await authService.verifyOtp(confirmationResult, cleanOtp, {
        intent,
        fullName: intent === 'signup' ? fullName.trim() : undefined,
        email: intent === 'signup' ? cleanEmail : undefined,
      });
      const serverCustomer = authService.lastVerifiedCustomer;

      // Establish customer profile bound to stable Provider UID
      customerService.handleAuthenticatedSession(
        authUser.uid,
        authUser.phoneNumber || cleanPhoneDigits(phone),
        serverCustomer?.full_name || fullName.trim() || undefined,
        cleanEmail
      );

      setSuccessMsg('Number verified. Opening your bookings.');

      setTimeout(() => {
        setIsLoading(false);
        onSuccess();
        onClose();
      }, 700);
    } catch (err: unknown) {
      setIsLoading(false);
      const msg = err instanceof Error ? err.message : 'Verification failed. Please try again.';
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
        `If an account exists for ${email}, a secure password recovery link has been sent. Please check your inbox.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send recovery email.';
      setErrorMsg(msg);
    } finally {
      setIsSendingReset(false);
    }
  };

  return (
    <div className="auth-screen fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-surface-elevated rounded-2xl border border-hairline max-w-md w-full p-6 sm:p-8 space-y-5 animate-in fade-in zoom-in-95">
        
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            {/* Nivaro logo on its white backing */}
            <div className="h-10 px-3 py-1.5 rounded-xl nv-logo-plate flex items-center shadow-subtle shrink-0">
              <img
                src="/brand/nivaro-logo-horizontal.png"
                alt="Nivaro"
                className="h-6 w-auto object-contain"
                width={643}
                height={160}
              />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-ink">
                {step === 'phone' ? 'Log in' : step === 'otp' ? 'Enter the code' : 'Reset your password'}
              </h2>
              {step === 'otp' && (
                <p className="text-xs text-ink font-semibold mt-0.5">
                  Enter 6-digit passcode
                </p>
              )}
              {step === 'forgot' && (
                <p className="text-xs text-ink font-semibold mt-0.5">
                  Reset password via email
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            
<svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
</svg>
          </button>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div role="alert" className="p-3.5 rounded-lg bg-status-error-soft border border-hairline text-status-error-text text-xs font-semibold flex items-start gap-2.5">
            <span className="flex-1">{errorMsg}</span>
          </div>
        )}

        {/* Success Alert */}
        {successMsg && (
          <div role="status" className="p-3 rounded-lg bg-status-success-soft border border-hairline text-status-success-text text-xs font-semibold flex items-center gap-2">
            <span>{successMsg}</span>
          </div>
        )}

        {/* STEP 1: ENTER PHONE NUMBER */}
        {step === 'phone' && (
          <form onSubmit={handleSendOtp} className="space-y-4" noValidate>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Full name (optional)
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Ravi Kumar"
                  className="w-full px-4 py-2.5 pl-10 rounded-lg border border-hairline text-sm font-medium text-ink bg-surface-subtle focus:bg-surface-elevated focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand"
                />
                
<svg className="w-4 h-4 text-ink absolute left-3 top-1/2 -translate-y-1/2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
</svg>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Email (optional)
              </label>
              <div className="relative">
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="e.g. satya@gmail.com"
                  className="w-full px-4 py-2.5 pl-10 rounded-lg border border-hairline text-sm font-medium text-ink bg-surface-subtle focus:bg-surface-elevated focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand"
                />
                <svg className="w-4 h-4 text-ink absolute left-3 top-1/2 -translate-y-1/2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                10-Digit mobile number *
              </label>
              <div className="flex rounded-lg border border-hairline bg-surface-subtle focus-within:bg-surface-elevated focus-within:border-brand focus-within:ring-1 focus-within:ring-brand transition-colors overflow-hidden">
                <div className="flex items-center gap-1.5 px-3 py-2.5 bg-surface-subtle border-r border-hairline text-xs font-semibold text-ink select-none shrink-0">
                  
<svg className="w-3.5 h-3.5 text-ink" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
  <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
</svg>
                  <span>+91</span>
                </div>
                <input
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={phone}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '');
                    // Normalize pasted numbers: strip leading 91 (if 12 digits) or leading 0 (if 11 digits)
                    const normalized = digits.length > 10 && digits.startsWith('91') 
                      ? digits.slice(2, 12) 
                      : digits.length > 10 && digits.startsWith('0')
                      ? digits.slice(1, 11)
                      : digits.slice(0, 10);
                    setPhone(normalized);
                  }}
                  placeholder="9876543210"
                  maxLength={10}
                  required
                  autoFocus
                  disabled={isLoading}
                  className="w-full px-3.5 py-2.5 bg-transparent text-sm font-semibold text-ink placeholder-ink-muted focus:outline-none disabled:opacity-60"
                />
              </div>
              <p className="mt-1.5 text-xs text-ink">
                We will send a 6-digit verification code to this mobile number.
              </p>
            </div>

            {rateLimitInfo.attemptsCount > 0 && (
              <div className="text-xs text-ink font-medium text-center">
                Verification requests: {rateLimitInfo.attemptsCount} of {rateLimitInfo.maxAttempts}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading || cleanPhoneDigits(phone).length !== 10}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm transition-colors cursor-pointer min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <span>Sending code</span>
                </>
              ) : (
                <>
                  
                  <span>Send verification code (OTP)</span>
                </>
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
                Forgot password or email account recovery?
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: ENTER OTP */}
        {step === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="space-y-4" noValidate>
            <div className="p-3 rounded-lg bg-surface-subtle border border-hairline flex items-center justify-between text-xs">
              <div>
                <span className="text-ink block text-xs font-semibold">Sent to:</span>
                <span className="font-semibold text-ink text-sm">+91 {cleanPhoneDigits(phone)}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('phone');
                  setOtpCode('');
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-ink hover:underline cursor-pointer"
              >
                <span>&larr;</span>
                <span>Edit number</span>
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                6-Digit verification code *
              </label>
              <input
                ref={otpInputRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                maxLength={6}
                required
                disabled={isLoading}
                className="w-full text-center tracking-[0.5em] text-2xl font-semibold px-4 py-3 rounded-lg border-2 border-hairline text-ink bg-surface-subtle focus:bg-surface-elevated focus:outline-none focus:border-brand disabled:opacity-60"
              />
            </div>

            {/* Resend & Cooldown */}
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="text-ink">
                {cooldownSeconds > 0 ? (
                  `Resend available in ${cooldownSeconds}s`
                ) : (
                  'Didn\'t receive code?'
                )}
              </span>
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={cooldownSeconds > 0 || isLoading}
                className="inline-flex items-center gap-1 font-semibold text-ink hover:underline cursor-pointer disabled:text-ink-muted disabled:no-underline disabled:cursor-not-allowed"
              >
                
                <span>Resend OTP</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={isLoading || otpCode.trim().length !== 6}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-primary hover:bg-primary-hover text-ink font-semibold text-sm transition-colors cursor-pointer min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <span>Checking code</span>
                </>
              ) : (
                <>
                  
<svg className="w-4 h-4 text-ink" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
</svg>
                  <span>Verify &amp; Open My Account</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* STEP 3: FORGOT PASSWORD EMAIL RECOVERY */}
        {step === 'forgot' && (
          <form onSubmit={handleSendPasswordReset} className="space-y-4" noValidate>
            <div className="p-3 rounded-lg bg-surface-subtle border border-hairline text-xs text-ink">
              Enter your registered email address. We will dispatch a secure link to reset your customer account password.
            </div>

            {resetSentMsg && (
              <div role="status" className="p-3.5 rounded-lg bg-status-success-soft border border-hairline text-status-success-text text-xs font-semibold flex items-center gap-2">
                <span>{resetSentMsg}</span>
              </div>
            )}

            {!resetSentMsg && (
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Registered email address *
                </label>
                <input
                  type="email"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="e.g. customer@example.com"
                  required
                  autoFocus
                  className="w-full px-4 py-2.5 rounded-lg border border-hairline text-sm font-medium text-ink bg-surface-subtle focus:bg-surface-elevated focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand"
                />
              </div>
            )}

            {!resetSentMsg && (
              <button
                type="submit"
                disabled={isSendingReset || !forgotEmail.trim()}
                className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-primary hover:bg-primary-hover text-ink font-semibold text-sm transition-colors cursor-pointer min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSendingReset ? (
                  <span>Sending email</span>
                ) : (
                  <span>Send recovery email</span>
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
                className="inline-flex items-center gap-1 text-xs font-semibold text-ink hover:underline cursor-pointer"
              >
                <span>&larr;</span>
                <span>Back to mobile OTP sign in</span>
              </button>
            </div>
          </form>
        )}

        {/* Footer info & Nivaro branding */}
        <div className="pt-2 text-center border-t border-hairline space-y-1">
          <p className="text-xs text-ink">
            Nivaro &bull; Home Services, Made Simple
          </p>
        </div>

      </div>
    </div>
  );
};
