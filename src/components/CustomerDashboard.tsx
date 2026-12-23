import React, { useState, useEffect } from 'react';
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
        'Your password has been updated successfully! You can now sign in with your new credentials.'
      );
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setIsRecoveryMode(false);
        setRecoverySuccess(null);
        setNotification('Password updated successfully. Please sign in with your new credentials.');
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
      <div className="min-h-screen bg-[#F5F5F7] text-[#2E2E2E] flex items-center justify-center p-4 sm:p-6 font-sans">
        <div className="w-full max-w-lg bg-white rounded-2xl border border-[#E0CEAF] shadow-sm p-6 sm:p-10 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-xl bg-[#F5F5F7] p-1.5 border border-[#E0CEAF] shadow-sm flex items-center justify-center mx-auto">
              <KeyRound className="w-8 h-8 text-[#2E2E2E]" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-[#2E2E2E] tracking-tight">Nivaro</h1>
              <h2 className="text-2xl font-semibold text-[#2E2E2E] mt-1">Reset Customer Password</h2>
              <p className="text-xs font-medium text-[#1D1D1F] mt-0.5">
                Set a new secure password for your  customer account.
              </p>
            </div>
          </div>

          {recoveryError && (
            <div role="alert" className="p-3.5 rounded-lg bg-[#FF3B30]/5 border border-[#FF3B30]/20 text-[#FF3B30] text-xs sm:text-sm font-semibold flex items-start gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-[#FF3B30] shrink-0 mt-0.5" />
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
                      className="text-xs font-semibold text-[#2E2E2E] underline hover:text-[#4A342A] cursor-pointer"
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
              <div role="status" className="p-3.5 rounded-lg bg-[#34C759]/5 border border-[#34C759]/20 text-[#34C759] text-xs sm:text-sm font-semibold flex items-start gap-2.5 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-[#34C759] shrink-0 mt-0.5" />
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
                className="w-full py-3 rounded-lg bg-[#2E2E2E] hover:bg-[#4A342A] text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer"
              >
                Sign In to Your Account
              </button>
            </div>
          )}

          {!recoverySuccess && (
            <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#2E2E2E] mb-1">
                  New Password <span className="text-[#FF3B30]">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter at least 6 characters"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E0CEAF] bg-white text-[#2E2E2E] placeholder-[#1D1D1F]/60 focus:outline-none focus:ring-2 focus:ring-[#0071E3] pr-10"
                    disabled={isUpdatingPassword}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#1D1D1F] hover:text-[#2E2E2E]"
                    tabIndex={-1}
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2E2E2E] mb-1">
                  Confirm New Password <span className="text-[#FF3B30]">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E0CEAF] bg-white text-[#2E2E2E] placeholder-[#1D1D1F]/60 focus:outline-none focus:ring-2 focus:ring-[#0071E3] pr-10"
                    disabled={isUpdatingPassword}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#1D1D1F] hover:text-[#2E2E2E]"
                    tabIndex={-1}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="text-[11px] text-[#1D1D1F] space-y-1 pt-1">
                <p>• Password must be at least 6 characters long.</p>
                <p>• Both passwords must match.</p>
              </div>

              <button
                type="submit"
                disabled={isUpdatingPassword || !newPassword || !confirmPassword}
                className="w-full mt-2 py-3 px-4 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-50 text-on-primary font-semibold text-sm shadow-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                {isUpdatingPassword ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Updating Password...</span>
                  </>
                ) : (
                  <span>Reset Password</span>
                )}
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-[#E0CEAF] text-center">
            <button
              type="button"
              onClick={handleNavigateHome}
              className="text-xs text-[#2E2E2E] hover:underline font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Homepage</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // If not logged in, prompt to log in or return home
  if (!customer) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] text-[#2E2E2E] flex flex-col justify-center items-center px-4 py-12 font-sans">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#1D1D1F]/20 shadow-md p-8 text-center space-y-5">
          {/* Nivaro logo on its white backing */}
          <div className="h-14 px-5 py-2.5 rounded-2xl nv-logo-plate shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-center mx-auto w-fit">
            <img
              src="/brand/nivaro-logo-horizontal.png"
              alt="Nivaro"
              className="h-9 w-auto object-contain"
              width={643}
              height={160}
            />
          </div>

          <div>
            <h2 className="text-xl font-semibold text-[#2E2E2E]">
              Customer Account Session
            </h2>
            <p className="text-xs text-[#1D1D1F] font-semibold uppercase tracking-wider mt-1">
              Please sign in to view your bookings
            </p>
          </div>

          <p className="text-xs text-[#1D1D1F] leading-relaxed">
            You are currently signed out. Please return to the homepage and click &quot;Sign In&quot; to view your bookings and report problems.
          </p>

          <button
            type="button"
            onClick={handleNavigateHome}
            className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm shadow-sm transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-white" />
            <span>Return to Homepage</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#2E2E2E] font-sans flex flex-col">
      {/* Top Header Navigation */}
      <header className="sticky top-0 z-40 bg-white/95 border-b border-[#1D1D1F]/15 shadow-[0_2px_10px_rgba(0,0,0,0.03)] backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={handleNavigateHome}
              className="p-2 rounded-lg text-[#2E2E2E] hover:bg-[#F5F5F7] border border-[#1D1D1F]/20 transition-colors cursor-pointer"
              title="Return to homepage"
            >
              <ArrowLeft className="w-5 h-5 text-[#2E2E2E]" />
            </button>

            <div className="flex items-center gap-3">
              {/* Nivaro logo on its white backing */}
              <div className="h-10 px-2 sm:px-3.5 py-1.5 rounded-xl nv-logo-plate flex items-center justify-center shadow-[0_2px_10px_rgba(0,0,0,0.03)] shrink-0">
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
                <h1 className="text-base sm:text-lg font-semibold text-[#2E2E2E] leading-tight">
                  My Account Dashboard
                </h1>
                <p className="text-[11px] font-semibold text-[#1D1D1F] uppercase tracking-wider">
                   Ward Services &bull; Nivaro
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden md:flex flex-col text-right">
              <span className="text-xs font-semibold text-[#2E2E2E]">
                {customer.fullName}
              </span>
              <span className="text-[11px] font-medium text-[#1D1D1F]">
                +91 {customer.phoneNumber}
              </span>
            </div>

            <button
              type="button"
              onClick={handleBookService}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary font-semibold text-xs shadow-sm transition-colors cursor-pointer"
            >
              <CalendarCheck className="w-4 h-4 text-white" />
              <span>Book New Service</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1D1D1F]/20 hover:bg-[#FF3B30]/5 text-[#FF3B30] font-semibold text-xs transition-colors cursor-pointer"
              title="Log Out of Customer Account"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>

        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
        
        {/* Notification Toast */}
        {notification && (
          <div role="status" className="p-3.5 rounded-lg bg-[#34C759]/5 border border-[#34C759]/20 text-[#34C759] text-xs sm:text-sm font-semibold flex items-center gap-2.5 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-[#34C759] shrink-0" />
            <span>{notification}</span>
          </div>
        )}

        {/* Profile Card & Tab Switcher */}
        <div className="bg-white rounded-2xl border border-[#1D1D1F]/20 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xl font-semibold text-[#2E2E2E]">
                Hello, {customer.fullName}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#F5F5F7] text-[#2E2E2E] text-[10px] font-semibold uppercase border border-[#1D1D1F]/20">
                {customer.displayId || customer.id}
              </span>
            </div>
            <p className="text-xs text-[#1D1D1F]">
              Registered Phone: <strong className="text-[#2E2E2E]">+91 {customer.phoneNumber}</strong>
              {customer.email && <> &bull; Email: <strong className="text-[#2E2E2E]">{customer.email}</strong></>}
            </p>
          </div>

          <div className="flex flex-wrap rounded-xl bg-[#F5F5F7] p-1 border border-[#1D1D1F]/15 w-full md:w-auto gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('bookings')}
              className={`flex-1 md:flex-initial px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'bookings'
                  ? 'bg-[#1D1D1F] text-white shadow-[0_2px_10px_rgba(0,0,0,0.03)]'
                  : 'text-[#1D1D1F] hover:text-[#2E2E2E]'
              }`}
            >
              My Bookings ({customerBookings.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className={`flex-1 md:flex-initial px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'payments'
                  ? 'bg-[#1D1D1F] text-white shadow-[0_2px_10px_rgba(0,0,0,0.03)]'
                  : 'text-[#1D1D1F] hover:text-[#2E2E2E]'
              }`}
            >
              Payment History ({customerPayments.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('invoices')}
              className={`flex-1 md:flex-initial px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'invoices'
                  ? 'bg-[#1D1D1F] text-white shadow-[0_2px_10px_rgba(0,0,0,0.03)]'
                  : 'text-[#1D1D1F] hover:text-[#2E2E2E]'
              }`}
            >
              Invoices ({customerInvoices.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('support')}
              className={`flex-1 md:flex-initial px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'support'
                  ? 'bg-[#1D1D1F] text-white shadow-[0_2px_10px_rgba(0,0,0,0.03)]'
                  : 'text-[#1D1D1F] hover:text-[#2E2E2E]'
              }`}
            >
              Report a Problem ({customerTickets.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`flex-1 md:flex-initial px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-[#1D1D1F] text-white shadow-[0_2px_10px_rgba(0,0,0,0.03)]'
                  : 'text-[#1D1D1F] hover:text-[#2E2E2E]'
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
              <h2 className="text-lg font-semibold text-[#2E2E2E] tracking-tight">
                Active &amp; Past Service Bookings
              </h2>
              <button
                type="button"
                onClick={handleBookService}
                className="text-xs font-semibold text-[#0071E3] hover:text-[#0077ED] hover:underline cursor-pointer"
              >
                + Book another service
              </button>
            </div>

            {customerBookings.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#1D1D1F]/20 p-10 text-center space-y-4 shadow-sm">
                <div className="w-14 h-14 rounded-xl bg-[#F5F5F7] p-2 border border-[#1D1D1F]/20 flex items-center justify-center mx-auto text-[#0071E3]">
                  <CalendarCheck className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#2E2E2E]">
                    No bookings yet
                  </h3>
                  <p className="text-xs text-[#1D1D1F] mt-1 max-w-md mx-auto leading-relaxed">
                    Your service bookings will appear here once you book a service.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleBookService}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm shadow-sm transition-colors cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4 text-white" />
                  <span>Book a Service</span>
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
                      className="bg-white rounded-2xl border border-[#1D1D1F]/20 shadow-sm hover:border-[#0071E3] transition-all p-5 sm:p-6 space-y-4"
                    >
                      {/* Top Bar: Ref ID, Category & Live Status */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[#1D1D1F]/15">
                        <div className="flex items-center gap-2.5">
                          <span className="px-3 py-1 rounded-lg bg-[#F5F5F7] border border-[#1D1D1F]/15 text-[#2E2E2E] font-semibold text-xs sm:text-sm">
                            {b.id}
                          </span>
                          <span className="text-xs sm:text-sm font-semibold text-[#2E2E2E]">
                            {b.serviceCategory}
                          </span>
                        </div>

                        {/* Accessible Status Badge (icon + text + border) */}
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider border ${
                            b.status === 'Completed'
                              ? 'bg-[#34C759]/10 text-[#34C759] border-[#34C759]/30'
                              : b.status === 'In Progress' || b.status === 'Accepted'
                              ? 'bg-brand/10 text-brand border-brand/30'
                              : b.status === 'Assigned'
                              ? 'bg-[#1D1D1F]/10 text-[#2E2E2E] border-[#1D1D1F]/30'
                              : b.status === 'Cancelled'
                              ? 'bg-[#FF3B30]/5 text-[#FF3B30] border-[#FF3B30]/30'
                              : 'bg-[#F5F5F7] text-[#1D1D1F] border-[#1D1D1F]/20'
                          }`}>
                            {b.status === 'Completed' && <CheckCircle2 className="w-3.5 h-3.5 text-[#34C759] shrink-0" />}
                            {(b.status === 'In Progress' || b.status === 'Accepted') && <Clock className="w-3.5 h-3.5 text-[#0071E3] shrink-0" />}
                            {b.status === 'Assigned' && <Calendar className="w-3.5 h-3.5 text-[#2E2E2E] shrink-0" />}
                            {b.status === 'Cancelled' && <XCircle className="w-3.5 h-3.5 text-[#FF3B30] shrink-0" />}
                            {b.status === 'New' && <AlertCircle className="w-3.5 h-3.5 text-[#1D1D1F] shrink-0" />}
                            <span>{b.status}</span>
                          </span>
                        </div>
                      </div>

                      {/* Booking Details Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="space-y-1">
                          <span className="text-[#1D1D1F] font-semibold uppercase tracking-wider text-[10px] block">
                            Locality &amp; Address
                          </span>
                          <div className="flex items-center gap-1.5 font-semibold text-[#2E2E2E]">
                            <MapPin className="w-3.5 h-3.5 text-[#2E2E2E] shrink-0" />
                            <span>{b.neighborhood}, </span>
                          </div>
                          <p className="text-[#1D1D1F] truncate">{b.address}</p>
                        </div>

                        <div className="space-y-1">
                          <span className="text-[#1D1D1F] font-semibold uppercase tracking-wider text-[10px] block">
                            Scheduled Date &amp; Time
                          </span>
                          <div className="flex items-center gap-1.5 font-semibold text-[#2E2E2E]">
                            <Calendar className="w-3.5 h-3.5 text-[#2E2E2E] shrink-0" />
                            <span>{b.preferredDate}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[#1D1D1F]">
                            <Clock className="w-3.5 h-3.5 text-[#2E2E2E] shrink-0" />
                            <span>{b.timeSlot}</span>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="text-[#1D1D1F] font-semibold uppercase tracking-wider text-[10px] block">
                            Issue Description
                          </span>
                          <p className="text-[#2E2E2E] font-medium line-clamp-2">
                            {b.description || 'No specific description provided.'}
                          </p>
                        </div>
                      </div>

                      {/* Assigned Technician Banner (If Assigned) */}
                      {resolvedTechName && (
                        <div className="p-3.5 rounded-xl bg-[#F5F5F7] border border-[#0071E3]/50 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-[#F5F5F7] border border-[#E0CEAF] flex items-center justify-center text-[#2E2E2E] font-semibold shrink-0">
                              <Wrench className="w-4 h-4 text-[#2E2E2E]" />
                            </div>
                            <div>
                              <p className="font-semibold text-[#2E2E2E] text-sm">
                                Assigned Technician: {resolvedTechName}
                              </p>
                              {resolvedTechPhone && (
                                <p className="text-[#1D1D1F] font-medium">
                                  Direct Contact: +91 {resolvedTechPhone}
                                </p>
                              )}
                            </div>
                          </div>

                          {resolvedTechPhone && (
                            <a
                              href={`tel:+91${resolvedTechPhone}`}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary hover:bg-primary-hover text-on-primary font-semibold text-xs shadow-sm transition-colors"
                            >
                              <Phone className="w-3.5 h-3.5 text-[#2E2E2E]" />
                              <span>Call Technician</span>
                            </a>
                          )}
                        </div>
                      )}

                      {/* Interactive Star Rating Widget (For Completed Jobs) */}
                      {isCompleted && (
                        <div className="p-4 rounded-xl bg-[#F5F5F7] border border-[#E0CEAF] space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold uppercase tracking-wider text-[#2E2E2E]">
                              Rate Technician Service
                            </span>
                            <span className="text-xs font-semibold text-[#2E2E2E]">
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
                                  className="p-1 cursor-pointer transition-transform hover:scale-125 focus:outline-none"
                                  aria-label={`Rate ${star} star`}
                                >
                                  <Star 
                                    className={`w-6 h-6 ${
                                      star <= activeStars 
                                        ? 'text-[#7A6500] fill-[#7A6500]' 
                                        : 'text-[#D2D2D7]'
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
                                className="flex-1 px-3 py-1.5 rounded-lg border border-[#E0CEAF] text-xs bg-white text-[#2E2E2E] focus:outline-none focus:border-[#0071E3]"
                              />
                              <button
                                type="button"
                                onClick={() => handleRateJob(b.id, b.serviceRating || 5)}
                                className="px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hover font-semibold text-xs text-on-primary transition-colors cursor-pointer"
                              >
                                Save Review
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Footer Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E0CEAF] text-xs">
                        <span className="text-[#1D1D1F]">
                          Created: {new Date(b.createdAt).toLocaleDateString()}
                          {b.finalBillAmount ? ` • Final Bill: ₹${b.finalBillAmount}` : ''}
                        </span>

                        <div className="flex items-center gap-3">
                          {(b.status === 'New' || b.status === 'Contacted') && (
                            <button
                              type="button"
                              onClick={() => handleCancelBooking(b.id)}
                              disabled={cancellingBookingId === b.id}
                              className="inline-flex items-center gap-1 text-[#FF3B30] hover:text-[#FF3B30] hover:underline font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5 text-[#FF3B30]" />
                              <span>{cancellingBookingId === b.id ? 'Cancelling...' : 'Cancel Request'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenReportForBooking(b.id)}
                            className="inline-flex items-center gap-1.5 text-[#2E2E2E] hover:underline font-semibold transition-colors cursor-pointer"
                          >
                            <ShieldAlert className="w-3.5 h-3.5 text-[#2E2E2E]" />
                            <span>Report an Issue</span>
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
            <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E0CEAF] p-6 shadow-sm space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#F5F5F7] p-1.5 border border-[#0071E3]/40 flex items-center justify-center text-[#2E2E2E]">
                    <ShieldAlert className="w-4 h-4 text-[#2E2E2E]" />
                  </div>
                  <h2 className="text-base font-semibold text-[#2E2E2E]">
                    Submit Support Ticket
                  </h2>
                </div>
                <p className="text-xs text-[#1D1D1F]">
                  Report any service quality, billing, or technician issues directly to  operations.
                </p>
              </div>

              {ticketError && (
                <div role="alert" className="p-3 rounded-lg bg-[#FF3B30]/5 border border-[#FF3B30]/20 text-[#FF3B30] text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#FF3B30] shrink-0" />
                  <span>{ticketError}</span>
                </div>
              )}

              <form onSubmit={handleSubmitTicket} className="space-y-3.5" noValidate>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#2E2E2E] mb-1">
                    Related Booking Reference *
                  </label>
                  {customerBookings.length > 0 ? (
                    <select
                      value={ticketBookingId}
                      onChange={(e) => setTicketBookingId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E0CEAF] text-xs sm:text-sm font-semibold text-[#2E2E2E] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#0071E3]"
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
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E0CEAF] text-xs sm:text-sm font-semibold text-[#2E2E2E] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#0071E3]"
                      required
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#2E2E2E] mb-1">
                    Issue Category *
                  </label>
                  <select
                    value={ticketIssueType}
                    onChange={(e) => setTicketIssueType(e.target.value as SupportTicketIssueType)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E0CEAF] text-xs sm:text-sm font-semibold text-[#2E2E2E] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#0071E3]"
                  >
                    <option value="Work Quality">Work Quality / Repair Defect</option>
                    <option value="Delayed Arrival">Delayed Arrival / No Show</option>
                    <option value="Billing Dispute">Billing Dispute / Overcharging</option>
                    <option value="Technician Behavior">Technician Behavior</option>
                    <option value="Incomplete Work">Incomplete Work</option>
                    <option value="Other">Other Inquiry / Assistance</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#2E2E2E] mb-1">
                    Problem Details *
                  </label>
                  <textarea
                    rows={4}
                    value={ticketDescription}
                    onChange={(e) => setTicketDescription(e.target.value)}
                    placeholder="Please explain what went wrong and how we can resolve it for you..."
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E0CEAF] text-xs sm:text-sm font-medium text-[#2E2E2E] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#0071E3]"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingTicket}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm shadow-sm transition-colors cursor-pointer min-h-[44px]"
                >
                  <Send className="w-4 h-4 text-white" />
                  <span>{isSubmittingTicket ? 'Submitting...' : 'Submit Support Ticket'}</span>
                </button>
              </form>

              <div className="p-3 rounded-lg bg-[#F5F5F7] border border-[#E0CEAF] text-[11px] text-[#2E2E2E] space-y-1">
                <p className="font-semibold">Need Immediate Help?</p>
                <p className="text-[#1D1D1F]">
                  Email Nivaro Support directly at{' '}
                  <a href="mailto:contact@nivaro.in" className="font-semibold underline text-[#2E2E2E]">
                    contact@nivaro.in
                  </a>.
                </p>
              </div>
            </div>

            {/* Tickets List Column */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#2E2E2E]">
                  My Support Tickets &amp; Resolutions ({customerTickets.length})
                </h3>
              </div>

              {ticketLoadError && (
                <div role="alert" className="p-3 rounded-lg bg-[#FF3B30]/5 border border-[#FF3B30]/20 text-[#FF3B30] text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#FF3B30] shrink-0" />
                  <span>{ticketLoadError}</span>
                </div>
              )}

              {isLoadingTickets && (
                <div className="bg-white rounded-2xl border border-[#E0CEAF] p-2">
                  <PageSkeleton variant="table" />
                </div>
              )}

              {!isLoadingTickets && !ticketLoadError && customerTickets.length === 0 && (
                <div className="bg-white rounded-2xl border-2 border-dashed border-[#E0CEAF] p-8 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-[#34C759] mx-auto" />
                  <h4 className="text-sm font-semibold text-[#2E2E2E]">
                    No active support tickets
                  </h4>
                  <p className="text-xs text-[#1D1D1F] max-w-sm mx-auto">
                    Any reported problems or complaints regarding your bookings will appear here with live admin resolution updates.
                  </p>
                </div>
              )}

              {!isLoadingTickets && customerTickets.length > 0 && (
                <div className="space-y-3">
                  {customerTickets.map((t) => (
                    <div 
                      key={t.id}
                      className="bg-white rounded-2xl border border-[#E0CEAF] p-5 space-y-3 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-lg bg-[#F5F5F7] border border-[#E0CEAF] text-[#2E2E2E] text-xs font-semibold">
                            {t.id}
                          </span>
                          <span className="text-xs font-semibold text-[#2E2E2E]">
                            Ref: {t.bookingId}
                          </span>
                        </div>

                        {/* Accessible Status Indicator (icon + text + border) */}
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase border ${
                          t.status === 'Resolved'
                            ? 'bg-[#34C759]/5 text-[#34C759] border-[#34C759]/30'
                            : t.status === 'In Review'
                            ? 'bg-[#7A6500]/5 text-[#7A6500] border-[#7A6500]/30'
                            : 'bg-[#FF3B30]/5 text-[#FF3B30] border-[#FF3B30]/30'
                        }`}>
                          {t.status === 'Resolved' && <CheckCircle2 className="w-3 h-3 text-[#34C759] shrink-0" />}
                          {t.status === 'In Review' && <Clock className="w-3 h-3 text-[#7A6500] shrink-0" />}
                          {t.status !== 'Resolved' && t.status !== 'In Review' && <AlertCircle className="w-3 h-3 text-[#FF3B30] shrink-0" />}
                          <span>{t.status}</span>
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#1D1D1F] block">
                          Category: {t.issueType}
                        </span>
                        <p className="text-xs text-[#2E2E2E] font-medium mt-0.5 leading-relaxed">
                          {t.description}
                        </p>
                      </div>

                      {t.resolutionNote && (
                        <div className="p-3 rounded-lg bg-[#34C759]/5 border border-[#34C759]/20 text-xs">
                          <span className="font-semibold text-[#34C759] block mb-0.5">
                            Admin Resolution:
                          </span>
                          <p className="text-[#34C759]">
                            {t.resolutionNote}
                          </p>
                        </div>
                      )}

                      <div className="pt-2 border-t border-[#E0CEAF] flex items-center justify-between text-[11px] text-[#1D1D1F]">
                        <span className="flex items-center gap-1">
                          <Clock3 className="w-3.5 h-3.5 text-[#2E2E2E]" />
                          <span>Reported: {new Date(t.createdAt).toLocaleDateString()}</span>
                        </span>
                        <span className="flex items-center gap-1 font-semibold text-[#2E2E2E]">
                          <HelpCircle className="w-3.5 h-3.5 text-[#2E2E2E]" />
                          <span>Visible to  Dispatch Admin</span>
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
              <h2 className="text-lg font-semibold text-[#2E2E2E] tracking-tight">
                Settings
              </h2>
            </div>

            {/* Appearance */}
            <div className="bg-[#1D1D1F] rounded-[24px] border border-[#1D1D1F]/15 shadow-[0_2px_10px_rgba(0,0,0,0.03)] overflow-hidden">
              <div className="p-5 border-b border-[#1D1D1F]/10">
                <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#2E2E2E]">
                  Appearance
                </h3>
                <p className="text-xs text-[#1D1D1F]/60 mt-0.5">
                  Choose your app theme preference.
                </p>
              </div>
              <div className="p-5 space-y-4">
                <div className="inline-flex items-center gap-1 rounded-xl border border-[#1D1D1F]/15 bg-[#F5F5F7]">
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
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                          active
                            ? 'bg-[#1D1D1F] text-white shadow-sm'
                            : 'text-[#1D1D1F]/50 hover:text-[#2E2E2E] hover:bg-[#F5F5F7]/50'
                        }`}
                      >
                        {option.icon}
                        <span>{option.label}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#1D1D1F]/50">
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
                <h2 className="text-lg font-semibold text-[#2E2E2E] tracking-tight">
                  Customer Payment History
                </h2>
                <p className="text-xs text-[#1D1D1F]">
                  Official receipts and authenticated transaction records for services completed in .
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[#F5F5F7] border border-[#0071E3] text-[#2E2E2E] text-xs font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#34C759]" />
                  <span>Verified Identity: {customer.displayId || customer.id}</span>
                </span>
              </div>
            </div>

            {/* Loading State */}
            {isLoadingPayments && (
              <div className="bg-white rounded-2xl border border-[#E0CEAF] p-2">
                <PageSkeleton variant="table" />
              </div>
            )}

            {/* Error State */}
            {paymentError && (
              <div role="alert" className="p-4 rounded-xl bg-[#FF3B30]/5 border border-[#FF3B30]/30 text-[#FF3B30] text-xs sm:text-sm font-semibold flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <AlertCircle className="w-5 h-5 text-[#FF3B30] shrink-0" />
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
                  className="px-3 py-1.5 rounded-lg bg-[#FF3B30] text-white text-xs font-semibold hover:bg-[#D63027] cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Empty State */}
            {!isLoadingPayments && !paymentError && customerPayments.length === 0 && (
              <div className="bg-white rounded-2xl border-2 border-dashed border-[#E0CEAF] p-10 text-center space-y-4">
                <div className="w-14 h-14 rounded-xl bg-[#F5F5F7] p-2 border border-[#0071E3]/40 flex items-center justify-center mx-auto text-[#2E2E2E]">
                  <CreditCard className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#2E2E2E]">
                    No payment records found
                  </h3>
                  <p className="text-xs text-[#1D1D1F] mt-1 max-w-md mx-auto">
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
                    className="bg-white rounded-2xl border border-[#E0CEAF] shadow-sm hover:border-[#0071E3] transition-all p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[#E0CEAF]">
                      <div className="flex items-center gap-2.5">
                        <span className="px-3 py-1 rounded-lg bg-[#F5F5F7] border border-[#E0CEAF] text-[#2E2E2E] font-semibold text-xs sm:text-sm">
                          {p.id}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-[#2E2E2E]">
                          Ref: {p.bookingId}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {/* Accessible Status Indicator (icon + text + border) */}
                        <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider border ${
                          p.status === 'Paid'
                            ? 'bg-[#34C759]/5 text-[#34C759] border-[#34C759]/30'
                            : p.status === 'Refunded'
                            ? 'bg-[#FF3B30]/5 text-[#FF3B30] border-[#FF3B30]/30'
                            : 'bg-[#7A6500]/5 text-[#7A6500] border-[#7A6500]/30'
                        }`}>
                          {p.status === 'Paid' && <CheckCircle2 className="w-3.5 h-3.5 text-[#34C759] shrink-0" />}
                          {p.status === 'Refunded' && <AlertCircle className="w-3.5 h-3.5 text-[#FF3B30] shrink-0" />}
                          {p.status !== 'Paid' && p.status !== 'Refunded' && <Clock className="w-3.5 h-3.5 text-[#7A6500] shrink-0" />}
                          <span>{p.status}</span>
                        </span>

                        {p.refundStatus && p.refundStatus !== 'None' && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border bg-brand/10 text-brand border-brand/25">
                            Refund: {p.refundStatus} {p.refundAmount ? `(₹${p.refundAmount})` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="space-y-1">
                        <span className="text-[#1D1D1F] font-semibold uppercase tracking-wider text-[10px] block">
                          Payment Method
                        </span>
                        <div className="flex items-center gap-1.5 font-semibold text-[#2E2E2E]">
                          <CreditCard className="w-3.5 h-3.5 text-[#2E2E2E] shrink-0" />
                          <span>{p.paymentMethod}</span>
                        </div>
                        <p className="text-[#1D1D1F]">Created: {new Date(p.createdAt).toLocaleDateString()}</p>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[#1D1D1F] font-semibold uppercase tracking-wider text-[10px] block">
                          Customer ID
                        </span>
                        <p className="font-semibold text-[#2E2E2E] text-sm">{customer.displayId || p.customerId}</p>
                        {p.paidAt && (
                          <p className="text-[#1D1D1F]">Settled: {new Date(p.paidAt).toLocaleTimeString()}</p>
                        )}
                      </div>

                      <div className="space-y-1 sm:text-right">
                        <span className="text-[#1D1D1F] font-semibold uppercase tracking-wider text-[10px] block">
                          Paid Amount
                        </span>
                        <p className="text-2xl font-semibold text-[#2E2E2E]">
                          ₹{p.amount}
                        </p>
                        <p className="text-[11px] text-[#1D1D1F] font-medium">Nivaro Authorized Service</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#E0CEAF] text-xs">
                      <span className="text-[#1D1D1F]">
                        {p.notes || 'Verified Nivaro  Transaction'}
                      </span>
                      <span className="text-[#34C759] font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Server-Authorized Transaction Record</span>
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
                <h2 className="text-lg font-semibold text-[#2E2E2E] tracking-tight">
                  Invoices &amp; Payment History
                </h2>
                <p className="text-xs text-[#1D1D1F]">
                  Verified invoices for completed home services in .
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[#F5F5F7] border border-[#E0CEAF] text-[#2E2E2E] text-xs font-semibold">
                  Payment: Direct Settlement on Completion
                </span>
              </div>
            </div>

            {customerInvoices.length === 0 ? (
              <div className="bg-white rounded-2xl border-2 border-dashed border-[#E0CEAF] p-10 text-center space-y-4">
                <div className="w-14 h-14 rounded-xl bg-[#F5F5F7] p-2 border border-[#0071E3]/40 flex items-center justify-center mx-auto text-[#2E2E2E]">
                  <Receipt className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#2E2E2E]">
                    No billing invoices generated yet
                  </h3>
                  <p className="text-xs text-[#1D1D1F] mt-1 max-w-md mx-auto">
                    Invoices and digital receipts will appear here once an assigned electrician or plumber completes your service request and records the final bill.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {customerInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="bg-white rounded-2xl border border-[#E0CEAF] shadow-sm hover:border-[#0071E3] transition-all p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[#E0CEAF]">
                      <div className="flex items-center gap-2.5">
                        <span className="px-3 py-1 rounded-lg bg-[#F5F5F7] border border-[#E0CEAF] text-[#2E2E2E] font-semibold text-xs sm:text-sm">
                          {inv.id}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-[#2E2E2E]">
                          Ref: {inv.bookingId}
                        </span>
                      </div>

                      {/* Accessible Status Indicator (icon + text + border) */}
                      <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider border ${
                        inv.status === 'Paid'
                          ? 'bg-[#34C759]/5 text-[#34C759] border-[#34C759]/30'
                          : 'bg-[#7A6500]/5 text-[#7A6500] border-[#7A6500]/30'
                      }`}>
                        {inv.status === 'Paid' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#34C759] shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-[#7A6500] shrink-0" />
                        )}
                        <span>{inv.status}</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="space-y-1">
                        <span className="text-[#1D1D1F] font-semibold uppercase tracking-wider text-[10px] block">
                          Service Performed
                        </span>
                        <p className="font-semibold text-[#2E2E2E] text-sm">{inv.serviceCategory}</p>
                        <p className="text-[#1D1D1F]">{inv.neighborhood}, </p>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[#1D1D1F] font-semibold uppercase tracking-wider text-[10px] block">
                          Payment Mode
                        </span>
                        <div className="flex items-center gap-1.5 font-semibold text-[#2E2E2E]">
                          <CreditCard className="w-3.5 h-3.5 text-[#2E2E2E] shrink-0" />
                          <span>{inv.paymentMethod}</span>
                        </div>
                        <p className="text-[#1D1D1F]">Paid Date: {new Date(inv.paidAt).toLocaleDateString()}</p>
                      </div>

                      <div className="space-y-1 sm:text-right">
                        <span className="text-[#1D1D1F] font-semibold uppercase tracking-wider text-[10px] block">
                          Total Amount Due
                        </span>
                        <p className="text-2xl font-semibold text-[#2E2E2E]">
                          ₹{inv.amount}
                        </p>
                        <p className="text-[11px] text-[#1D1D1F] font-medium">Includes inspection &amp; labour</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#E0CEAF] text-xs">
                      <span className="text-[#1D1D1F]">
                        Customer ID: {customer.displayId || inv.customerId}
                      </span>
                      <span className="text-[#34C759] font-semibold flex items-center gap-1">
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







