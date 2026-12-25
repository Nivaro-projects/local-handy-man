import React, { useState, useEffect, useMemo } from 'react';
import { AddressText } from './ui/AddressText';
import { useTheme } from '../context/ThemeContext';
import {
  Phone,
  MapPin,
  Search,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  LogOut,
  ShieldAlert,
  Users,
  X,
  Mail,
  KeyRound,
  Settings,
  DollarSign,
  Loader2,
  LayoutGrid,
  ClipboardList,
  BarChart3,
  Check,
  Pencil,
  ChevronRight,
  ChevronDown,
  Zap,
  Droplets,
  MoreHorizontal,
  Share2,
  Download,
  Plus,
  Bell,
  Sun,
  Monitor,
  Moon,
} from 'lucide-react';
import {
  BookingRecord,
  BookingStatus,
  TechnicianRecord,
  SupportTicket,
  SupportTicketStatus,
  AdminProfile,
} from '../types';
import { clearCachedCustomerData } from '../services/clearCachedData';
import { bookingService } from '../services/bookingService';
import { SOONEST, visitText } from '../lib/visitTime';
import { technicianService } from '../services/technicianService';
import { supportService } from '../services/supportService';
import { AuthShell } from './auth/AuthShell';
import { LogoutDialog } from './account/LogoutDialog';
import { AuthNote, OutlineField, SecretField } from './auth/AuthFields';
import { HomeLogo } from './ui/HomeLogo';
import { newPasswordProblem } from '../lib/newPassword';
import { authService, isSupabaseConfigured } from '../services/authService';
import { accountService } from '../services/accountService';
import { commissionService, type LedgerRow } from '../services/commissionService';
import { loadServices, useServices } from '../services/serviceCatalog';
import { AccountSettings } from './account/AccountSettings';
import { AddServicePopup } from './admin/AddServicePopup';
import { AdminInvite } from './admin/AdminInvite';
import { AdminMoney } from './admin/AdminMoney';
import { AdminRates } from './admin/AdminRates';
import { AdminTechnicians } from './admin/AdminTechnicians';
import { Panel } from './admin/parts';

export interface AdminDashboardProps {
  onBackToHome?: () => void;
}

/** Who took the job, or how long it has been waiting for someone. */
const WhoHasIt: React.FC<{ booking: BookingRecord }> = ({ booking }) => {
  if (booking.assignedTechnicianId) {
    return <span className="font-medium text-ink">{booking.assignedTechnicianName || booking.assignedTechnicianDisplayId || 'A technician'}</span>;
  }
  if (!['New', 'Contacted'].includes(booking.status)) return <span className="text-ink-secondary">Nobody</span>;
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(booking.createdAt).getTime()) / 60_000));
  const waited = minutes < 60 ? `${minutes} min` : minutes < 2880 ? `${Math.floor(minutes / 60)} hours` : `${Math.floor(minutes / 1440)} days`;
  return (
    <span>
      <span className={`block font-medium text-ink ${minutes >= 15 ? 'underline decoration-2 underline-offset-4' : ''}`}>Waiting for a technician</span>
      <span className="text-ink-secondary">Asked {waited} ago</span>
    </span>
  );
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onBackToHome }) => {
  const [adminUser, setAdminUser] = useState<AdminProfile | null>(null);

  const [adminEmail, setAdminEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(false);

  const [showForgotModal, setShowForgotModal] = useState<boolean>(false);
  const [forgotEmail, setForgotEmail] = useState<string>('');
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [isLoadingForgot, setIsLoadingForgot] = useState<boolean>(false);

  const [isRecoveryMode, setIsRecoveryMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const s = window.location.search;
      const h = window.location.hash;
      const p = window.location.pathname;
      return (
        p.includes('reset-password') ||
        s.includes('code=') ||
        s.includes('type=recovery') ||
        h.includes('type=recovery') ||
        s.includes('error=') ||
        h.includes('error=') ||
        authService.isRecoveryMode()
      );
    }
    return false;
  });
  const [recoveryRole, setRecoveryRole] = useState<'admin' | 'technician' | 'customer' | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoverySuccess, setRecoverySuccess] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState<string>('');
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState<boolean>(false);

  const [adminTab, setAdminTab] = useState<
    'overview' | 'bookings' | 'technicians' | 'support' | 'financials' | 'settings'
  >('overview');

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [selectedNeighborhood, setSelectedNeighborhood] = useState<string>('All');
  const [selectedStatus, setSelectedStatus] = useState<string>('All');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [technicians, setTechnicians] = useState<TechnicianRecord[]>([]);
  const [isLoadingTechs, setIsLoadingTechs] = useState<boolean>(false);
  const [techsQueryError, setTechsQueryError] = useState<string | null>(null);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketFilterStatus, setTicketFilterStatus] = useState<string>('All');
  const [supportQueryError, setSupportQueryError] = useState<string | null>(null);

  const [notification, setNotification] = useState<string | null>(null);

  const services = useServices();
  const [addingService, setAddingService] = useState(false);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [ledgerError, setLedgerError] = useState('');
  const [showSearch, setShowSearch] = useState<boolean>(false);
  const { theme, setTheme } = useTheme();
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [dailyGoals, setDailyGoals] = useState([
    { id: 'g1', text: 'Confirm morning dispatch windows before 9:00 AM', done: true },
    { id: 'g2', text: 'Call technicians about requests still waiting', done: false },
    { id: 'g3', text: 'Verify on-site inspection quotes with customers', done: false },
    { id: 'g4', text: 'Reconcile completed Cash and UPI settlements', done: false },
  ]);

  const toggleGoal = (id: string) => {
    setDailyGoals((prev) => prev.map((g) => (g.id === id ? { ...g, done: !g.done } : g)));
  };

  useEffect(() => {
    const unsubAuth = authService.subscribe(async (authUser) => {
      if (authUser) {
        if (authService.isRecoveryMode()) return;
        const isAdmin = await authService.isUserAdmin(authUser);
        if (isAdmin) {
          setAdminUser({
            uid: authUser.uid,
            email: authUser.email || 'admin@nivaro.in',
            displayName: authUser.displayName || 'Administrator',
            role: 'admin',
            tokenIssuedAt: new Date().toISOString(),
          });
        } else {
          setAdminUser(null);
        }
      } else {
        setAdminUser(null);
      }
    });

    const unsubRecovery = authService.onPasswordRecovery((active) => {
      if (active) setIsRecoveryMode(true);
    });

    const verifyRecoveryUrl = async () => {
      const res = await authService.checkPasswordRecoveryUrl();
      if (res.isRecovery) {
        setIsRecoveryMode(true);
        if (res.error) setRecoveryError(res.error);
        else {
          const role = await authService.getRecoveryUserRole();
          setRecoveryRole(role);
        }
      }
    };
    verifyRecoveryUrl();

    return () => {
      unsubAuth();
      unsubRecovery();
    };
  }, []);

  useEffect(() => {
    const unsubBookings = bookingService.subscribe((updatedBookings) => {
      setBookings(updatedBookings);
    });

    const unsubTechs = technicianService.subscribe((updatedTechs) => {
      setTechnicians(updatedTechs);
      setIsLoadingTechs(technicianService.getIsLoading());
      setTechsQueryError(technicianService.getLoadError());
    });

    const unsubTickets = supportService.subscribe((updatedTickets) => {
      setTickets(updatedTickets);
    });

    return () => {
      unsubBookings();
      unsubTechs();
      unsubTickets();
    };
  }, []);

  const loadLedger = async () => {
    try {
      setLedger(await commissionService.ledger());
      setLedgerError('');
    } catch (err) {
      setLedgerError((err as Error).message);
    }
  };

  useEffect(() => {
    if (!adminUser) return;
    let cancelled = false;
    setIsLoadingTechs(true);
    setTechsQueryError(null);
    setSupportQueryError(null);

    technicianService
      .fetchFromSupabase()
      .catch((err: unknown) => {
        if (!cancelled) {
          setTechsQueryError(
            (err as Error).message || 'Failed to load technician records.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingTechs(false);
      });

    bookingService.fetchFromSupabase().catch((err: unknown) => {
      if (!cancelled) {
        console.warn('Failed to load initial bookings from Supabase:', err);
      }
    });

    supportService.fetchAllTickets().catch((err: unknown) => {
      if (!cancelled)
        setSupportQueryError((err as Error).message || 'Failed to load support tickets.');
    });
    void loadLedger();
    accountService
      .load('admin')
      .then(({ fullName }) => {
        if (!cancelled && fullName) setAdminUser((prev) => prev && { ...prev, displayName: fullName });
      })
      .catch((err) => console.warn('Admin name not loaded:', err.message));
    loadServices().catch((err) => console.warn(err.message));

    // Technicians accept jobs by themselves, so the desk has to notice without a refresh.
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      bookingService.fetchFromSupabase().catch(() => {});
      void loadLedger();
    }, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [adminUser?.uid]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsLoadingAuth(true);
    try {
      const profile = await authService.loginAdmin(adminEmail, password);
      setAdminUser(profile);
      setAdminEmail('');
      setPassword('');
      setNotification(`Welcome, ${profile.displayName}. Operations Console unlocked.`);
      setTimeout(() => setNotification(null), 4000);
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : 'Login failed. Access denied.');
    } finally {
      setIsLoadingAuth(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setForgotSuccess(null);
    setIsLoadingForgot(true);
    try {
      await authService.sendAdminPasswordReset(forgotEmail);
      setForgotSuccess(
        `A secure password reset email was sent to ${forgotEmail}. Open the link in your inbox to reset your credentials.`
      );
    } catch (err: unknown) {
      setForgotError(err instanceof Error ? err.message : 'Failed to send password reset email.');
    } finally {
      setIsLoadingForgot(false);
    }
  };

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
      if (recoveryRole === 'technician') await authService.updateTechnicianPassword(cleanNew);
      else if (recoveryRole === 'customer') await authService.updateCustomerPassword(cleanNew);
      else if (recoveryRole === 'admin') await authService.updateAdminPassword(cleanNew);
      else {
        const result = await authService.updateRecoveryPassword(cleanNew);
        setRecoveryRole(result.role);
      }
      setRecoverySuccess(
        'Password changed. Log in with the new one.'
      );
      setNewPassword('');
      setTimeout(() => {
        setIsRecoveryMode(false);
        setRecoverySuccess(null);
      }, 3500);
    } catch (err: unknown) {
      setRecoveryError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const [askingLogout, setAskingLogout] = useState(false);
  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch (e) {
      console.warn('Logout error:', e);
    }
    clearCachedCustomerData();
    setAdminUser(null);
    setAdminEmail('');
    setPassword('');
    setLoginError(null);
  };

  const handleStatusChange = async (id: string, newStatus: BookingStatus) => {
    setOpenMenuId(null);
    try {
      await bookingService.updateBookingStatus(
        id,
        newStatus,
        `Admin updated status to ${newStatus}`,
        adminUser?.uid
      );
      setNotification(`Booking #${id} updated to "${newStatus}"`);
    } catch (err: unknown) {
      setNotification(`Not saved: ${(err as Error).message || `Could not update booking #${id}.`}`);
    }
    setTimeout(() => setNotification(null), 5000);
  };

  const handleResolveTicket = async (ticketId: string) => {
    const note = prompt(
      'Enter administrative resolution note:',
      'Customer contacted; issue rectified by technician on-site.'
    );
    if (note === null) return;
    try {
      await supportService.resolveTicket(ticketId, note.trim() || 'Resolved by operations.');
      setNotification(`Support ticket #${ticketId} marked as Resolved.`);
      setTimeout(() => setNotification(null), 4000);
    } catch (err: unknown) {
      alert((err as Error).message || 'Failed to resolve the support ticket.');
    }
  };

  const handleUpdateTicketStatus = async (ticketId: string, status: SupportTicketStatus) => {
    try {
      await supportService.updateTicketStatus(ticketId, status);
      setNotification(`Support ticket #${ticketId} status changed to "${status}".`);
      setTimeout(() => setNotification(null), 4000);
    } catch (err: unknown) {
      alert((err as Error).message || 'Failed to update the support ticket status.');
    }
  };

  const handleManualRefresh = async () => {
    void loadLedger();
    bookingService.fetchFromSupabase().catch(() => setNotification('Bookings could not be refreshed. Check your internet.'));
    setIsLoadingTechs(true);
    setTechsQueryError(null);
    setSupportQueryError(null);
    let supportLoadFailed = false;
    try {
      await supportService.fetchAllTickets();
    } catch (err: unknown) {
      supportLoadFailed = true;
      setSupportQueryError((err as Error).message || 'Failed to refresh support tickets.');
    }
    try {
      await technicianService.fetchFromSupabase();
    } catch (err: unknown) {
      setTechsQueryError(
        (err as Error).message || 'Failed to refresh technicians.'
      );
    } finally {
      setIsLoadingTechs(false);
    }
    setNotification(
      supportLoadFailed
        ? 'Dashboard refreshed, but support tickets could not be loaded.'
        : 'Dashboard refreshed with latest records.'
    );
    setTimeout(() => setNotification(null), 3000);
  };

  const handleNavigateToHome = () => {
    if (onBackToHome) onBackToHome();
    else {
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const stats = bookingService.getStats();
  const commissionDue = ledger.filter((r) => r.status === 'Due').reduce((sum, r) => sum + r.commission_amount, 0);
  const totalBilled = ledger.reduce((sum, r) => sum + r.customer_bill_amount, 0);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (selectedNeighborhood !== 'All' && b.neighborhood !== selectedNeighborhood) return false;
      if (selectedStatus !== 'All' && b.status !== selectedStatus) return false;
      if (selectedCategory !== 'All' && b.serviceCategory !== selectedCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchId = b.id.toLowerCase().includes(q);
        const matchName = b.fullName.toLowerCase().includes(q);
        const matchPhone = b.phoneNumber.toLowerCase().includes(q);
        const matchAddress = b.address.toLowerCase().includes(q);
        const matchTech = (b.assignedTechnicianName || '').toLowerCase().includes(q);
        if (!matchId && !matchName && !matchPhone && !matchAddress && !matchTech) return false;
      }
      return true;
    });
  }, [bookings, selectedNeighborhood, selectedStatus, selectedCategory, searchQuery]);

  const activeProcessBookings = useMemo(
    () =>
      filteredBookings
        .filter((b) => ['New', 'Contacted', 'Assigned', 'Accepted', 'In Progress'].includes(b.status))
        .slice(0, 2),
    [filteredBookings]
  );

  const recentDispatchBookings = useMemo(() => filteredBookings.slice(0, 3), [filteredBookings]);

  const cancelledCount = useMemo(
    () => bookings.filter((b) => b.status === 'Cancelled').length,
    [bookings]
  );

  const completionPercentage = useMemo(
    () => (stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0),
    [stats.total, stats.completed]
  );

  const handleExportReport = () => {
    const headers = ['ID', 'Customer', 'Phone', 'Neighborhood', 'Category', 'Status', 'Technician', 'Quote'];
    const rows = filteredBookings.map((b) => [
      b.id,
      `"${b.fullName}"`,
      b.phoneNumber,
      `"${b.neighborhood}"`,
      `"${b.serviceCategory}"`,
      b.status,
      `"${b.assignedTechnicianName || 'Unassigned'}"`,
      b.finalBillAmount ?? 0,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nivaro-operations-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const pendingTechs = technicians.filter((t) => t.status === 'Pending Approval');
  const filteredTickets = tickets.filter((t) => {
    if (ticketFilterStatus !== 'All' && t.status !== ticketFilterStatus) return false;
    return true;
  });

  const getMonochromeBadgeClass = (status: string) => {
    switch (status) {
      case 'Completed':
      case 'Approved':
      case 'Resolved':
      case 'Commission Collected':
        return 'bg-primary text-on-primary border-primary';
      case 'In Progress':
      case 'Assigned':
      case 'Accepted':
      case 'In Review':
        return 'bg-surface-subtle text-ink border-hairline';
      case 'Cancelled':
      case 'Rejected':
        return 'bg-surface-subtle text-ink-secondary border-hairline line-through';
      default:
        return 'bg-surface-elevated text-ink border-hairline';
    }
  };

  const submitClass =
    'nv-push w-full h-[54px] px-6 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-lg font-semibold cursor-pointer flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed';
  const linkClass =
    'py-2 text-base font-medium text-ink underline underline-offset-4 decoration-hairline hover:decoration-ink cursor-pointer';

  if (isRecoveryMode) {
    return (
      <AuthShell scene="admin" reloadHome>
        <h1 className="text-[40px] sm:text-5xl font-semibold leading-[1.05]">
          {recoveryRole === 'technician'
            ? 'Reset Technician Password'
            : recoveryRole === 'customer'
            ? 'Reset Customer Password'
            : 'Reset Admin Password'}
        </h1>
        <p className="mt-3 text-lg text-ink-secondary leading-snug">Set a new password for your account.</p>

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
              Go to log in
            </button>
          </div>
        ) : (
          <form onSubmit={handleResetPasswordSubmit} className="mt-8 space-y-5" noValidate>
            <SecretField
              id="new-password"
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
              describedBy={recoveryError ? 'admin-recovery-error' : undefined}
            />
            {recoveryError && <AuthNote tone="error" id="admin-recovery-error">{recoveryError}</AuthNote>}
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
          Back to admin sign in
        </button>
      </AuthShell>
    );
  }

  if (!adminUser) {
    return (
      <>
        <AuthShell
          scene="admin"
          footer={
            <button type="button" onClick={handleNavigateToHome} className={linkClass}>
              Back to public website
            </button>
          }
        >
          <h1 className="text-[40px] sm:text-5xl font-semibold leading-[1.05]">Admin log in</h1>
          <p className="mt-3 text-lg text-ink-secondary leading-snug">For the Nivaro team only.</p>

          {notification && <AuthNote tone="ok" className="mt-5">{notification}</AuthNote>}
          {!isSupabaseConfigured() && (
            <AuthNote tone="ok" className="mt-5">Administrator sign-in is temporarily unavailable.</AuthNote>
          )}

          <form onSubmit={handleLoginSubmit} className="mt-8 space-y-5" noValidate>
            <div>
              <label htmlFor="admin-email" className="nv-label">Administrator email</label>
              <OutlineField>
                <input
                  id="admin-email"
                  type="email"
                  value={adminEmail}
                  onChange={(e) => {
                    setAdminEmail(e.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  placeholder="Your work email"
                  required
                  autoComplete="username"
                  aria-invalid={!!loginError}
                  aria-describedby={loginError ? 'admin-login-error' : undefined}
                />
              </OutlineField>
            </div>

            <SecretField
              id="admin-password"
              label="Password"
              value={password}
              onChange={(v) => {
                setPassword(v);
                if (loginError) setLoginError(null);
              }}
              shown={showPassword}
              onShownChange={setShowPassword}
              autoComplete="current-password"
              placeholder="Your password"
              invalid={!!loginError}
              describedBy={loginError ? 'admin-login-error' : undefined}
            />

            {loginError && <AuthNote tone="error" id="admin-login-error">{loginError}</AuthNote>}

            <button
              type="submit"
              disabled={isLoadingAuth || !isSupabaseConfigured()}
              className={submitClass}
            >
              {isLoadingAuth && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
              <span>{isLoadingAuth ? 'Logging in' : 'Log in'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowForgotModal(true);
                setForgotEmail(adminEmail || '');
                setForgotSuccess(null);
                setForgotError(null);
              }}
              className={linkClass}
            >
              Forgot password?
            </button>
          </form>
        </AuthShell>

        {showForgotModal && (
          <div className="fixed inset-0 bg-black/35 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
            <div className="bg-surface-elevated rounded-2xl border border-hairline max-w-md w-full p-6 sm:p-8 space-y-5 shadow-subtle">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-surface-subtle flex items-center justify-center">
                    <KeyRound className="w-5 h-5 text-ink" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-ink">
                      Reset admin password
                    </h3>
                    <p className="text-base text-ink-secondary">Administrator credential recovery</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {forgotError && (
                <div
                  role="alert"
                  className="p-3 rounded-2xl bg-surface-subtle border border-hairline text-ink text-base font-medium flex items-center gap-2"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{forgotError}</span>
                </div>
              )}

              {forgotSuccess ? (
                <div className="space-y-4">
                  <div
                    role="status"
                    className="p-3.5 rounded-2xl bg-surface-subtle border border-hairline text-ink text-base font-medium flex items-start gap-2.5"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{forgotSuccess}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="w-full py-2.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-medium text-base cursor-pointer"
                  >
                    Return to sign in
                  </button>
                </div>
              ) : (
                <form onSubmit={handleForgotSubmit} className="space-y-4" noValidate>
                  <p className="text-base text-ink-secondary leading-relaxed">
                    Enter your registered administrator email address. A password reset link will
                    be sent directly to your inbox.
                  </p>
                  <div>
                    <label className="block text-base font-semibold text-ink-secondary mb-1.5">
                      Registered admin email
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="admin@nivaro.in"
                        required
                        className="w-full px-4 py-3 pl-10 rounded-full border border-hairline text-base text-ink bg-surface-subtle focus:bg-surface-elevated focus:outline-none focus:border-primary"
                      />
                      <Mail className="w-4 h-4 text-ink-secondary absolute left-3.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowForgotModal(false)}
                      className="px-5 py-2.5 rounded-full bg-surface-elevated border border-hairline hover:bg-surface-subtle text-ink font-medium text-base cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isLoadingForgot}
                      className="px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-medium text-base flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isLoadingForgot ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Sending</span>
                        </>
                      ) : (
                        <span>Send reset link</span>
                      )}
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

  // Requests received on each of the last seven days, oldest first.
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - (6 - i));
    const received = bookings.filter((b) => new Date(b.createdAt).toDateString() === day.toDateString());
    const plumbing = received.filter((b) => b.serviceCategory.toLowerCase().includes('plumb')).length;
    return {
      key: day.toDateString(),
      name: day.toLocaleDateString('en-IN', { weekday: 'long' }),
      letter: day.toLocaleDateString('en-IN', { weekday: 'narrow' }),
      plumbing,
      electrical: received.length - plumbing,
    };
  });
  const weekTotal = week.reduce((sum, d) => sum + d.electrical + d.plumbing, 0);
  const weekPeak = Math.max(1, ...week.map((d) => d.electrical + d.plumbing));

  return (
    <div
      className="min-h-screen bg-canvas text-ink p-3 sm:p-6 lg:p-8 selection:bg-primary selection:text-on-primary"
    >
      <AddServicePopup
        open={addingService}
        onClose={() => setAddingService(false)}
        onAdded={(name) => {
          setAddingService(false);
          setNotification(`${name} added. It is saved for customers and technicians.`);
          setTimeout(() => setNotification(null), 6000);
        }}
      />
      <LogoutDialog open={askingLogout} onCancel={() => setAskingLogout(false)} onLogout={() => void handleLogout()} />
      {adminUser?.isDemo && (
        <div className="max-w-[1440px] mx-auto bg-primary text-on-primary text-xs font-medium px-4 py-2.5 text-center rounded-full mb-4">
          Local Sandbox Mode — Production database records are isolated.
        </div>
      )}

      <div className="max-w-[1440px] mx-auto rounded-2xl bg-surface-elevated saturate-150 border border-hairline shadow-subtle p-4 sm:p-6 lg:p-7 flex flex-col lg:flex-row gap-6">
        <aside className="w-full lg:w-64 shrink-0 bg-surface-elevated rounded-2xl p-5 shadow-subtle border border-hairline flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 px-2 mb-7">
              <HomeLogo icon className="h-11 px-2 rounded-xl" imgClassName="h-7" />
              <div>
                <span className="block text-[16px] font-semibold text-ink leading-none">
                  Nivaro
                </span>
                <span className="block text-xs text-ink-secondary mt-1">Dispatch desk</span>
              </div>
            </div>

            <nav className="space-y-1.5" aria-label="Admin navigation">
              {[
                {
                  id: 'overview',
                  label: 'Dashboard',
                  icon: <LayoutGrid className="w-4 h-4" strokeWidth={1.75} />,
                },
                {
                  id: 'bookings',
                  label: 'All Bookings',
                  count: stats.total,
                  icon: <ClipboardList className="w-4 h-4" strokeWidth={1.75} />,
                },
                {
                  id: 'technicians',
                  label: 'Technicians',
                  count: pendingTechs.length > 0 ? pendingTechs.length : undefined,
                  icon: <Users className="w-4 h-4" strokeWidth={1.75} />,
                },
                {
                  id: 'support',
                  label: 'Support',
                  icon: <AlertCircle className="w-4 h-4" strokeWidth={1.75} />,
                },
                {
                  id: 'financials',
                  label: 'Financials',
                  icon: <DollarSign className="w-4 h-4" strokeWidth={1.75} />,
                },
                {
                  id: 'settings',
                  label: 'Settings',
                  icon: <Settings className="w-4 h-4" strokeWidth={1.75} />,
                },
              ].map((item) => {
                const isActive = adminTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setAdminTab(
                        item.id as 'overview' | 'bookings' | 'technicians' | 'support' | 'financials' | 'settings'
                      );
                      // On a phone the menu fills the first screen, so go to what was chosen.
                      if (window.innerWidth < 1024) document.getElementById('admin-main')?.scrollIntoView();
                    }}
                    className={`w-full flex items-center justify-between px-4 py-2.5 rounded-full text-sm font-medium transition-colors duration-200 cursor-pointer ${
                      isActive
                        ? 'bg-primary text-on-primary'
                        : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    {item.count !== undefined && (
                      <span
                        className={`text-xs tabular-nums px-2 py-0.5 rounded-full ${
                          isActive ? 'bg-surface-elevated text-ink' : 'bg-surface-subtle text-ink-secondary'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="mt-7 pt-5 border-t border-hairline">
              <div className="pl-3 mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-ink-secondary">Services</p>
                <button
                  type="button"
                  onClick={() => setAddingService(true)}
                  aria-label="Add a service"
                  title="Add a service"
                  className="w-10 h-10 rounded-full flex items-center justify-center text-ink hover:bg-surface-subtle cursor-pointer"
                >
                  <Plus className="w-4 h-4" strokeWidth={2} />
                </button>
              </div>
              <div className="space-y-1">
                {services.map((service) => {
                  const on = selectedCategory === service.name;
                  return (
                    <button
                      key={service.name}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setSelectedCategory(on ? 'All' : service.name);
                        setAdminTab('bookings');
                      }}
                      className={`w-full min-h-[40px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm text-left font-medium transition-colors cursor-pointer ${
                        on ? 'bg-surface-subtle text-ink' : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      <span>{service.name}</span>
                      {on && <span className="w-1.5 h-1.5 rounded-full bg-primary" />}
                    </button>
                  );
                })}
                {selectedCategory !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('All')}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl text-sm text-left font-medium text-ink-secondary hover:text-ink underline underline-offset-4 cursor-pointer"
                  >
                    Show bookings for all services
                  </button>
                )}
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-hairline">
              <p className="px-3 text-xs font-semibold text-ink-secondary mb-2">
                Service area
              </p>
              <ul className="space-y-1.5 px-3 text-[12px] font-medium text-ink">
                <li className="flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-primary" />
                  <span>Chirala and 10 km around</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-hairline space-y-1">
            <button
              type="button"
              onClick={handleNavigateToHome}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
              <span>Public website</span>
            </button>
            <button
              type="button"
              onClick={() => setAskingLogout(true)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} />
              <span>Log out</span>
            </button>
          </div>
        </aside>

        <main id="admin-main" className="flex-1 min-w-0 flex flex-col">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-[28px] sm:text-[32px] font-semibold text-ink leading-tight">
                Hi, {adminUser.displayName || 'Admin'}!
              </h1>
              <p className="text-xs text-ink-secondary mt-0.5 tabular-nums">
                {adminUser.email} &bull; Chirala Operations Console
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {showSearch && (
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID, name, phone, area..."
                  className="h-10 px-4 rounded-full bg-surface-elevated border border-hairline text-xs text-ink placeholder-ink-muted focus:outline-none focus:border-primary w-56 transition-colors"
                  autoFocus
                />
              )}

              <button
                type="button"
                onClick={() => setShowSearch((prev) => !prev)}
                aria-label="Search records"
                className="w-10 h-10 rounded-full bg-surface-elevated hover:bg-surface-subtle border border-hairline shadow-subtle flex items-center justify-center text-ink transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={handleManualRefresh}
                aria-label="Refresh records"
                title="Refresh"
                className="w-10 h-10 rounded-full bg-surface-elevated hover:bg-surface-subtle border border-hairline shadow-subtle flex items-center justify-center text-ink transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAdminTab('bookings')}
                  aria-label="Pending notifications"
                  className="w-10 h-10 rounded-full bg-surface-elevated hover:bg-surface-subtle border border-hairline shadow-subtle flex items-center justify-center text-ink transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4" strokeWidth={1.75} />
                </button>
                {stats.newCount > 0 && (
                  <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-primary ring-2 ring-white" />
                )}
              </div>

            </div>
          </header>

          {notification && (
            <div
              role="status"
              className="p-3.5 rounded-2xl bg-surface-elevated border border-hairline text-ink text-xs font-medium flex items-center justify-between gap-2.5 mb-5 shadow-subtle"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-ink shrink-0" />
                <span>{notification}</span>
              </span>
              <button
                type="button"
                onClick={() => setNotification(null)}
                className="text-ink-secondary hover:text-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {adminTab === 'overview' && (
            <>
              <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="rounded-2xl bg-band text-white p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-medium text-white">
                        Overall information
                      </h2>
                      <div className="flex items-center gap-2 text-white/75">
                        <button
                          type="button"
                          onClick={handleExportReport}
                          aria-label="Export report"
                          className="hover:text-white transition-colors cursor-pointer"
                        >
                          <Share2 className="w-4 h-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-4">
                      <div className="flex items-baseline gap-3">
                        <span className="text-3xl sm:text-4xl font-semibold tabular-nums">
                          {stats.completed}
                        </span>
                        <span className="text-xs text-white/75 leading-tight">
                          Jobs done
                          <br />
                          for all time
                        </span>
                      </div>

                      <div className="w-px h-9 bg-white/25" aria-hidden="true" />

                      <div className="flex items-baseline gap-3">
                        <span className="text-3xl sm:text-4xl font-semibold tabular-nums">
                          {cancelledCount}
                        </span>
                        <span className="text-xs text-white/75 leading-tight">
                          Requests
                          <br />
                          stopped
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 h-1.5 w-full bg-white/25 rounded-lg overflow-hidden">
                      <div
                        className="h-full bg-white rounded-lg transition-colors duration-500"
                        style={{ width: `${completionPercentage}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 mt-6">
                    {[
                      { label: 'Bookings', value: stats.total },
                      { label: 'In Progress', value: stats.inProgress },
                      { label: 'Completed', value: stats.completed },
                    ].map((tile) => (
                      <div
                        key={tile.label}
                        className="rounded-2xl bg-surface-subtle text-ink p-3.5 text-center flex flex-col items-center justify-center"
                      >
                        <span className="w-5 h-5 rounded-full border border-hairline flex items-center justify-center mb-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                        </span>
                        <span className="text-xl font-semibold tabular-nums leading-none">
                          {tile.value}
                        </span>
                        <span className="text-xs font-medium text-ink-secondary mt-1.5">
                          {tile.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-surface-elevated border border-hairline p-6 flex flex-col justify-between shadow-subtle">
                  <div>
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-ink">
                        Requests in the last 7 days: {weekTotal}
                      </h2>
                      <BarChart3 className="w-4 h-4 text-ink-secondary" strokeWidth={1.75} />
                    </div>

                    <div className="flex items-center gap-4 mt-2 text-xs font-medium text-ink-secondary">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-primary" />
                        Electrical
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-ink-muted" />
                        Plumbing
                      </span>
                    </div>
                  </div>

                  <ol className="mt-6 h-32 grid grid-cols-7 gap-2">
                    {week.map((day) => (
                      <li
                        key={day.key}
                        aria-label={`${day.name}: ${day.electrical} electrical, ${day.plumbing} plumbing`}
                        title={`${day.name}: ${day.electrical} electrical, ${day.plumbing} plumbing`}
                        className="h-full flex flex-col items-center gap-1.5"
                      >
                        <span className="flex-1 w-full max-w-[22px] flex flex-col justify-end gap-0.5 border-b border-hairline">
                          {day.plumbing > 0 && (
                            <span className="block rounded-sm bg-ink-muted" style={{ height: `${(day.plumbing / weekPeak) * 100}%` }} />
                          )}
                          {day.electrical > 0 && (
                            <span className="block rounded-sm bg-primary" style={{ height: `${(day.electrical / weekPeak) * 100}%` }} />
                          )}
                        </span>
                        <span aria-hidden="true" className="text-xs text-ink-secondary">{day.letter}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="rounded-2xl bg-surface-elevated p-6 flex flex-col justify-between shadow-subtle border border-hairline">
                  <div>
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-ink">
                        All bookings
                      </h2>
                      <BarChart3 className="w-4 h-4 text-ink-secondary" strokeWidth={1.75} />
                    </div>
                    <p className="text-xs text-ink-secondary mt-1 tabular-nums">
                      <strong className="font-semibold text-ink">
                        ₹{totalBilled}
                      </strong>{' '}
                      total billed &bull; ₹{commissionDue} due
                    </p>
                  </div>

                  <div className="my-4 flex items-center justify-between gap-4">
                    <p className="text-sm text-ink-secondary">
                      {stats.completed} of {stats.total} completed
                    </p>

                    <div className="relative w-24 h-24 flex items-center justify-center shrink-0">
                      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                        <circle cx="50" cy="50" r="42" fill="none" stroke="var(--color-hairline)" strokeWidth="5" />
                        <circle
                          cx="50"
                          cy="50"
                          r="42"
                          fill="none"
                          stroke="var(--color-primary)"
                          strokeWidth="5"
                          strokeDasharray="264"
                          strokeDashoffset={264 - (264 * Math.min(completionPercentage, 100)) / 100}
                          strokeLinecap="round"
                        />
                      </svg>
                      <span className="absolute text-sm font-semibold text-ink tabular-nums">
                        {completionPercentage}%
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleExportReport}
                      aria-label="Share summary"
                      className="w-10 h-10 rounded-full bg-primary hover:bg-primary-hover text-on-primary flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={handleExportReport}
                      className="flex-1 h-10 rounded-lg border border-hairline hover:bg-surface-subtle text-xs font-medium text-ink inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <span>Download report</span>
                      <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              </section>

              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-5">
                <div className="lg:col-span-4 rounded-2xl bg-surface-elevated p-6 shadow-subtle border border-hairline">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-semibold text-ink">
                      Dispatch goals
                    </h2>
                    <div className="flex items-center gap-2 text-ink-secondary">
                      <span className="text-xs font-semibold tabular-nums">
                        {dailyGoals.filter((g) => g.done).length}/{dailyGoals.length}
                      </span>
                      <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </div>
                  </div>

                  <ul className="space-y-3">
                    {dailyGoals.map((goal) => (
                      <li key={goal.id}>
                        <button
                          type="button"
                          onClick={() => toggleGoal(goal.id)}
                          className="w-full flex items-start gap-3 text-left group cursor-pointer"
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                              goal.done
                                ? 'bg-primary text-on-primary'
                                : 'border border-hairline group-hover:border-primary'
                            }`}
                          >
                            {goal.done && <Check className="w-3 h-3" strokeWidth={2.5} />}
                          </span>
                          <span
                            className={`text-sm leading-snug transition-colors ${
                              goal.done ? 'font-medium text-ink' : 'text-ink-secondary'
                            }`}
                          >
                            {goal.text}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="lg:col-span-8 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-3.5 px-1">
                    <h2 className="text-sm font-semibold text-ink tabular-nums">
                      Bookings in process ({stats.newCount + stats.inProgress})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setAdminTab('bookings')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                    >
                      <span>Open archive</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
                    {activeProcessBookings.map((booking) => (
                      <div
                        key={booking.id}
                        className="relative rounded-2xl bg-surface-elevated p-5 shadow-subtle border border-hairline transition-colors duration-300 flex flex-col justify-between min-h-[172px]"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="w-8 h-8 rounded-xl bg-surface-subtle flex items-center justify-center text-ink">
                              {booking.serviceCategory.toLowerCase().includes('plumb') ? (
                                <Droplets className="w-4 h-4" strokeWidth={1.75} />
                              ) : (
                                <Zap className="w-4 h-4" strokeWidth={1.75} />
                              )}
                            </span>

                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenMenuId((prev) => (prev === booking.id ? null : booking.id))
                                }
                                aria-label="Booking actions"
                                className="p-1 text-ink-secondary hover:text-ink cursor-pointer"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>

                              {openMenuId === booking.id && (
                                <div className="absolute right-0 mt-1 w-36 rounded-xl bg-surface-elevated text-ink border border-hairline shadow-hover py-1.5 z-20 text-xs">
                                  {booking.assignedTechnicianId && <><button
                                    type="button"
                                    onClick={() => handleStatusChange(booking.id, 'In Progress')}
                                    className="w-full px-3 py-1.5 text-left hover:bg-surface-subtle transition-colors cursor-pointer"
                                  >
                                    Start job
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleStatusChange(booking.id, 'Completed')}
                                    className="w-full px-3 py-1.5 text-left hover:bg-surface-subtle transition-colors cursor-pointer"
                                  >
                                    Mark completed
                                  </button></>}
                                  <button
                                    type="button"
                                    onClick={() => handleStatusChange(booking.id, 'Cancelled')}
                                    className="w-full px-3 py-1.5 text-left text-ink-secondary hover:bg-surface-subtle transition-colors cursor-pointer"
                                  >
                                    Cancel request
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          <h3 className="text-sm font-semibold text-ink leading-snug mt-3.5 line-clamp-2">
                            {booking.description}
                          </h3>
                          <p className="text-xs text-ink-secondary mt-1">
                            {booking.fullName} &bull; {booking.neighborhood}
                          </p>
                        </div>

                        <div className="flex items-end justify-between mt-4">
                          <span
                            className={`text-xs tabular-nums ${
                              booking.timeSlot === SOONEST ? 'font-semibold text-ink' : 'font-medium text-ink-secondary'
                            }`}
                          >
                            {visitText(booking.preferredDate, booking.timeSlot)}
                          </span>
                          <a
                            href={`tel:${booking.phoneNumber}`}
                            aria-label={`Call ${booking.fullName}`}
                            className="w-8 h-8 rounded-xl bg-primary hover:bg-primary-hover text-on-primary flex items-center justify-center transition-colors"
                          >
                            <Phone className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </a>
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() => setAdminTab('bookings')}
                      className="rounded-2xl border-[1.5px] border-dashed border-hairline hover:border-primary hover:bg-surface-elevated min-h-[172px] flex items-center justify-center gap-2 text-sm font-medium text-ink transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" strokeWidth={1.75} />
                      <span>Manage queue</span>
                    </button>
                  </div>
                </div>
              </section>

              <section className="mt-6">
                <div className="flex items-center justify-between mb-3.5 px-1">
                  <h2 className="text-sm font-semibold text-ink">
                    Recent dispatches
                  </h2>

                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary">
                      <span>Sort by</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </span>

                    <div className="flex items-center gap-1 bg-surface-elevated p-1 rounded-lg border border-hairline">
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        aria-label="Card view"
                        className={`p-1 rounded ${
                          viewMode === 'grid' ? 'bg-primary text-on-primary' : 'text-ink-secondary'
                        } cursor-pointer`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('list')}
                        aria-label="Table view"
                        className={`p-1 rounded ${
                          viewMode === 'list' ? 'bg-primary text-on-primary' : 'text-ink-secondary'
                        } cursor-pointer`}
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {recentDispatchBookings.length === 0 ? (
                  <div className="rounded-2xl bg-surface-elevated border border-hairline p-8 text-center">
                    <p className="text-sm font-medium text-ink">No dispatches yet</p>
                    <p className="text-xs text-ink-secondary mt-1">
                      Customer service requests will appear here automatically.
                    </p>
                  </div>
                ) : viewMode === 'grid' ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {recentDispatchBookings.map((job) => {
                      const isDone = job.status === 'Completed';
                      return (
                        <div
                          key={job.id}
                          className="rounded-2xl bg-primary text-on-primary p-5 flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-3">
                              <h3 className="text-sm font-semibold text-white leading-snug">
                                {job.fullName}, {job.serviceCategory}
                              </h3>
                              <span className="w-7 h-7 rounded-full border-2 border-hairline border-t-white flex items-center justify-center text-xs font-semibold tabular-nums shrink-0">
                                {isDone ? '100' : '60'}
                              </span>
                            </div>

                            <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-on-primary">
                              <span className="w-1.5 h-1.5 rounded-full bg-surface-elevated" />
                              <span>{job.status}</span>
                            </p>
                          </div>

                          <div className="mt-4 pt-3 border-t border-hairline text-xs text-ink-secondary space-y-1">
                            <p className="flex items-center gap-1.5 truncate">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span>
                                {job.neighborhood}, <AddressText address={job.address} />
                              </span>
                            </p>
                            <p className="tabular-nums">
                              Tech: {job.assignedTechnicianName || 'Unassigned'} &bull; Quote:{' '}
                              {job.finalBillAmount ? `₹${job.finalBillAmount}` : 'Pending inspection'}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-surface-elevated border border-hairline overflow-x-auto shadow-subtle">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-hairline text-xs font-semibold text-ink-secondary">
                          <th className="py-3.5 px-5">Customer</th>
                          <th className="py-3.5 px-4">Service</th>
                          <th className="py-3.5 px-4">Area</th>
                          <th className="py-3.5 px-4">Schedule</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-5 text-right">Quote</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline text-xs">
                        {filteredBookings.map((b) => (
                          <tr key={b.id} className="hover:bg-surface-subtle transition-colors">
                            <td className="py-3.5 px-5 font-semibold text-ink">
                              {b.fullName}
                              <span className="block font-normal text-ink-secondary tabular-nums">
                                {b.phoneNumber}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-ink">{b.serviceCategory}</td>
                            <td className="py-3.5 px-4 text-ink-secondary">{b.neighborhood}</td>
                            <td className="py-3.5 px-4 text-ink-secondary tabular-nums">
                              {b.preferredDate} ({b.timeSlot})
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getMonochromeBadgeClass(
                                  b.status
                                )}`}
                              >
                                {b.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-5 text-right font-semibold text-ink tabular-nums">
                              {b.finalBillAmount ? `₹${b.finalBillAmount}` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {adminTab === 'bookings' && (
            <section className="bg-surface-elevated rounded-2xl border border-hairline shadow-subtle overflow-hidden">
              <div className="p-5 border-b border-hairline flex items-center justify-between flex-wrap gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-ink tabular-nums">
                    Booking Archive &amp; Dispatch ({filteredBookings.length})
                  </h2>
                  <p className="text-xs text-ink-secondary mt-0.5">
                    Technicians accept these themselves. The first one to accept gets the job.
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={selectedNeighborhood}
                    onChange={(e) => setSelectedNeighborhood(e.target.value)}
                    className="h-9 px-3.5 rounded-lg border border-hairline text-xs bg-surface-subtle text-ink focus:outline-none"
                  >
                    <option value="All">All areas</option>
                    {[...new Set(bookings.map((b) => b.neighborhood))].sort().map((area) => (
                      <option key={area} value={area}>{area}</option>
                    ))}
                  </select>

                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    className="h-9 px-3.5 rounded-lg border border-hairline text-xs bg-surface-subtle text-ink focus:outline-none"
                  >
                    <option value="All">All statuses</option>
                    <option value="New">New</option>
                    <option value="Contacted">Contacted</option>
                    <option value="Assigned">Assigned</option>
                    <option value="Accepted">Accepted</option>
                    <option value="In Progress">In progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>

                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="h-9 px-3.5 rounded-lg border border-hairline text-xs bg-surface-subtle text-ink focus:outline-none"
                  >
                    <option value="All">All services</option>
                    {services.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
                  </select>
                </div>
              </div>

              {filteredBookings.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-medium text-ink">No matching bookings</p>
                  <p className="text-xs text-ink-secondary mt-1">
                    Adjust your filters or search query to view records.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-hairline text-xs font-semibold text-ink-secondary">
                        <th className="py-3.5 px-5">Customer</th>
                        <th className="py-3.5 px-4">Service &amp; Issue</th>
                        <th className="py-3.5 px-4">Location</th>
                        <th className="py-3.5 px-4">Schedule</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">Technician</th>
                        <th className="py-3.5 px-5 text-right">Quote</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline text-xs">
                      {filteredBookings.map((b) => (
                        <tr key={b.id} className="hover:bg-surface-subtle transition-colors">
                          <td className="py-3.5 px-5 font-semibold text-ink">
                            {b.fullName}
                            <span className="block font-normal text-ink-secondary tabular-nums">
                              {b.phoneNumber} &bull; #{b.id}
                            </span>
                            <span className="block font-normal text-xs text-ink-secondary tabular-nums">
                              {b.customerDisplayId || b.customerId || 'Guest Booking'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-medium text-ink block">
                              {b.serviceCategory}
                            </span>
                            <span className="text-ink-secondary line-clamp-1 max-w-[180px]">
                              {b.description}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-ink-secondary">
                            <span className="font-medium text-ink block">
                              {b.neighborhood}
                            </span>
                            <span className="line-clamp-1 max-w-[160px]"><AddressText address={b.address} /></span>
                          </td>
                          <td className="py-3.5 px-4 text-ink-secondary tabular-nums">
                            {b.preferredDate}
                            <span className={`block text-xs ${b.timeSlot === SOONEST ? 'font-semibold text-ink' : 'text-ink-secondary'}`}>
                              {b.timeSlot}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <select
                              value={b.status}
                              onChange={(e) =>
                                handleStatusChange(b.id, e.target.value as BookingStatus)
                              }
                              className={`h-7 px-2.5 rounded-full border text-xs font-medium focus:outline-none cursor-pointer ${getMonochromeBadgeClass(
                                b.status
                              )}`}
                            >
                              <option value="New">New</option>
                              <option value="Contacted">Contacted</option>
                              {b.status === 'Assigned' && <option value="Assigned">Assigned</option>}
                              {b.status === 'Accepted' && <option value="Accepted">Accepted</option>}
                              <option value="In Progress">In progress</option>
                              <option value="Completed">Completed</option>
                              <option value="Cancelled">Cancelled</option>
                            </select>
                          </td>
                          <td className="py-3.5 px-4">
                            <WhoHasIt booking={b} />
                          </td>
                          <td className="py-3.5 px-5 text-right font-semibold text-ink tabular-nums">
                            {b.finalBillAmount ? `₹${b.finalBillAmount}` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {adminTab === 'technicians' && (
            <AdminTechnicians
              technicians={technicians}
              loading={isLoadingTechs}
              loadError={techsQueryError}
              onRetry={() => void handleManualRefresh()}
            />
          )}

          {adminTab === 'support' && (
            <section className="bg-surface-elevated rounded-2xl border border-hairline shadow-subtle overflow-hidden">
              <div className="p-5 border-b border-hairline flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-sm font-semibold text-ink tabular-nums">
                  Support Tickets ({filteredTickets.length})
                </h2>
                <select
                  value={ticketFilterStatus}
                  onChange={(e) => setTicketFilterStatus(e.target.value)}
                  className="h-9 px-3.5 rounded-lg border border-hairline text-xs bg-surface-subtle text-ink focus:outline-none"
                >
                  <option value="All">All status</option>
                  <option value="Open">Open</option>
                  <option value="In Review">In review</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>

              {supportQueryError ? (
                <div className="p-12 text-center text-ink text-sm">{supportQueryError}</div>
              ) : filteredTickets.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-medium text-ink">No support tickets</p>
                  <p className="text-xs text-ink-secondary mt-1">
                    Customer support requests will appear here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-hairline text-xs font-semibold text-ink-secondary">
                        <th className="py-3.5 px-5">Ticket</th>
                        <th className="py-3.5 px-4">Customer</th>
                        <th className="py-3.5 px-4">Issue</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline text-xs">
                      {filteredTickets.map((t) => (
                        <tr key={t.id} className="hover:bg-surface-subtle transition-colors">
                          <td className="py-3.5 px-5 font-semibold text-ink tabular-nums">
                            #{t.id}
                          </td>
                          <td className="py-3.5 px-4 text-ink">{t.customerName}</td>
                          <td className="py-3.5 px-4 text-ink-secondary max-w-[240px] truncate">
                            {t.issueType}: {t.description}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getMonochromeBadgeClass(
                                t.status
                              )}`}
                            >
                              {t.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            {t.status !== 'Resolved' ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateTicketStatus(t.id, 'In Review')}
                                  className="px-3 py-1 rounded-lg bg-surface-subtle hover:bg-hairline text-ink text-xs font-medium cursor-pointer"
                                >
                                  In review
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleResolveTicket(t.id)}
                                  className="px-3 py-1 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs font-medium cursor-pointer"
                                >
                                  Resolve
                                </button>
                              </div>
                            ) : (
                              <span className="text-ink-secondary">Closed</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {adminTab === 'financials' && <AdminMoney ledger={ledger} error={ledgerError} onChanged={loadLedger} />}

          {adminTab === 'settings' && (
            <>
              <Panel title="Your account" note="A new phone number or email is saved only after you confirm it.">
                <AccountSettings
                  scope="admin"
                  onSaved={(saved) =>
                    setAdminUser((prev) => prev && { ...prev, displayName: saved.fullName || prev.displayName, email: saved.email || prev.email })
                  }
                />
              </Panel>
              <AdminRates technicians={technicians} onAdd={() => setAddingService(true)} />
              <AdminInvite />
            </>
          )}

          {adminTab === 'settings' && (
            <section className="bg-surface-elevated rounded-2xl border border-hairline shadow-subtle overflow-hidden mt-5">
              <div className="p-5 border-b border-hairline">
                <h2 className="text-sm font-semibold text-ink">
                  Appearance
                </h2>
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
            </section>
          )}

        </main>
      </div>
    </div>
  );
};

export default AdminDashboard;
