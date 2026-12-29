import React, { useState, useEffect } from 'react';
import { AddressText } from './ui/AddressText';
import { BookingProgress } from './BookingProgress';
import { PriceAnswer } from './PriceAnswer';
import { travelText } from '../lib/visitTime';
import { useTheme } from '../context/ThemeContext';
import { PageSkeleton } from './ui/Skeleton';
import { 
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
  ChevronRight,
  Settings,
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
import { ContactLink } from './ContactLink';
import { ConsentCheck, PolicyLink } from './ConsentCheck';
import { accountService } from '../services/accountService';
import { Avatar } from './ui/Avatar';
import { clearCachedCustomerData } from '../services/clearCachedData';
import { paymentService } from '../services/paymentService';
import { authService } from '../services/authService';
import { newPasswordProblem } from '../lib/newPassword';
import { AuthShell } from './auth/AuthShell';
import { AuthNote, SecretField } from './auth/AuthFields';
import { HomeLogo } from './ui/HomeLogo';
import { AccountSettings } from './account/AccountSettings';
import { LogoutDialog } from './account/LogoutDialog';
import { HelpAnswers } from './TrustSupport';

const TRADE: Record<string, string> = { 'Electrical Repairs': 'Electrician', 'Plumbing Repairs': 'Plumber' };
/** A technician has the job and it is not over. The server uses the same list for photos. */
const OPEN_JOB = ['Assigned', 'Accepted', 'In Progress'];

type AccountSection = 'bookings' | 'payments' | 'invoices' | 'support' | 'help' | 'settings';

const LATEST_STATUS: Partial<Record<BookingRecord['status'], string>> = {
  New: 'Request received',
  Contacted: 'We have contacted you',
  Assigned: 'Technician assigned',
  Accepted: 'Technician assigned',
  'In Progress': 'Work in progress',
  Completed: 'Last job completed',
  Cancelled: 'Last booking cancelled',
};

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

  const [activeTab, setActiveTab] = useState<AccountSection>('bookings');
  // Phones show the account list first, then one section at a time. Laptops show both side by side.
  const [sectionOpen, setSectionOpen] = useState(false);

  const openSection = (section: AccountSection) => {
    setActiveTab(section);
    setSectionOpen(true);
    // The phone's own back button should return to the list, not leave the account.
    if (!sectionOpen) window.history.pushState({ accountSection: section }, '');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  useEffect(() => {
    const onPop = (e: PopStateEvent) => setSectionOpen(!!e.state?.accountSection);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const [customerBookings, setCustomerBookings] = useState<BookingRecord[]>([]);
  const [customerTickets, setCustomerTickets] = useState<SupportTicket[]>([]);
  const [isLoadingTickets, setIsLoadingTickets] = useState<boolean>(false);
  const [ticketLoadError, setTicketLoadError] = useState<string | null>(null);
  const [customerInvoices, setCustomerInvoices] = useState<CustomerInvoice[]>([]);
  const [customerPayments, setCustomerPayments] = useState<PaymentRecord[]>([]);
  const [isLoadingPayments, setIsLoadingPayments] = useState<boolean>(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);
  const [askingLogout, setAskingLogout] = useState(false);

  // Rating modal/inline state per booking: bookingId -> { rating, note }
  const [hoverRating, setHoverRating] = useState<Record<string, number>>({});
  const [ratingNotes, setRatingNotes] = useState<Record<string, string>>({});
  const [submittingRatingId, setSubmittingRatingId] = useState<string | null>(null);
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(null);

  // Problem reporting form state
  const [ticketBookingId, setTicketBookingId] = useState<string>('');
  const [ticketIssueType, setTicketIssueType] = useState<SupportTicketIssueType>('Other');
  const [ticketDescription, setTicketDescription] = useState<string>('');
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [isSubmittingTicket, setIsSubmittingTicket] = useState<boolean>(false);
  const [ticketConsent, setTicketConsent] = useState(false);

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
  const [showNewPassword, setShowNewPassword] = useState(false);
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
        setPaymentError(err.message || 'We could not load your payments. Try again.');
        setCustomerPayments([]);
      } finally {
        setIsLoadingPayments(false);
      }
    };

    loadData();

    const unsubBookings = bookingService.subscribe(() => loadData());
    const unsubSupport = supportService.subscribe(() => loadData());
    const unsubPayments = paymentService.subscribe(() => loadData());

    // Fetch once per sign-in. These calls notify the subscribers above, so fetching
    // from inside loadData would request the database again in an endless loop.
    bookingService.fetchBookingsForCustomer(customer.id, customer.id).catch((err) => {
      console.warn('Customer bookings remote sync note:', err);
    });
    paymentService.fetchPaymentsForCustomer(customer.id).catch((err) => setPaymentError(err.message));

    return () => {
      unsubBookings();
      unsubSupport();
      unsubPayments();
    };
  }, [customer?.id]);

  // The technician sends the price while the customer has this page open, so look for it while a job is open.
  const customerId = customer?.id;
  const jobOpen = customerBookings.some((b) => !['Completed', 'Cancelled'].includes(b.status));
  const [jobPhotos, setJobPhotos] = useState<Record<string, string>>({});
  const jobsWithTechnician = customerBookings
    .filter((b) => b.assignedTechnicianId && OPEN_JOB.includes(b.status)).map((b) => `${b.id} ${b.assignedTechnicianId}`).sort().join();
  useEffect(() => {
    setJobPhotos({});
    if (!customerId || !jobsWithTechnician) return;
    let left = false;
    const load = () => {
      if (document.hidden) return;
      accountService.loadJobPhotos()
        .then((photos) => { if (!left) setJobPhotos(photos); })
        .catch((err) => console.warn('Technician photo was not loaded:', err));
    };
    load();
    // A photo can be approved, changed or removed while the customer waits with this page open.
    const timer = setInterval(load, 60_000);
    document.addEventListener('visibilitychange', load);
    return () => {
      left = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [customerId, jobsWithTechnician]);
  useEffect(() => {
    if (!customerId || !jobOpen) return;
    const check = () => !document.hidden && void bookingService.fetchBookingsForCustomer(customerId, customerId).catch(() => {});
    const timer = setInterval(check, 10_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [customerId, jobOpen]);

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

    if (!ticketBookingId && ticketIssueType !== 'Other') {
      setTicketError('Choose the booking, or choose Other inquiry if it is not about one.');
      return;
    }

    if (!ticketDescription.trim() || ticketDescription.trim().length < 10) {
      setTicketError('Please provide a description of the issue (at least 10 characters).');
      return;
    }

    if (!ticketConsent) {
      setTicketError('Tick the box to let us use these details.');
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
    setTicketIssueType('Work Quality');
    setTicketBookingId(bookingId);
    openSection('support');
  };

  /**
   * Secure Customer Password Update via Supabase Auth updateUser
   */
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
      await authService.updateCustomerPassword(cleanNew);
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
      const msg = err instanceof Error ? err.message : 'Failed to update customer password.';
      setRecoveryError(msg);
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // =========================================================================
  // VIEW: RECOVERY SCREEN (When Customer opens email reset link)
  // =========================================================================
  const submitClass =
    'nv-push w-full h-[54px] px-6 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-lg font-semibold cursor-pointer flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed';
  const linkClass =
    'py-2 text-base font-medium text-ink underline underline-offset-4 decoration-hairline hover:decoration-ink cursor-pointer';
  const goToLogin = () => {
    setIsRecoveryMode(false);
    setRecoveryError(null);
    setRecoverySuccess(null);
    window.history.pushState({}, '', '/login');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  if (isRecoveryMode) {
    return (
      <AuthShell scene="customer" reloadHome>
        <h1 className="text-[40px] sm:text-5xl font-semibold leading-[1.05]">Set a new password</h1>
        <p className="mt-3 text-lg text-ink-secondary leading-snug">For your Nivaro customer account.</p>
        {recoverySuccess ? (
          <div className="mt-8 space-y-6">
            <AuthNote tone="ok">{recoverySuccess}</AuthNote>
            <button type="button" onClick={goToLogin} className={submitClass}>
              Log in to your account
            </button>
          </div>
        ) : (
          <form onSubmit={handleResetPasswordSubmit} className="mt-8 space-y-5" noValidate>
            <SecretField
              id="customer-new-password"
              label="New password"
              value={newPassword}
              onChange={(v) => {
                setNewPassword(v);
                if (recoveryError) setRecoveryError(null);
              }}
              shown={showNewPassword}
              onShownChange={setShowNewPassword}
              autoComplete="new-password"
              disabled={isUpdatingPassword}
              invalid={!!recoveryError}
              describedBy={recoveryError ? 'customer-recovery-error' : undefined}
              autoFocus
            />
            {recoveryError && <AuthNote tone="error" id="customer-recovery-error">{recoveryError}</AuthNote>}
            {recoveryError?.toLowerCase().includes('expired') && (
              <button type="button" onClick={goToLogin} className={linkClass}>
                Request a new password reset email
              </button>
            )}
            <button type="submit" disabled={isUpdatingPassword || !newPassword} className={submitClass}>
              {isUpdatingPassword && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
              <span>{isUpdatingPassword ? 'Saving password' : 'Save password'}</span>
            </button>
          </form>
        )}
      </AuthShell>
    );
  }

  // If not logged in, prompt to log in
  if (!customer) {
    return (
      <AuthShell scene="customer" photoOnPhone>
        <h1 className="text-[40px] sm:text-5xl font-semibold leading-[1.05]">You're signed out</h1>
        <p className="mt-3 text-lg text-ink-secondary leading-snug">
          Log in with your mobile number to see your bookings.
        </p>
        <button type="button" onClick={goToLogin} className={`${submitClass} mt-8`}>
          Log in
        </button>
        <button type="button" onClick={handleNavigateHome} className={`${linkClass} mt-5`}>
          Go to home page
        </button>
      </AuthShell>
    );
  }

  const count = (n: number, one: string, many: string) => (n === 0 ? `No ${many} yet` : `${n} ${n === 1 ? one : many}`);
  const latest = customerBookings[0];
  const sections: { id: AccountSection; label: string; detail: string; icon: React.ReactNode }[] = [
    {
      id: 'bookings',
      label: 'My bookings',
      detail: latest?.quoteAmount && ['Accepted', 'In Progress'].includes(latest.status) ? 'A price is waiting for your answer' : latest ? travelText(latest)?.title ?? LATEST_STATUS[latest.status] ?? latest.status : 'No bookings yet',
      icon: <CalendarCheck className="w-6 h-6" strokeWidth={1.6} />,
    },
    { id: 'payments', label: 'Payments', detail: count(customerPayments.length, 'payment', 'payments'), icon: <CreditCard className="w-6 h-6" strokeWidth={1.6} /> },
    { id: 'invoices', label: 'Invoices', detail: count(customerInvoices.length, 'invoice', 'invoices'), icon: <Receipt className="w-6 h-6" strokeWidth={1.6} /> },
    { id: 'support', label: 'Report a problem', detail: count(customerTickets.length, 'report', 'reports'), icon: <ShieldAlert className="w-6 h-6" strokeWidth={1.6} /> },
    { id: 'help', label: 'Help', detail: 'Prices, payment and cancelling', icon: <HelpCircle className="w-6 h-6" strokeWidth={1.6} /> },
    { id: 'settings', label: 'Settings', detail: 'Name, phone, email and screen', icon: <Settings className="w-6 h-6" strokeWidth={1.6} /> },
  ];
  const rowClass =
    'w-full min-h-[68px] px-4 py-3 flex items-center gap-4 text-left rounded-2xl transition-colors cursor-pointer hover:bg-surface-subtle';

  return (
    <div className="nv-site min-h-screen bg-surface text-ink">
      <header className="sticky top-0 z-40 bg-surface border-b border-hairline">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 md:h-20 flex items-center justify-between gap-4">
          <HomeLogo iconOnPhone className="h-11 px-2.5 sm:px-3.5 rounded-xl" />
          <button
            type="button"
            onClick={handleBookService}
            className="nv-push h-11 px-5 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-base font-semibold cursor-pointer"
          >
            Book a repair
          </button>
        </div>
      </header>

      <LogoutDialog open={askingLogout} onCancel={() => setAskingLogout(false)} onLogout={handleLogout} />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 lg:grid lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-14 lg:items-start">
        {/* Who you are, then everything in your account */}
        <aside className={`${sectionOpen ? 'hidden' : 'block'} lg:block lg:sticky lg:top-28`}>
          <h1 className="px-4 text-[32px] leading-tight font-semibold break-words">
            {customer.fullName === 'Resident' ? 'Hi there' : `Hi, ${customer.fullName}`}
          </h1>
          <p className="px-4 mt-2 text-xl leading-snug">How are you today? Tell us what is not working at home.</p>
          <p className="px-4 mt-3 text-base text-ink-secondary">
            {customer.phoneNumber && <>+91 {customer.phoneNumber}<br /></>}
            Customer ID {customer.displayId || customer.id}
          </p>

          {/* On a phone the bookings are one tap away, so a waiting price shows here too. */}
          {customerBookings.filter((b) => b.quoteAmount && ['Accepted', 'In Progress'].includes(b.status)).map((b) => (
            <div key={b.id} className="lg:hidden mt-6"><PriceAnswer booking={b} /></div>
          ))}

          <nav aria-label="My account" className="mt-6 pt-3 border-t border-hairline">
            <ul>
              {sections.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => openSection(item.id)}
                    aria-current={activeTab === item.id ? 'page' : undefined}
                    className={`${rowClass} ${activeTab === item.id ? 'lg:bg-surface-subtle' : ''}`}
                  >
                    {item.icon}
                    <span className="flex-1 min-w-0">
                      <span className="block text-lg font-medium leading-tight">{item.label}</span>
                      <span className="block text-base text-ink-secondary leading-snug">{item.detail}</span>
                    </span>
                    <ChevronRight className="w-5 h-5 text-ink-secondary shrink-0" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setAskingLogout(true)} className={`${rowClass} mt-3 border-t border-hairline rounded-t-none`}>
              <LogOut className="w-6 h-6" strokeWidth={1.6} />
              <span className="text-lg font-medium">Log out</span>
            </button>
          </nav>
        </aside>

        <div className={`${sectionOpen ? 'block' : 'hidden'} lg:block min-w-0 space-y-6`}>
        <button
          type="button"
          onClick={() => window.history.back()}
          className="lg:hidden h-11 -ml-2 pl-2 pr-4 inline-flex items-center gap-2 rounded-full text-lg font-medium cursor-pointer hover:bg-surface-subtle"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          My account
        </button>

        {notification && <AuthNote tone="ok">{notification}</AuthNote>}

        {/* TAB 1: MY BOOKINGS LIST */}
        {activeTab === 'bookings' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-semibold text-ink">
                Your bookings
              </h2>
              <button
                type="button"
                onClick={handleBookService}
                className="text-base font-semibold text-ink underline underline-offset-4 decoration-hairline hover:decoration-current cursor-pointer min-h-[44px]"
              >
                Book another repair
              </button>
            </div>

            {customerBookings.length === 0 ? (
              <div className="bg-surface-elevated rounded-2xl border border-hairline p-10 text-center space-y-4 shadow-subtle">
                <div className="w-14 h-14 rounded-xl bg-surface-subtle p-2 border border-hairline flex items-center justify-center mx-auto text-brand">
                  <CalendarCheck className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-ink">
                    No bookings yet
                  </h3>
                  <p className="text-base text-ink mt-1 max-w-md mx-auto leading-relaxed">
                    Your service bookings will appear here once you book a service.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleBookService}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-semibold text-base transition-colors cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Book a service</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {customerBookings.map((b) => {
                  const resolvedTechPhone = b.assignedTechnicianPhone;
                  const resolvedTechName = b.assignedTechnicianName;
                  const techPhoto = OPEN_JOB.includes(b.status) ? jobPhotos[b.id] : undefined;

                  const isCompleted = b.status === 'Completed';

                  return (
                    <div 
                      key={b.id}
                      className="bg-surface-elevated rounded-2xl border border-hairline shadow-subtle hover:border-brand transition-colors p-5 sm:p-6 space-y-4"
                    >
                      {/* Top Bar: Ref ID, Category & Live Status */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-hairline">
                        <div className="flex items-center gap-2.5">
                          <span className="px-3 py-1 rounded-lg bg-surface-subtle border border-hairline text-ink font-semibold text-base">
                            {b.id}
                          </span>
                          <span className="text-base font-semibold text-ink">
                            {b.serviceCategory}
                          </span>
                        </div>

                        {/* Accessible Status Badge (icon + text + border) */}
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-base font-semibold border ${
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
                            {b.status === 'Completed' && <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0" />}
                            {(b.status === 'In Progress' || b.status === 'Accepted') && <Clock className="w-4 h-4 text-brand shrink-0" />}
                            {b.status === 'Assigned' && <Calendar className="w-4 h-4 text-ink shrink-0" />}
                            {b.status === 'Cancelled' && <XCircle className="w-4 h-4 text-status-error-text shrink-0" />}
                            {b.status === 'New' && <AlertCircle className="w-4 h-4 text-ink shrink-0" />}
                            <span>{b.status}</span>
                          </span>
                        </div>
                      </div>

                      <BookingProgress booking={b} />
                      {travelText(b) && (
                        <div role="status">
                          <p className="text-xl font-semibold text-ink leading-snug">{travelText(b)!.title}</p>
                          <p className="mt-1 text-lg text-ink-secondary leading-snug">{travelText(b)!.detail}</p>
                        </div>
                      )}
                      <PriceAnswer booking={b} />

                      {/* Booking Details Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-base">
                        <div className="space-y-1">
                          <span className="text-ink font-semibold text-base block">
                            Address
                          </span>
                          <div className="flex items-center gap-1.5 font-semibold text-ink">
                            <MapPin className="w-4 h-4 text-ink shrink-0" />
                            <span>{b.neighborhood}</span>
                          </div>
                          <p className="text-ink break-words"><AddressText address={b.address} /></p>
                        </div>

                        <div className="space-y-1">
                          <span className="text-ink font-semibold text-base block">
                            Visit
                          </span>
                          <div className="flex items-center gap-1.5 font-semibold text-ink">
                            <Calendar className="w-4 h-4 text-ink shrink-0" />
                            <span>{b.preferredDate}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-ink">
                            <Clock className="w-4 h-4 text-ink shrink-0" />
                            <span>{b.timeSlot}</span>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="text-ink font-semibold text-base block">
                            Issue description
                          </span>
                          <p className="text-ink font-medium line-clamp-2">
                            {b.description || 'No specific description provided.'}
                          </p>
                        </div>
                      </div>

                      {/* Assigned Technician Banner (If Assigned) */}
                      {resolvedTechName && (
                        <div>
                          <div className="flex items-center gap-4 p-[18px] rounded-3xl bg-surface-subtle">
                            <Avatar name={resolvedTechName} url={techPhoto} className="w-[92px] h-[92px] text-3xl" />
                            <div className="min-w-0">
                              <p className="text-base text-ink-secondary leading-snug">Your technician</p>
                              <p className="text-[23px] font-semibold text-ink leading-tight break-words">{resolvedTechName}</p>
                              <p className="text-base text-ink-secondary">
                                {[TRADE[b.serviceCategory] ?? b.serviceCategory, b.assignedTechnicianDisplayId].filter(Boolean).join(', ')}
                              </p>
                              {resolvedTechPhone && <p className="text-base text-ink">+91 {resolvedTechPhone}</p>}
                            </div>
                          </div>
                          {techPhoto && (
                            <p className="mt-3 text-lg text-ink-secondary leading-snug">
                              Check that the person at your door matches this photo. If not, do not let them in and contact Nivaro.
                            </p>
                          )}
                          {resolvedTechPhone && (
                            <a
                              href={`tel:+91${resolvedTechPhone}`}
                              className="mt-3.5 w-full min-h-[50px] px-6 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-lg font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                            >
                              <Phone className="w-5 h-5" aria-hidden="true" />
                              <span>Call technician</span>
                            </a>
                          )}
                        </div>
                      )}

                      {/* Interactive Star Rating Widget (For Completed Jobs) */}
                      {isCompleted && (
                        <div className="p-4 rounded-xl bg-surface-subtle border border-hairline space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-base font-semibold text-ink">
                              Rate technician service
                            </span>
                            <span className="text-base font-semibold text-ink">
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
                                className="flex-1 px-3 py-1.5 rounded-lg border border-hairline text-base bg-surface-elevated text-ink focus:outline-none focus:border-brand"
                              />
                              <button
                                type="button"
                                onClick={() => handleRateJob(b.id, b.serviceRating || 5)}
                                className="px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hover font-semibold text-base text-on-primary transition-colors cursor-pointer"
                              >
                                Save review
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Footer Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-hairline text-base">
                        <span className="text-ink">
                          Created: {new Date(b.createdAt).toLocaleDateString('en-IN')}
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
                              <XCircle className="w-4 h-4 text-status-error-text" />
                              <span>{cancellingBookingId === b.id ? 'Cancelling' : 'Cancel request'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenReportForBooking(b.id)}
                            className="inline-flex items-center gap-1.5 text-ink hover:underline font-semibold transition-colors cursor-pointer"
                          >
                            <ShieldAlert className="w-4 h-4 text-ink" />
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
          <div className="space-y-8">
            
            {/* Form Column */}
            <div className="bg-surface-elevated rounded-2xl border border-hairline p-6 shadow-subtle space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-surface-subtle p-1.5 border border-hairline flex items-center justify-center text-ink">
                    <ShieldAlert className="w-4 h-4 text-ink" />
                  </div>
                  <h2 className="text-2xl font-semibold text-ink">
                    Report a problem
                  </h2>
                </div>
                <p className="text-base text-ink">
                  Tell us what went wrong. Our team reads every report.
                </p>
              </div>

              {ticketError && (
                <div role="alert" className="p-3 rounded-lg bg-status-error-soft border border-hairline text-status-error-text text-base font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-status-error-text shrink-0" />
                  <span>{ticketError}</span>
                </div>
              )}

              <form onSubmit={handleSubmitTicket} className="space-y-3.5" noValidate>
                <div>
                  <label className="block text-base font-semibold text-ink mb-1">
                    Which booking
                  </label>
                  <select
                    value={ticketBookingId}
                    onChange={(e) => {
                      setTicketBookingId(e.target.value);
                      if (!e.target.value) setTicketIssueType('Other');
                    }}
                    className="w-full px-3 py-2.5 rounded-lg border border-hairline text-base font-semibold text-ink bg-surface-subtle focus:bg-surface-elevated focus:outline-none focus:border-brand"
                  >
                    <option value="">Not about a booking</option>
                    {customerBookings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.id}, {b.serviceCategory} ({b.preferredDate})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-base font-semibold text-ink mb-1">
                    What went wrong
                  </label>
                  <select
                    value={ticketIssueType}
                    onChange={(e) => setTicketIssueType(e.target.value as SupportTicketIssueType)}
                    className="w-full px-3 py-2.5 rounded-lg border border-hairline text-base font-semibold text-ink bg-surface-subtle focus:bg-surface-elevated focus:outline-none focus:border-brand"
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
                  <label className="block text-base font-semibold text-ink mb-1">
                    Tell us more
                  </label>
                  <textarea
                    rows={4}
                    value={ticketDescription}
                    onChange={(e) => setTicketDescription(e.target.value)}
                    placeholder="What happened, and what you would like us to do"
                    className="w-full px-3 py-2.5 rounded-lg border border-hairline text-base font-medium text-ink bg-surface-subtle focus:bg-surface-elevated focus:outline-none focus:border-brand"
                    required
                  />
                </div>

                <ConsentCheck id="ticket-consent" checked={ticketConsent} onChange={setTicketConsent} disabled={isSubmittingTicket}>
                  Nivaro can use these details, and ask the technician about them, to solve this problem.{' '}
                  <PolicyLink to="/privacy">Privacy policy</PolicyLink>
                </ConsentCheck>

                <button
                  type="submit"
                  disabled={isSubmittingTicket}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-semibold text-base transition-colors cursor-pointer min-h-[44px]"
                >
                  <Send className="w-4 h-4" />
                  <span>{isSubmittingTicket ? 'Sending' : 'Send'}</span>
                </button>
              </form>

              <div className="p-3 rounded-lg bg-surface-subtle border border-hairline text-base text-ink space-y-1">
                <p className="font-semibold">Need help now?</p>
                <ContactLink className="font-semibold underline text-ink" />
              </div>
            </div>

            {/* Tickets List Column */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-semibold text-ink">
                  Your reports
                </h3>
              </div>

              {ticketLoadError && (
                <div role="alert" className="p-3 rounded-lg bg-status-error-soft border border-hairline text-status-error-text text-base font-semibold flex items-center gap-2">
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
                <div className="bg-surface-elevated rounded-2xl border border-hairline p-8 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-status-success-text mx-auto" />
                  <h4 className="text-base font-semibold text-ink">
                    No reports yet
                  </h4>
                  <p className="text-base text-ink max-w-sm mx-auto">
                    Anything you report shows here with our answer.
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
                          <span className="px-2.5 py-0.5 rounded-lg bg-surface-subtle border border-hairline text-ink text-base font-semibold">
                            {t.id}
                          </span>
                          <span className="text-base font-semibold text-ink">
                            {t.bookingId ? `Ref: ${t.bookingId}` : 'General question'}
                          </span>
                        </div>

                        {/* Accessible Status Indicator (icon + text + border) */}
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-base font-semibold border ${
                          t.status === 'Resolved'
                            ? 'bg-status-success-soft text-status-success-text border-hairline'
                            : t.status === 'In Review'
                            ? 'bg-status-warning-soft text-status-warning-text border-hairline'
                            : 'bg-status-error-soft text-status-error-text border-hairline'
                        }`}>
                          {t.status === 'Resolved' && <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0" />}
                          {t.status === 'In Review' && <Clock className="w-4 h-4 text-status-warning-text shrink-0" />}
                          {t.status !== 'Resolved' && t.status !== 'In Review' && <AlertCircle className="w-4 h-4 text-status-error-text shrink-0" />}
                          <span>{t.status}</span>
                        </span>
                      </div>

                      <div>
                        <span className="text-base font-semibold text-ink block">
                          Category: {t.issueType}
                        </span>
                        <p className="text-base text-ink font-medium mt-0.5 leading-relaxed">
                          {t.description}
                        </p>
                      </div>

                      {t.resolutionNote && (
                        <div className="p-3 rounded-lg bg-status-success-soft border border-hairline text-base">
                          <span className="font-semibold text-status-success-text block mb-0.5">
                            Our answer
                          </span>
                          <p className="text-status-success-text">
                            {t.resolutionNote}
                          </p>
                        </div>
                      )}

                      <div className="pt-2 border-t border-hairline flex items-center justify-between text-base text-ink">
                        <span className="flex items-center gap-1">
                          <Clock3 className="w-4 h-4 text-ink" />
                          <span>Reported: {new Date(t.createdAt).toLocaleDateString('en-IN')}</span>
                        </span>
                      </div>

                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        )}

        {/* TAB: HELP */}
        {activeTab === 'help' && (
          <div>
            <h2 className="text-2xl font-semibold text-ink">Help</h2>
            <p className="mt-1 text-lg text-ink-secondary">We answer every day from 8:00 AM to 7:30 PM.</p>
            <div className="mt-5 border-t border-hairline">
              <HelpAnswers />
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('support')}
                className="h-12 px-6 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-lg font-semibold cursor-pointer"
              >
                Report a problem
              </button>
              <ContactLink className="h-12 px-6 inline-flex items-center rounded-full border border-hairline text-lg font-medium hover:border-ink" />
            </div>
          </div>
        )}

        {/* TAB: SETTINGS */}
        {activeTab === 'settings' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-semibold text-ink">
                Settings
              </h2>
            </div>

            <AccountSettings
              scope="customer"
              onSaved={(saved) => customerService.applySavedProfile(saved)}
              onDeleted={handleLogout}
            />

            {/* Appearance */}
            <div className="bg-surface-elevated rounded-2xl border border-hairline overflow-hidden">
              <div className="p-5 border-b border-hairline">
                <h3 className="text-xl font-semibold text-ink">
                  Appearance
                </h3>
                <p className="text-base text-ink-secondary mt-0.5">
                  Light or dark screen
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
                        className={`flex items-center gap-2 px-3 py-2 rounded-full text-base font-medium transition-colors ${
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
                <p className="text-base text-ink-secondary">
                  {theme === 'system'
                    ? 'Follows your phone or computer setting.'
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
                <h2 className="text-2xl font-semibold text-ink">
                  Payments
                </h2>
                <p className="text-base text-ink">
                  What you paid for finished jobs.
                </p>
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
              <div role="alert" className="p-4 rounded-xl bg-status-error-soft border border-hairline text-status-error-text text-base font-semibold flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <AlertCircle className="w-5 h-5 text-status-error-text shrink-0" />
                  <span>{paymentError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsLoadingPayments(true);
                    paymentService
                      .fetchPaymentsForCustomer(customer.id)
                      .catch((err) => setPaymentError(err.message))
                      .finally(() => setIsLoadingPayments(false));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-status-danger text-white text-base font-semibold hover:bg-status-danger-hover cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Empty State */}
            {!isLoadingPayments && !paymentError && customerPayments.length === 0 && (
              <div className="bg-surface-elevated rounded-2xl border border-hairline p-10 text-center space-y-4">
                <div className="w-14 h-14 rounded-xl bg-surface-subtle p-2 border border-hairline flex items-center justify-center mx-auto text-ink">
                  <CreditCard className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-ink">
                    No payments yet
                  </h3>
                  <p className="text-base text-ink mt-1 max-w-md mx-auto">
                    You pay the technician after the job is done. It shows here after that.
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
                        <span className="px-3 py-1 rounded-lg bg-surface-subtle border border-hairline text-ink font-semibold text-base">
                          {p.id}
                        </span>
                        <span className="text-base font-semibold text-ink">
                          Ref: {p.bookingId}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {/* Accessible Status Indicator (icon + text + border) */}
                        <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-base font-semibold border ${
                          p.status === 'Paid'
                            ? 'bg-status-success-soft text-status-success-text border-hairline'
                            : p.status === 'Refunded'
                            ? 'bg-status-error-soft text-status-error-text border-hairline'
                            : 'bg-status-warning-soft text-status-warning-text border-hairline'
                        }`}>
                          {p.status === 'Paid' && <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0" />}
                          {p.status === 'Refunded' && <AlertCircle className="w-4 h-4 text-status-error-text shrink-0" />}
                          {p.status !== 'Paid' && p.status !== 'Refunded' && <Clock className="w-4 h-4 text-status-warning-text shrink-0" />}
                          <span>{p.status}</span>
                        </span>

                        {p.refundStatus && p.refundStatus !== 'None' && (
                          <span className="px-2.5 py-0.5 rounded-lg text-base font-semibold border bg-brand/10 text-brand border-brand/25">
                            Refund: {p.refundStatus} {p.refundAmount ? `(₹${p.refundAmount})` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-base">
                      <div className="space-y-1">
                        <span className="text-ink font-semibold text-base block">
                          Payment method
                        </span>
                        <div className="flex items-center gap-1.5 font-semibold text-ink">
                          <CreditCard className="w-4 h-4 text-ink shrink-0" />
                          <span>{p.paymentMethod}</span>
                        </div>
                        <p className="text-ink">Created: {new Date(p.createdAt).toLocaleDateString('en-IN')}</p>
                      </div>

                      <div className="space-y-1">
                        <span className="text-ink font-semibold text-base block">
                          Customer ID
                        </span>
                        <p className="font-semibold text-ink text-base">{customer.displayId || p.customerId}</p>
                        {p.paidAt && (
                          <p className="text-ink">Settled: {new Date(p.paidAt).toLocaleTimeString('en-IN')}</p>
                        )}
                      </div>

                      <div className="space-y-1 sm:text-right">
                        <span className="text-ink font-semibold text-base block">
                          Paid amount
                        </span>
                        <p className="text-2xl font-semibold text-ink">
                          ₹{p.amount}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-hairline text-base">
                      <span className="text-ink">
                        {p.notes || 'Paid to the technician'}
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
                <h2 className="text-2xl font-semibold text-ink">
                  Invoices
                </h2>
                <p className="text-base text-ink">
                  Bills for finished jobs.
                </p>
              </div>
            </div>

            {customerInvoices.length === 0 ? (
              <div className="bg-surface-elevated rounded-2xl border border-hairline p-10 text-center space-y-4">
                <div className="w-14 h-14 rounded-xl bg-surface-subtle p-2 border border-hairline flex items-center justify-center mx-auto text-ink">
                  <Receipt className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-ink">
                    No invoices yet
                  </h3>
                  <p className="text-base text-ink mt-1 max-w-md mx-auto">
                    Your bill shows here when the technician finishes the job.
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
                        <span className="px-3 py-1 rounded-lg bg-surface-subtle border border-hairline text-ink font-semibold text-base">
                          {inv.id}
                        </span>
                        <span className="text-base font-semibold text-ink">
                          Ref: {inv.bookingId}
                        </span>
                      </div>

                      {/* Accessible Status Indicator (icon + text + border) */}
                      <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-base font-semibold border ${
                        inv.status === 'Paid'
                          ? 'bg-status-success-soft text-status-success-text border-hairline'
                          : 'bg-status-warning-soft text-status-warning-text border-hairline'
                      }`}>
                        {inv.status === 'Paid' ? (
                          <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 text-status-warning-text shrink-0" />
                        )}
                        <span>{inv.status}</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-base">
                      <div className="space-y-1">
                        <span className="text-ink font-semibold text-base block">
                          Service performed
                        </span>
                        <p className="font-semibold text-ink text-base">{inv.serviceCategory}</p>
                        <p className="text-ink">{inv.neighborhood}</p>
                      </div>

                      <div className="space-y-1">
                        <span className="text-ink font-semibold text-base block">
                          Payment mode
                        </span>
                        <div className="flex items-center gap-1.5 font-semibold text-ink">
                          <CreditCard className="w-4 h-4 text-ink shrink-0" />
                          <span>{inv.paymentMethod}</span>
                        </div>
                        <p className="text-ink">Paid Date: {new Date(inv.paidAt).toLocaleDateString('en-IN')}</p>
                      </div>

                      <div className="space-y-1 sm:text-right">
                        <span className="text-ink font-semibold text-base block">
                          Total amount due
                        </span>
                        <p className="text-2xl font-semibold text-ink">
                          ₹{inv.amount}
                        </p>
                        <p className="text-base text-ink font-medium">Includes inspection &amp; labour</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-hairline text-base">
                      <span className="text-ink">
                        Customer ID: {customer.displayId || inv.customerId}
                      </span>
                      <span className="text-status-success-text font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Receipt from Nivaro</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        </div>
      </main>
    </div>
  );
};
