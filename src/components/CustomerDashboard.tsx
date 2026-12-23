import React, { useState, useEffect } from 'react';
import { AddressText } from './ui/AddressText';
import { useTheme } from '../context/ThemeContext';
import { PageSkeleton } from './ui/Skeleton';
import { 
  Wrench, 
  Phone, 
  MapPin, 
  Calendar, 
  Clock, 
  Star, 
  AlertCircle, 
  CheckCircle2, 
  ArrowLeft, 
  LogOut, 
  ShieldAlert, 
  PlusCircle, 
  Send,
  HelpCircle,
  Clock3,
  CalendarCheck,
  Receipt,
  CreditCard,
  XCircle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Sun,
  Monitor,
  Moon,
} from 'lucide-react';
import { 
  BookingRecord, 
  CustomerProfile, 
  SupportTicket, 
  SupportTicketIssueType,
  CustomerInvoice,
  PaymentRecord
} from '../types';
import { bookingService } from '../services/bookingService';
import { customerService } from '../services/customerService';
import { getCustomerTickets, supportService } from '../services/supportService';
import { technicianService } from '../services/technicianService';
import { clearCachedCustomerData } from '../services/clearCachedData';
import { paymentService } from '../services/paymentService';
import { authService } from '../services/authService';

interface CustomerDashboardProps {
  onBackToHome?: () => void;
  onOpenBooking?: () => void;
}

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  onBackToHome,
  onOpenBooking,
}) => {
  const { theme, setTheme } = useTheme();
  const [customer, setCustomer] = useState<CustomerProfile | null>(() => {
    return customerService.getCurrentCustomer();
  });

  const [activeTab, setActiveTab] = useState<'bookings' | 'payments' | 'invoices' | 'support' | 'settings'>('bookings');
  const [customerBookings, setCustomerBookings] = useState<BookingRecord[]>([]);
  const [customerTickets, setCustomerTickets] = useState<SupportTicket[]>([]);
  const [isLoadingTickets, setIsLoadingTickets] = useState<boolean>(false);
  const [ticketLoadError, setTicketLoadError] = useState<string | null>(null);
  const [customerInvoices, setCustomerInvoices] = useState<CustomerInvoice[]>([]);
  const [customerPayments, setCustomerPayments] = useState<PaymentRecord[]>([]);
  const [isLoadingPayments, setIsLoadingPayments] = useState<boolean>(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  // Rating modal/inline state per booking: bookingId -> { rating, note }
  const [hoverRating, setHoverRating] = useState<Record<string, number>>({});
  const [ratingNotes, setRatingNotes] = useState<Record<string, string>>({});
  const [submittingRatingId, setSubmittingRatingId] = useState<string | null>(null);
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(null);

  // Problem reporting form state
  const [ticketBookingId, setTicketBookingId] = useState<string>('');
  const [ticketIssueType, setTicketIssueType] = useState<SupportTicketIssueType>('Work Quality');
  const [ticketDescription, setTicketDescription] = useState<string>('');
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [isSubmittingTicket, setIsSubmittingTicket] = useState<boolean>(false);

  // Recovery Flow State (Supabase Auth)
  const [isRecoveryMode, setIsRecoveryMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const isCustPath = window.location.pathname.includes('/customer') || window.location.hash.includes('#customer');
      if (isCustPath) {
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
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Subscribe to customer recovery parameters on mount
  useEffect(() => {
    const unsubRecovery = authService.onPasswordRecovery((active) => {
      const isCustPath = window.location.pathname.includes('/customer') || window.location.hash.includes('#customer');
      if (active && isCustPath) {
        setIsRecoveryMode(true);
      }
    });

    const verifyRecoveryUrl = async () => {
      const isCustPath = window.location.pathname.includes('/customer') || window.location.hash.includes('#customer');
      if (isCustPath) {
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

  // Subscribe to customer session updates
  useEffect(() => {
    const unsubCustomer = customerService.subscribe((current) => {
      setCustomer(current ? { ...current } : null);
    });
    return () => unsubCustomer();
  }, []);

  // Reload customer bookings, tickets, invoices, and payments with strict authorization
  useEffect(() => {
    if (!customer) {
      setCustomerBookings([]);
      setCustomerTickets([]);
      setCustomerInvoices([]);
      setCustomerPayments([]);
      return;
    }

    const loadData = () => {
      try {
        const bList = bookingService.getBookingsForCustomer(customer.id, customer.id);
        setCustomerBookings(bList);
      } catch (err) {
        console.error('Failed loading authorized bookings:', err);
        setCustomerBookings([]);
      }

      try {
        const tList = supportService.getTicketsForCustomer(customer.id, customer.id);
        // Tickets hydrated from the server stay; only add ones raised on this device.
        setCustomerTickets((prev) => {
          const own = prev.filter((t) => t.customerId === customer.id);
          const known = new Set(own.map((t) => t.id));
          return [...tList.filter((t) => !known.has(t.id)), ...own];
        });
      } catch (err) {
        console.error('Failed loading authorized tickets:', err);
        setCustomerTickets([]);
      }

      try {
        const invList = bookingService.getInvoicesForCustomer(customer.id, customer.id);
        setCustomerInvoices(invList);
      } catch (err) {
        console.error('Failed loading authorized invoices:', err);
        setCustomerInvoices([]);
      }

      setIsLoadingPayments(true);
      setPaymentError(null);
      try {
        const pList = paymentService.getPaymentsForCustomer(customer.id, customer.id);
        setCustomerPayments(pList);
      } catch (err: any) {
        console.error('Failed loading authorized payments:', err);
        setPaymentError(err.message || 'Failed to load authorized payments.');
        setCustomerPayments([]);
      } finally {
        setIsLoadingPayments(false);
      }
    };

    loadData();

    const unsubBookings = bookingService.subscribe(() => loadData());
    const unsubSupport = supportService.subscribe(() => loadData());
    const unsubPayments = paymentService.subscribe(() => loadData());
    const unsubTechnicians = technicianService.subscribe(() => loadData());

    // Fetch once per sign-in. These calls notify the subscribers above, so fetching
    // from inside loadData would request the database again in an endless loop.
    bookingService.fetchBookingsForCustomer(customer.id, customer.id).catch((err) => {
      console.warn('Customer bookings remote sync note:', err);
    });
    technicianService.fetchFromSupabase().catch((err) => {
      console.warn('Assigned technician sync note:', err);
    });

    return () => {
      unsubBookings();
      unsubSupport();
      unsubPayments();
      unsubTechnicians();
    };
  }, [customer?.id]);

  // Hydrate this customer's tickets from the server. The BFF scopes rows to the JWT.
  useEffect(() => {
    if (!customer) {
      setIsLoadingTickets(false);
      setTicketLoadError(null);
      return;
    }

    let cancelled = false;
    setIsLoadingTickets(true);
    setTicketLoadError(null);

    getCustomerTickets()
      .then((tickets) => {
        if (!cancelled) setCustomerTickets(tickets);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed loading customer support tickets:', err);
        setTicketLoadError('Could not load your support tickets. Please refresh.');
      })
      .finally(() => {
        if (!cancelled) setIsLoadingTickets(false);
      });

    return () => {
      cancelled = true;
    };
  }, [customer?.id]);

  const handleLogout = () => {
    customerService.logout();
    clearCachedCustomerData();
    if (onBackToHome) {
      onBackToHome();
    } else {
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleNavigateHome = () => {
    if (onBackToHome) {
      onBackToHome();
    } else {
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleBookService = () => {
    if (onOpenBooking) {
      onOpenBooking();
    } else {
      window.history.pushState({}, '', '/book');
      window.dispatchEvent(new PopStateEvent('popstate'));
      const el = document.getElementById('booking');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Submit Rating
  const handleRateJob = async (bookingId: string, ratingValue: number) => {
    const note = ratingNotes[bookingId] || '';
    try {
      await bookingService.updateBookingRating(bookingId, ratingValue, note, customer?.id);
      setNotification(`Thank you! Your ${ratingValue}-star rating has been recorded.`);
      setSubmittingRatingId(null);
    } catch (err: unknown) {
      setNotification(`Your rating was not saved: ${(err as Error).message || 'please try again.'}`);
    }
    setTimeout(() => setNotification(null), 5000);
  };

  // Cancel Service Booking
  const handleCancelBooking = async (bookingId: string) => {
    if (!customer?.id) return;
    if (!window.confirm('Are you sure you want to cancel this service booking?')) return;
    setCancellingBookingId(bookingId);
    try {
      await bookingService.cancelBooking(bookingId, customer.id);
      setNotification('Your service booking request has been cancelled.');
      setTimeout(() => setNotification(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to cancel booking.';
      alert(msg);
    } finally {
      setCancellingBookingId(null);
    }
  };

  // Submit Support Ticket
  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setTicketError(null);

    if (!customer) return;

    if (!ticketBookingId.trim()) {
      setTicketError('Please select or specify the relevant Booking Reference ID.');
      return;
    }

    if (!ticketDescription.trim() || ticketDescription.trim().length < 10) {
      setTicketError('Please provide a description of the issue (at least 10 characters).');
      return;
    }

    setIsSubmittingTicket(true);
    try {
      const newTicket = await supportService.createTicket(
        customer.id,
        ticketBookingId.trim(),
        ticketIssueType,
        ticketDescription.trim()
      );

      setNotification(`Support ticket #${newTicket.id} submitted successfully.`);
      setTicketDescription('');
      setTimeout(() => setNotification(null), 5000);
    } catch (err: any) {
      setTicketError(err.message || 'Failed to submit support ticket.');
    } finally {
      setIsSubmittingTicket(false);
    }
  };

  const handleOpenReportForBooking = (bookingId: string) => {
    setTicketBookingId(bookingId);
    setActiveTab('support');
    window.scrollTo({ top: 300, behavior: 'smooth' });
  };

  /**
   * Secure Customer Password Update via Supabase Auth updateUser
   */
  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);
    setRecoverySuccess(null);

    const cleanNew = newPassword.trim();
    const cleanConfirm = confirmPassword.trim();

    if (!cleanNew || cleanNew.length < 6) {
      setRecoveryError('Password must be at least 6 characters long.');
      return;
    }

    if (cleanNew !== cleanConfirm) {
      setRecoveryError('Passwords do not match. Please verify and try again.');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      await authService.updateCustomerPassword(cleanNew);
      setRecoverySuccess(
        'Password changed. Log in with the new one.'
      );
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setIsRecoveryMode(false);
        setRecoverySuccess(null);
        setNotification('Password changed. Log in with the new one.');
        setTimeout(() => setNotification(null), 5000);
      }, 3500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update customer password.';
      setRecoveryError(msg);
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // =========================================================================
  // VIEW: RECOVERY SCREEN (When Customer opens email reset link)
  // =========================================================================
  if (isRecoveryMode) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-4 sm:p-6 font-sans">
        <div className="w-full max-w-lg bg-surface-elevated rounded-2xl border border-hairline shadow-subtle p-6 sm:p-10 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-xl bg-surface-subtle p-1.5 border border-hairline shadow-subtle flex items-center justify-center mx-auto">
              <KeyRound className="w-8 h-8 text-ink" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-ink">Nivaro</h1>
              <h2 className="text-2xl font-semibold text-ink mt-1">Reset customer password</h2>
              <p className="text-xs font-medium text-ink mt-0.5">
                Set a new secure password for your  customer account.
              </p>
            </div>
          </div>

          {recoveryError && (
            <div role="alert" className="p-3.5 rounded-lg bg-status-error-soft border border-hairline text-status-error-text text-xs sm:text-sm font-semibold flex items-start gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-status-error-text shrink-0 mt-0.5" />
              <div className="space-y-2 flex-1">
                <span>{recoveryError}</span>
                {recoveryError.toLowerCase().includes('expired') && (
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsRecoveryMode(false);
                        setRecoveryError(null);
                        window.history.pushState({}, '', '/login');
                        window.dispatchEvent(new PopStateEvent('popstate'));
                      }}
                      className="text-xs font-semibold text-ink underline hover:text-ink cursor-pointer"
                    >
                      Request a new password reset email
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {recoverySuccess && (
            <div className="space-y-4">
              <div role="status" className="p-3.5 rounded-lg bg-status-success-soft border border-hairline text-status-success-text text-xs sm:text-sm font-semibold flex items-start gap-2.5 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0 mt-0.5" />
                <span className="leading-relaxed">{recoverySuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsRecoveryMode(false);
                  setRecoverySuccess(null);
                  window.history.pushState({}, '', '/login');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }}
                className="w-full py-3 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm transition-colors cursor-pointer"
              >
                Sign in to your account
              </button>
            </div>
          )}

          {!recoverySuccess && (
            <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  New password <span className="text-status-error-text">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter at least 6 characters"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-hairline bg-surface-elevated text-ink placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-brand pr-10"
                    disabled={isUpdatingPassword}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-ink hover:text-ink"
                    tabIndex={-1}
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Confirm new password <span className="text-status-error-text">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-hairline bg-surface-elevated text-ink placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-brand pr-10"
                    disabled={isUpdatingPassword}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-ink hover:text-ink"
                    tabIndex={-1}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="text-xs text-ink space-y-1 pt-1">
                <p>• Password must be at least 6 characters long.</p>
                <p>• Both passwords must match.</p>
              </div>

              <button
                type="submit"
                disabled={isUpdatingPassword || !newPassword || !confirmPassword}
                className="w-full mt-2 py-3 px-4 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-50 text-on-primary font-semibold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                {isUpdatingPassword ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving password</span>
                  </>
                ) : (
                  <span>Reset password</span>
                )}
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-hairline text-center">
            <button
              type="button"
              onClick={handleNavigateHome}
              className="text-xs text-ink hover:underline font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to homepage</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // If not logged in, prompt to log in or return home
  if (!customer) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex flex-col justify-center items-center px-4 py-12 font-sans">
        <div className="w-full max-w-md bg-surface-elevated rounded-2xl border border-hairline shadow-subtle p-8 text-center space-y-5">
          {/* Nivaro logo on its white backing */}
          <div className="h-14 px-5 py-2.5 rounded-2xl nv-logo-plate shadow-subtle flex items-center justify-center mx-auto w-fit">
            <img
              src="/brand/nivaro-logo-horizontal.png"
              alt="Nivaro"
              className="h-9 w-auto object-contain"
              width={643}
              height={160}
            />
          </div>

          <div>
            <h2 className="text-xl font-semibold text-ink">
              Customer account session
            </h2>
            <p className="text-xs text-ink font-semibold mt-1">
              Please sign in to view your bookings
            </p>
          </div>

          <p className="text-xs text-ink leading-relaxed">
            You are currently signed out. Please return to the homepage and click &quot;Sign In&quot; to view your bookings and report problems.
          </p>

          <button
            type="button"
            onClick={handleNavigateHome}
            className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-white" />
            <span>Return to homepage</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink font-sans flex flex-col">
      {/* Top Header Navigation */}
      <header className="sticky top-0 z-40 bg-surface-elevated border-b border-hairline shadow-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={handleNavigateHome}
              className="p-2 rounded-lg text-ink hover:bg-surface-subtle border border-hairline transition-colors cursor-pointer"
              title="Return to homepage"
            >
              <ArrowLeft className="w-5 h-5 text-ink" />
            </button>

            <div className="flex items-center gap-3">
              {/* Nivaro logo on its white backing */}
              <div className="h-10 px-2 sm:px-3.5 py-1.5 rounded-xl nv-logo-plate flex items-center justify-center shadow-subtle shrink-0">
                <picture>
                  <source media="(max-width: 639px)" srcSet="/brand/nivaro-icon.png" width={192} height={192} />
                  <img
                    src="/brand/nivaro-logo-horizontal.png"
                    alt="Nivaro"
                    className="h-6 w-auto object-contain"
                    width={643}
                    height={160}
                  />
                </picture>
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-semibold text-ink leading-tight">
                  My account dashboard
                </h1>
                <p className="text-xs font-semibold text-ink">
                   Ward Services &bull; Nivaro
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden md:flex flex-col text-right">
              <span className="text-xs font-semibold text-ink">
                {customer.fullName}
              </span>
              <span className="text-xs font-medium text-ink">
                +91 {customer.phoneNumber}
              </span>
            </div>

            <button
              type="button"
              onClick={handleBookService}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-semibold text-xs transition-colors cursor-pointer"
            >
              <CalendarCheck className="w-4 h-4 text-white" />
              <span>Book new service</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-hairline hover:bg-status-error-soft text-status-error-text font-semibold text-xs transition-colors cursor-pointer"
              title="Log out of customer account"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>

        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
        
        {/* Notification Toast */}
        {notification && (
          <div role="status" className="p-3.5 rounded-lg bg-status-success-soft border border-hairline text-status-success-text text-xs sm:text-sm font-semibold flex items-center gap-2.5 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0" />
            <span>{notification}</span>
          </div>
        )}

        {/* Profile Card & Tab Switcher */}
        <div className="bg-surface-elevated rounded-2xl border border-hairline p-6 shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xl font-semibold text-ink">
                Hello, {customer.fullName}
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-surface-subtle text-ink text-xs font-semibold border border-hairline">
                {customer.displayId || customer.id}
              </span>
            </div>
            <p className="text-xs text-ink">
              Registered phone: <strong className="text-ink">+91 {customer.phoneNumber}</strong>
              {customer.email && <> &bull; Email: <strong className="text-ink">{customer.email}</strong></>}
            </p>
          </div>

          <div className="flex flex-wrap rounded-xl bg-surface-subtle p-1 border border-hairline w-full md:w-auto gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('bookings')}
              className={`flex-1 md:flex-initial px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'bookings'
                  ? 'bg-primary text-on-primary'
                  : 'text-ink hover:text-ink'
              }`}
            >
              My Bookings ({customerBookings.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className={`flex-1 md:flex-initial px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'payments'
                  ? 'bg-primary text-on-primary'
                  : 'text-ink hover:text-ink'
              }`}
            >
              Payment History ({customerPayments.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('invoices')}
              className={`flex-1 md:flex-initial px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'invoices'
                  ? 'bg-primary text-on-primary'
                  : 'text-ink hover:text-ink'
              }`}
            >
              Invoices ({customerInvoices.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('support')}
              className={`flex-1 md:flex-initial px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'support'
                  ? 'bg-primary text-on-primary'
                  : 'text-ink hover:text-ink'
              }`}
            >
              Report a Problem ({customerTickets.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`flex-1 md:flex-initial px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-primary text-on-primary'
                  : 'text-ink hover:text-ink'
              }`}
            >
              Settings
            </button>
          </div>
        </div>

        {/* TAB 1: MY BOOKINGS LIST */}
        {activeTab === 'bookings' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-ink">
                Active &amp; Past Service Bookings
              </h2>
              <button
                type="button"
                onClick={handleBookService}
                className="text-xs font-semibold text-brand hover:text-brand hover:underline cursor-pointer"
              >
                + Book another service
              </button>
            </div>

            {customerBookings.length === 0 ? (
              <div className="bg-surface-elevated rounded-2xl border border-hairline p-10 text-center space-y-4 shadow-subtle">
                <div className="w-14 h-14 rounded-xl bg-surface-subtle p-2 border border-hairline flex items-center justify-center mx-auto text-brand">
                  <CalendarCheck className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-ink">
                    No bookings yet
                  </h3>
                  <p className="text-xs text-ink mt-1 max-w-md mx-auto leading-relaxed">
                    Your service bookings will appear here once you book a service.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleBookService}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm transition-colors cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4 text-white" />
                  <span>Book a service</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {customerBookings.map((b) => {
                  const assignedTech = b.assignedTechnicianId
                    ? technicianService.getAllTechnicians().find((t) => t.id === b.assignedTechnicianId)
                    : undefined;
                  const resolvedTechPhone = b.assignedTechnicianPhone || assignedTech?.phoneNumber;
                  const resolvedTechName = b.assignedTechnicianName || assignedTech?.fullName;

                  const isCompleted = b.status === 'Completed';

                  return (
                    <div 
                      key={b.id}
                      className="bg-surface-elevated rounded-2xl border border-hairline shadow-subtle hover:border-brand transition-colors p-5 sm:p-6 space-y-4"
                    >
                      {/* Top Bar: Ref ID, Category & Live Status */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-hairline">
                        <div className="flex items-center gap-2.5">
                          <span className="px-3 py-1 rounded-lg bg-surface-subtle border border-hairline text-ink font-semibold text-xs sm:text-sm">
                            {b.id}
                          </span>
                          <span className="text-xs sm:text-sm font-semibold text-ink">
                            {b.serviceCategory}
                          </span>
                        </div>

                        {/* Accessible Status Badge (icon + text + border) */}
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                            b.status === 'Completed'
                              ? 'bg-status-success-soft text-status-success-text border-hairline'
                              : b.status === 'In Progress' || b.status === 'Accepted'
                              ? 'bg-brand/10 text-brand border-brand/30'
                              : b.status === 'Assigned'
                              ? 'bg-surface-subtle text-ink border-hairline'
                              : b.status === 'Cancelled'
                              ? 'bg-status-error-soft text-status-error-text border-hairline'
                              : 'bg-surface-subtle text-ink border-hairline'
                          }`}>
                            {b.status === 'Completed' && <CheckCircle2 className="w-3.5 h-3.5 text-status-success-text shrink-0" />}
                            {(b.status === 'In Progress' || b.status === 'Accepted') && <Clock className="w-3.5 h-3.5 text-brand shrink-0" />}
                            {b.status === 'Assigned' && <Calendar className="w-3.5 h-3.5 text-ink shrink-0" />}
                            {b.status === 'Cancelled' && <XCircle className="w-3.5 h-3.5 text-status-error-text shrink-0" />}
                            {b.status === 'New' && <AlertCircle className="w-3.5 h-3.5 text-ink shrink-0" />}
                            <span>{b.status}</span>
                          </span>
                        </div>
                      </div>

                      {/* Booking Details Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="space-y-1">
                          <span className="text-ink font-semibold text-xs block">
                            Locality &amp; Address
                          </span>
                          <div className="flex items-center gap-1.5 font-semibold text-ink">
                            <MapPin className="w-3.5 h-3.5 text-ink shrink-0" />
                            <span>{b.neighborhood}</span>
                          </div>
                          <p className="text-ink break-words"><AddressText address={b.address} /></p>
                        </div>

                        <div className="space-y-1">
                          <span className="text-ink font-semibold text-xs block">
                            Scheduled Date &amp; Time
                          </span>
                          <div className="flex items-center gap-1.5 font-semibold text-ink">
                            <Calendar className="w-3.5 h-3.5 text-ink shrink-0" />
                            <span>{b.preferredDate}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-ink">
                            <Clock className="w-3.5 h-3.5 text-ink shrink-0" />
                            <span>{b.timeSlot}</span>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="text-ink font-semibold text-xs block">
                            Issue description
                          </span>
                          <p className="text-ink font-medium line-clamp-2">
                            {b.description || 'No specific description provided.'}
                          </p>
                        </div>
                      </div>

                      {/* Assigned Technician Banner (If Assigned) */}
                      {resolvedTechName && (
                        <div className="p-3.5 rounded-xl bg-surface-subtle border border-hairline flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-surface-subtle border border-hairline flex items-center justify-center text-ink font-semibold shrink-0">
                              <Wrench className="w-4 h-4 text-ink" />
                            </div>
                            <div>
                              <p className="font-semibold text-ink text-sm">
                                Assigned Technician: {resolvedTechName}
                              </p>
                              {resolvedTechPhone && (
                                <p className="text-ink font-medium">
                                  Direct Contact: +91 {resolvedTechPhone}
                                </p>
                              )}
                            </div>
                          </div>

                          {resolvedTechPhone && (
                            <a
                              href={`tel:+91${resolvedTechPhone}`}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-semibold text-xs transition-colors"
                            >
                              <Phone className="w-3.5 h-3.5 text-ink" />
                              <span>Call technician</span>
                            </a>
                          )}
                        </div>
                      )}

                      {/* Interactive Star Rating Widget (For Completed Jobs) */}
                      {isCompleted && (
                        <div className="p-4 rounded-xl bg-surface-subtle border border-hairline space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-ink">
                              Rate technician service
                            </span>
                            <span className="text-xs font-semibold text-ink">
                              {b.serviceRating ? `${b.serviceRating} / 5 Stars` : 'Tap stars to rate'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {[1, 2, 3, 4, 5].map((star) => {
                              const activeStars = hoverRating[b.id] !== undefined ? hoverRating[b.id] : (b.serviceRating || 0);
                              return (
                                <button
                                  key={star}
                                  type="button"
                                  onMouseEnter={() => setHoverRating(prev => ({ ...prev, [b.id]: star }))}
                                  onMouseLeave={() => setHoverRating(prev => {
                                    const copy = { ...prev };
                                    delete copy[b.id];
                                    return copy;
                                  })}
                                  onClick={() => {
                                    setSubmittingRatingId(b.id);
                                    handleRateJob(b.id, star);
                                  }}
                                  className="p-1 cursor-pointer transition-transform focus:outline-none"
                                  aria-label={`Rate ${star} star`}
                                >
                                  <Star 
                                    className={`w-6 h-6 ${
                                      star <= activeStars 
                                        ? 'text-status-warning-text fill-status-warning' 
                                        : 'text-ink-muted'
                                    }`} 
                                  />
                                </button>
                              );
                            })}
                          </div>

                          {submittingRatingId === b.id && (
                            <div className="pt-2 flex gap-2">
                              <input
                                type="text"
                                placeholder="Optional feedback (e.g., prompt and neat work!)"
                                value={ratingNotes[b.id] || ''}
                                onChange={(e) => setRatingNotes({ ...ratingNotes, [b.id]: e.target.value })}
                                className="flex-1 px-3 py-1.5 rounded-lg border border-hairline text-xs bg-surface-elevated text-ink focus:outline-none focus:border-brand"
                              />
                              <button
                                type="button"
                                onClick={() => handleRateJob(b.id, b.serviceRating || 5)}
                                className="px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hover font-semibold text-xs text-on-primary transition-colors cursor-pointer"
                              >
                                Save review
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Footer Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-hairline text-xs">
                        <span className="text-ink">
                          Created: {new Date(b.createdAt).toLocaleDateString()}
                          {b.finalBillAmount ? ` • Final Bill: ₹${b.finalBillAmount}` : ''}
                        </span>

                        <div className="flex items-center gap-3">
                          {(b.status === 'New' || b.status === 'Contacted') && (
                            <button
                              type="button"
                              onClick={() => handleCancelBooking(b.id)}
                              disabled={cancellingBookingId === b.id}
                              className="inline-flex items-center gap-1 text-status-error-text hover:text-status-error-text hover:underline font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5 text-status-error-text" />
                              <span>{cancellingBookingId === b.id ? 'Cancelling' : 'Cancel request'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenReportForBooking(b.id)}
                            className="inline-flex items-center gap-1.5 text-ink hover:underline font-semibold transition-colors cursor-pointer"
                          >
                            <ShieldAlert className="w-3.5 h-3.5 text-ink" />
                            <span>Report an issue</span>
                          </button>
                        </div>
                      </div>

                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: REPORT A PROBLEM / SUPPORT FORM & TICKETS */}
        {activeTab === 'support' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Form Column */}
            <div className="lg:col-span-5 bg-surface-elevated rounded-2xl border border-hairline p-6 shadow-subtle space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-surface-subtle p-1.5 border border-hairline flex items-center justify-center text-ink">
                    <ShieldAlert className="w-4 h-4 text-ink" />
                  </div>
                  <h2 className="text-base font-semibold text-ink">
                    Submit support ticket
                  </h2>
                </div>
                <p className="text-xs text-ink">
                  Report any service quality, billing, or technician issues directly to  operations.
                </p>
              </div>

              {ticketError && (
                <div role="alert" className="p-3 rounded-lg bg-status-error-soft border border-hairline text-status-error-text text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-status-error-text shrink-0" />
                  <span>{ticketError}</span>
                </div>
              )}

              <form onSubmit={handleSubmitTicket} className="space-y-3.5" noValidate>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Related booking reference *
                  </label>
                  {customerBookings.length > 0 ? (
                    <select
                      value={ticketBookingId}
                      onChange={(e) => setTicketBookingId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-hairline text-xs sm:text-sm font-semibold text-ink bg-surface-subtle focus:bg-surface-elevated focus:outline-none focus:border-brand"
                      required
                    >
                      <option value="">-- Select Your Booking --</option>
                      {customerBookings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.id} &bull; {b.serviceCategory} ({b.preferredDate})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      placeholder="e.g. LH-2026-7K3QX9MD"
                      value={ticketBookingId}
                      onChange={(e) => setTicketBookingId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-hairline text-xs sm:text-sm font-semibold text-ink bg-surface-subtle focus:bg-surface-elevated focus:outline-none focus:border-brand"
                      required
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Issue category *
                  </label>
                  <select
                    value={ticketIssueType}
                    onChange={(e) => setTicketIssueType(e.target.value as SupportTicketIssueType)}
                    className="w-full px-3 py-2.5 rounded-lg border border-hairline text-xs sm:text-sm font-semibold text-ink bg-surface-subtle focus:bg-surface-elevated focus:outline-none focus:border-brand"
                  >
                    <option value="Work Quality">Work quality / repair defect</option>
                    <option value="Delayed Arrival">Delayed arrival / no show</option>
                    <option value="Billing Dispute">Billing dispute / overcharging</option>
                    <option value="Technician Behavior">Technician behavior</option>
                    <option value="Incomplete Work">Incomplete work</option>
                    <option value="Other">Other inquiry / assistance</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Problem details *
                  </label>
                  <textarea
                    rows={4}
                    value={ticketDescription}
                    onChange={(e) => setTicketDescription(e.target.value)}
                    placeholder="Please explain what went wrong and how we can resolve it for you..."
                    className="w-full px-3 py-2.5 rounded-lg border border-hairline text-xs sm:text-sm font-medium text-ink bg-surface-subtle focus:bg-surface-elevated focus:outline-none focus:border-brand"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingTicket}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm transition-colors cursor-pointer min-h-[44px]"
                >
                  <Send className="w-4 h-4 text-white" />
                  <span>{isSubmittingTicket ? 'Sending' : 'Send'}</span>
                </button>
              </form>

              <div className="p-3 rounded-lg bg-surface-subtle border border-hairline text-xs text-ink space-y-1">
                <p className="font-semibold">Need immediate help?</p>
                <p className="text-ink">
                  Email Nivaro Support directly at{' '}
                  <a href="mailto:contact@nivaro.in" className="font-semibold underline text-ink">
                    contact@nivaro.in
                  </a>.
                </p>
              </div>
            </div>

            {/* Tickets List Column */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-ink">
                  My Support Tickets &amp; Resolutions ({customerTickets.length})
                </h3>
              </div>

              {ticketLoadError && (
                <div role="alert" className="p-3 rounded-lg bg-status-error-soft border border-hairline text-status-error-text text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-status-error-text shrink-0" />
                  <span>{ticketLoadError}</span>
                </div>
              )}

              {isLoadingTickets && (
                <div className="bg-surface-elevated rounded-2xl border border-hairline p-2">
                  <PageSkeleton variant="table" />
                </div>
              )}

              {!isLoadingTickets && !ticketLoadError && customerTickets.length === 0 && (
                <div className="bg-surface-elevated rounded-2xl border-2 border-dashed border-hairline p-8 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-status-success-text mx-auto" />
                  <h4 className="text-sm font-semibold text-ink">
                    No active support tickets
                  </h4>
                  <p className="text-xs text-ink max-w-sm mx-auto">
                    Any reported problems or complaints regarding your bookings will appear here with live admin resolution updates.
                  </p>
                </div>
              )}

              {!isLoadingTickets && customerTickets.length > 0 && (
                <div className="space-y-3">
                  {customerTickets.map((t) => (
                    <div 
                      key={t.id}
                      className="bg-surface-elevated rounded-2xl border border-hairline p-5 space-y-3 shadow-subtle"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-lg bg-surface-subtle border border-hairline text-ink text-xs font-semibold">
                            {t.id}
                          </span>
                          <span className="text-xs font-semibold text-ink">
                            Ref: {t.bookingId}
                          </span>
                        </div>

                        {/* Accessible Status Indicator (icon + text + border) */}
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          t.status === 'Resolved'
                            ? 'bg-status-success-soft text-status-success-text border-hairline'
                            : t.status === 'In Review'
                            ? 'bg-status-warning-soft text-status-warning-text border-hairline'
                            : 'bg-status-error-soft text-status-error-text border-hairline'
                        }`}>
                          {t.status === 'Resolved' && <CheckCircle2 className="w-3 h-3 text-status-success-text shrink-0" />}
                          {t.status === 'In Review' && <Clock className="w-3 h-3 text-status-warning-text shrink-0" />}
                          {t.status !== 'Resolved' && t.status !== 'In Review' && <AlertCircle className="w-3 h-3 text-status-error-text shrink-0" />}
                          <span>{t.status}</span>
                        </span>
                      </div>

                      <div>
                        <span className="text-xs font-semibold text-ink block">
                          Category: {t.issueType}
                        </span>
                        <p className="text-xs text-ink font-medium mt-0.5 leading-relaxed">
                          {t.description}
                        </p>
                      </div>

                      {t.resolutionNote && (
                        <div className="p-3 rounded-lg bg-status-success-soft border border-hairline text-xs">
                          <span className="font-semibold text-status-success-text block mb-0.5">
                            Admin resolution:
                          </span>
                          <p className="text-status-success-text">
                            {t.resolutionNote}
                          </p>
                        </div>
                      )}

                      <div className="pt-2 border-t border-hairline flex items-center justify-between text-xs text-ink">
                        <span className="flex items-center gap-1">
                          <Clock3 className="w-3.5 h-3.5 text-ink" />
                          <span>Reported: {new Date(t.createdAt).toLocaleDateString()}</span>
                        </span>
                        <span className="flex items-center gap-1 font-semibold text-ink">
                          <HelpCircle className="w-3.5 h-3.5 text-ink" />
                          <span>Visible to  dispatch admin</span>
                        </span>
                      </div>

                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        )}

        {/* TAB: SETTINGS */}
        {activeTab === 'settings' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-ink">
                Settings
              </h2>
            </div>

            {/* Appearance */}
            <div className="bg-primary rounded-2xl border border-hairline overflow-hidden">
              <div className="p-5 border-b border-hairline">
                <h3 className="text-sm font-semibold text-ink">
                  Appearance
                </h3>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Choose your app theme preference.
                </p>
              </div>
              <div className="p-5 space-y-4">
                <div className="inline-flex items-center gap-1 rounded-xl border border-hairline bg-surface-subtle">
                  {([
                    { id: 'light', label: 'Light', icon: <Sun className="w-4 h-4" /> },
                    { id: 'system', label: 'System', icon: <Monitor className="w-4 h-4" /> },
                    { id: 'dark', label: 'Dark', icon: <Moon className="w-4 h-4" /> },
                  ] as const).map((option) => {
                    const active = theme === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setTheme(option.id)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-full text-xs font-medium transition-colors ${
                          active
                            ? 'bg-primary text-on-primary'
                            : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                        }`}
                      >
                        {option.icon}
                        <span>{option.label}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-ink-secondary">
                  {theme === 'system'
                    ? 'Follows your device preference.'
                    : theme === 'dark'
                    ? 'Dark theme is active.'
                    : 'Light theme is active.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB: PAYMENT HISTORY (STRICT SERVER-AUTHORIZED LEDGER) */}
        {activeTab === 'payments' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-ink">
                  Customer payment history
                </h2>
                <p className="text-xs text-ink">
                  Official receipts and authenticated transaction records for services completed in .
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-lg bg-surface-subtle border border-hairline text-ink text-xs font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-status-success-text" />
                  <span>Verified Identity: {customer.displayId || customer.id}</span>
                </span>
              </div>
            </div>

            {/* Loading State */}
            {isLoadingPayments && (
              <div className="bg-surface-elevated rounded-2xl border border-hairline p-2">
                <PageSkeleton variant="table" />
              </div>
            )}

            {/* Error State */}
            {paymentError && (
              <div role="alert" className="p-4 rounded-xl bg-status-error-soft border border-hairline text-status-error-text text-xs sm:text-sm font-semibold flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <AlertCircle className="w-5 h-5 text-status-error-text shrink-0" />
                  <span>{paymentError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (customer) {
                      setIsLoadingPayments(true);
                      setPaymentError(null);
                      try {
                        const pList = paymentService.getPaymentsForCustomer(customer.id, customer.id);
                        setCustomerPayments(pList);
                      } catch (err: any) {
                        setPaymentError(err.message || 'Failed to load authorized payments.');
                      } finally {
                        setIsLoadingPayments(false);
                      }
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-status-danger text-white text-xs font-semibold hover:bg-status-danger-hover cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Empty State */}
            {!isLoadingPayments && !paymentError && customerPayments.length === 0 && (
              <div className="bg-surface-elevated rounded-2xl border-2 border-dashed border-hairline p-10 text-center space-y-4">
                <div className="w-14 h-14 rounded-xl bg-surface-subtle p-2 border border-hairline flex items-center justify-center mx-auto text-ink">
                  <CreditCard className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-ink">
                    No payment records found
                  </h3>
                  <p className="text-xs text-ink mt-1 max-w-md mx-auto">
                    Authentic payment records are generated only upon completed service and verified settlement. No fabricated transactions are displayed.
                  </p>
                </div>
              </div>
            )}

            {/* Authorized Payment Records List */}
            {!isLoadingPayments && !paymentError && customerPayments.length > 0 && (
              <div className="grid grid-cols-1 gap-4">
                {customerPayments.map((p) => (
                  <div
                    key={p.id}
                    className="bg-surface-elevated rounded-2xl border border-hairline shadow-subtle hover:border-brand transition-colors p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-hairline">
                      <div className="flex items-center gap-2.5">
                        <span className="px-3 py-1 rounded-lg bg-surface-subtle border border-hairline text-ink font-semibold text-xs sm:text-sm">
                          {p.id}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-ink">
                          Ref: {p.bookingId}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {/* Accessible Status Indicator (icon + text + border) */}
                        <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold border ${
                          p.status === 'Paid'
                            ? 'bg-status-success-soft text-status-success-text border-hairline'
                            : p.status === 'Refunded'
                            ? 'bg-status-error-soft text-status-error-text border-hairline'
                            : 'bg-status-warning-soft text-status-warning-text border-hairline'
                        }`}>
                          {p.status === 'Paid' && <CheckCircle2 className="w-3.5 h-3.5 text-status-success-text shrink-0" />}
                          {p.status === 'Refunded' && <AlertCircle className="w-3.5 h-3.5 text-status-error-text shrink-0" />}
                          {p.status !== 'Paid' && p.status !== 'Refunded' && <Clock className="w-3.5 h-3.5 text-status-warning-text shrink-0" />}
                          <span>{p.status}</span>
                        </span>

                        {p.refundStatus && p.refundStatus !== 'None' && (
                          <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold border bg-brand/10 text-brand border-brand/25">
                            Refund: {p.refundStatus} {p.refundAmount ? `(₹${p.refundAmount})` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="space-y-1">
                        <span className="text-ink font-semibold text-xs block">
                          Payment method
                        </span>
                        <div className="flex items-center gap-1.5 font-semibold text-ink">
                          <CreditCard className="w-3.5 h-3.5 text-ink shrink-0" />
                          <span>{p.paymentMethod}</span>
                        </div>
                        <p className="text-ink">Created: {new Date(p.createdAt).toLocaleDateString()}</p>
                      </div>

                      <div className="space-y-1">
                        <span className="text-ink font-semibold text-xs block">
                          Customer ID
                        </span>
                        <p className="font-semibold text-ink text-sm">{customer.displayId || p.customerId}</p>
                        {p.paidAt && (
                          <p className="text-ink">Settled: {new Date(p.paidAt).toLocaleTimeString()}</p>
                        )}
                      </div>

                      <div className="space-y-1 sm:text-right">
                        <span className="text-ink font-semibold text-xs block">
                          Paid amount
                        </span>
                        <p className="text-2xl font-semibold text-ink">
                          ₹{p.amount}
                        </p>
                        <p className="text-xs text-ink font-medium">Nivaro authorized service</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-hairline text-xs">
                      <span className="text-ink">
                        {p.notes || 'Verified Nivaro Transaction'}
                      </span>
                      <span className="text-status-success-text font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Server-Authorized transaction record</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: INVOICES */}
        {activeTab === 'invoices' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-ink">
                  Invoices &amp; Payment History
                </h2>
                <p className="text-xs text-ink">
                  Verified invoices for completed home services in .
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-lg bg-surface-subtle border border-hairline text-ink text-xs font-semibold">
                  Payment: direct settlement on completion
                </span>
              </div>
            </div>

            {customerInvoices.length === 0 ? (
              <div className="bg-surface-elevated rounded-2xl border-2 border-dashed border-hairline p-10 text-center space-y-4">
                <div className="w-14 h-14 rounded-xl bg-surface-subtle p-2 border border-hairline flex items-center justify-center mx-auto text-ink">
                  <Receipt className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-ink">
                    No billing invoices generated yet
                  </h3>
                  <p className="text-xs text-ink mt-1 max-w-md mx-auto">
                    Invoices and digital receipts will appear here once an assigned electrician or plumber completes your service request and records the final bill.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {customerInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="bg-surface-elevated rounded-2xl border border-hairline shadow-subtle hover:border-brand transition-colors p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-hairline">
                      <div className="flex items-center gap-2.5">
                        <span className="px-3 py-1 rounded-lg bg-surface-subtle border border-hairline text-ink font-semibold text-xs sm:text-sm">
                          {inv.id}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-ink">
                          Ref: {inv.bookingId}
                        </span>
                      </div>

                      {/* Accessible Status Indicator (icon + text + border) */}
                      <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold border ${
                        inv.status === 'Paid'
                          ? 'bg-status-success-soft text-status-success-text border-hairline'
                          : 'bg-status-warning-soft text-status-warning-text border-hairline'
                      }`}>
                        {inv.status === 'Paid' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-status-success-text shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-status-warning-text shrink-0" />
                        )}
                        <span>{inv.status}</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="space-y-1">
                        <span className="text-ink font-semibold text-xs block">
                          Service performed
                        </span>
                        <p className="font-semibold text-ink text-sm">{inv.serviceCategory}</p>
                        <p className="text-ink">{inv.neighborhood}</p>
                      </div>

                      <div className="space-y-1">
                        <span className="text-ink font-semibold text-xs block">
                          Payment mode
                        </span>
                        <div className="flex items-center gap-1.5 font-semibold text-ink">
                          <CreditCard className="w-3.5 h-3.5 text-ink shrink-0" />
                          <span>{inv.paymentMethod}</span>
                        </div>
                        <p className="text-ink">Paid Date: {new Date(inv.paidAt).toLocaleDateString()}</p>
                      </div>

                      <div className="space-y-1 sm:text-right">
                        <span className="text-ink font-semibold text-xs block">
                          Total amount due
                        </span>
                        <p className="text-2xl font-semibold text-ink">
                          ₹{inv.amount}
                        </p>
                        <p className="text-xs text-ink font-medium">Includes inspection &amp; labour</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-hairline text-xs">
                      <span className="text-ink">
                        Customer ID: {customer.displayId || inv.customerId}
                      </span>
                      <span className="text-status-success-text font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Authorized Official Receipt &bull; Nivaro </span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </main>
    </div>
  );
};
