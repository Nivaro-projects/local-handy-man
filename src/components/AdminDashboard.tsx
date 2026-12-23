import React, { useState, useEffect, useMemo } from 'react';
import { useTheme } from '../context/ThemeContext';
import { PageSkeleton } from './ui/Skeleton';
import {
  Phone,
  MapPin,
  Search,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  RotateCcw,
  Lock,
  Eye,
  EyeOff,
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
  CommissionConfig,
} from '../types';
import { clearCachedCustomerData } from '../services/clearCachedData';
import { bookingService } from '../services/bookingService';
import { technicianService } from '../services/technicianService';
import { supportService } from '../services/supportService';
import { authService, isSupabaseConfigured } from '../services/authService';
import { bffFetch } from '../lib/bffClient';

export interface AdminDashboardProps {
  onBackToHome?: () => void;
}

const APPLE_FONT_STYLE: React.CSSProperties = {
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif',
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
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState<boolean>(false);

  const [showCommissionModal, setShowCommissionModal] = useState<boolean>(false);
  const [commissionConfig, setCommissionConfig] = useState<CommissionConfig>(() =>
    bookingService.getCommissionConfig()
  );
  const [tempCommType, setTempCommType] = useState<'percentage' | 'fixed'>(commissionConfig.type);
  const [tempCommRate, setTempCommRate] = useState<number>(commissionConfig.rate);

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
  const [techFilterCategory, setTechFilterCategory] = useState<string>('All');
  const [techFilterStatus, setTechFilterStatus] = useState<string>('All');
  const [actionInProgressTechId, setActionInProgressTechId] = useState<string | null>(null);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketFilterStatus, setTicketFilterStatus] = useState<string>('All');
  const [supportQueryError, setSupportQueryError] = useState<string | null>(null);

  const [notification, setNotification] = useState<string | null>(null);

  const [assignSelections, setAssignSelections] = useState<Record<string, string>>({});

  const [inviteLink, setInviteLink] = useState<string>('');
  const [inviteCopied, setInviteCopied] = useState<boolean>(false);
  const [inviteLoading, setInviteLoading] = useState<boolean>(false);
  const [showSearch, setShowSearch] = useState<boolean>(false);
  const [profileName, setProfileName] = useState<string>(adminUser?.displayName || '');
  const [profilePhone, setProfilePhone] = useState<string>('');
  const [profileEmail, setProfileEmail] = useState<string>(adminUser?.email || '');
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const { theme, setTheme } = useTheme();
  useEffect(() => {
    if (adminUser) {
      setProfileName(adminUser.displayName || '');
      setProfileEmail(adminUser.email || '');
    }
  }, [adminUser?.uid]);
  const [techMgmtFilter, setTechMgmtFilter] = useState<'All' | 'Pending Approval' | 'Approved' | 'Blocked'>('All');
  const [techMgmtSearch, setTechMgmtSearch] = useState<string>('');
  const [trades, setTrades] = useState<string[]>(['Electrical Repairs', 'Plumbing Repairs']);
  const [newTrade, setNewTrade] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(5);
  const [dailyGoals, setDailyGoals] = useState([
    { id: 'g1', text: 'Confirm morning dispatch windows before 9:00 AM', done: true },
    { id: 'g2', text: 'Assign approved technicians to pending requests', done: false },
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
            (err as Error).message || 'Failed to load technician records from Supabase.'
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
    return () => {
      cancelled = true;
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
        `A secure password reset email has been dispatched to ${forgotEmail}. Open the link in your inbox to reset your credentials.`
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
      if (recoveryRole === 'technician') await authService.updateTechnicianPassword(cleanNew);
      else if (recoveryRole === 'customer') await authService.updateCustomerPassword(cleanNew);
      else if (recoveryRole === 'admin') await authService.updateAdminPassword(cleanNew);
      else {
        const result = await authService.updateRecoveryPassword(cleanNew);
        setRecoveryRole(result.role);
      }
      setRecoverySuccess(
        'Your password has been updated successfully. Please sign in with your new credentials.'
      );
      setNewPassword('');
      setConfirmPassword('');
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

  const handleAssignTechnician = async (bookingId: string) => {
    const selectedTechId = assignSelections[bookingId];
    if (!selectedTechId) {
      alert('Please select an approved technician to assign.');
      return;
    }
    const tech = technicians.find((t) => t.id === selectedTechId);
    if (!tech) return;
    try {
      await bookingService.assignTechnician(
        bookingId,
        tech.id,
        tech.fullName,
        tech.phoneNumber,
        adminUser?.uid,
        tech.displayId
      );
      setNotification(`Job ${bookingId} assigned to ${tech.fullName}.`);
    } catch (err: unknown) {
      setNotification(`Not saved: ${(err as Error).message || `Could not assign job ${bookingId}.`}`);
    }
    setTimeout(() => setNotification(null), 5000);
  };

  const handleApproveTechnician = async (techId: string) => {
    setActionInProgressTechId(techId);
    try {
      const updated = await technicianService.updateTechnicianStatus(techId, 'Approved');
      if (updated) {
        setNotification(`Technician ${updated.fullName} approved.`);
        setTimeout(() => setNotification(null), 4000);
      }
    } catch (err: unknown) {
      alert((err as Error).message || 'Failed to approve technician application.');
    } finally {
      setActionInProgressTechId(null);
    }
  };

  const handleRejectTechnician = async (techId: string) => {
    const reason = prompt(
      'Enter rejection reason (optional):',
      'Application details could not be verified.'
    );
    if (reason !== null) {
      setActionInProgressTechId(techId);
      try {
        const updated = await technicianService.updateTechnicianStatus(
          techId,
          'Rejected',
          reason.trim() || undefined
        );
        if (updated) {
          setNotification(`Technician ${updated.fullName} marked as Rejected.`);
          setTimeout(() => setNotification(null), 4000);
        }
      } catch (err: unknown) {
        alert((err as Error).message || 'Failed to reject technician application.');
      } finally {
        setActionInProgressTechId(null);
      }
    }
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

  const handleMarkCommissionCollected = (commissionId: string) => {
    try {
      bookingService.markCommissionCollected(adminUser?.uid || 'ADMIN', commissionId);
      setNotification(`Commission record #${commissionId} marked as Collected.`);
      setTimeout(() => setNotification(null), 4000);
    } catch (err: unknown) {
      alert((err as Error).message || 'Failed to update commission settlement.');
    }
  };

  const handleSaveCommissionConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (tempCommRate <= 0) {
      alert('Commission rate must be greater than zero.');
      return;
    }
    try {
      const updated = bookingService.updateCommissionConfig(adminUser?.uid || 'ADMIN', {
        type: tempCommType,
        rate: tempCommRate,
      });
      setCommissionConfig(updated);
      setShowCommissionModal(false);
      setNotification(
        `Commission policy updated: ${
          updated.type === 'percentage' ? `${updated.rate}%` : `₹${updated.rate}`
        }.`
      );
      setTimeout(() => setNotification(null), 4000);
    } catch (err: unknown) {
      alert((err as Error).message || 'Failed to update commission settings.');
    }
  };

  const handleManualRefresh = async () => {
    setBookings(bookingService.getAllSessionBookings());
    setCommissionConfig(bookingService.getCommissionConfig());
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
        (err as Error).message || 'Failed to refresh technicians from Supabase.'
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

  const handleResetToZero = () => {
    bookingService.resetToZero();
    technicianService.resetToZero();
    supportService.resetToZero();
    setNotification('All session records reset to 0.');
    setTimeout(() => setNotification(null), 3000);
  };

  const handleGenerateInvite = async () => {
    setInviteLoading(true);
    try {
      const res = await bffFetch<{ url?: string; token?: string }>('/admin/invite-generate', { method: 'POST' });
      const link = res.url || (res.token ? `${window.location.origin}/accept-invite?token=${res.token}` : '');
      setInviteLink(link);
      setInviteCopied(false);
    } catch (err) {
      console.error(err);
      setNotification(err instanceof Error ? err.message : 'Failed to generate invite link.');
      setTimeout(() => setNotification(null), 4000);
    } finally {
      setInviteLoading(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 2000);
    } catch {
      setNotification('Could not copy link.');
      setTimeout(() => setNotification(null), 3000);
    }
  };

  const handleTechApprove = async (id: string) => {
    try {
      await bffFetch('/admin/technician-approve', { method: 'POST', body: { id } });
      setNotification('Technician approved.');
      setTimeout(() => setNotification(null), 3000);
    } catch (err) {
      setNotification(err instanceof Error ? err.message : 'Failed to approve technician.');
      setTimeout(() => setNotification(null), 4000);
    }
  };

  const handleTechBlock = async (id: string) => {
    try {
      await bffFetch('/admin/technician-block', { method: 'POST', body: { id } });
      setNotification('Technician blocked.');
      setTimeout(() => setNotification(null), 3000);
    } catch (err) {
      setNotification(err instanceof Error ? err.message : 'Failed to block technician.');
      setTimeout(() => setNotification(null), 4000);
    }
  };

  const handleTechRemove = async (id: string) => {
    if (!window.confirm('Are you sure you want to permanently remove this technician?')) return;
    try {
      await bffFetch('/admin/technician-remove', { method: 'DELETE', body: { id } });
      setNotification('Technician removed.');
      setTimeout(() => setNotification(null), 3000);
    } catch (err) {
      setNotification(err instanceof Error ? err.message : 'Failed to remove technician.');
      setTimeout(() => setNotification(null), 4000);
    }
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
  const allCommissions = bookingService.getAllCommissions();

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
  const approvedTechs = technicians.filter((t) => t.status === 'Approved');
  const rejectedTechs = technicians.filter((t) => t.status === 'Rejected');
  const totalTechsCount = technicians.length;

  const filteredTechnicians = technicians.filter((t) => {
    if (techFilterCategory !== 'All' && t.serviceCategory !== techFilterCategory) return false;
    if (techFilterStatus !== 'All' && t.status !== techFilterStatus) return false;
    return true;
  });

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
        return 'bg-[#1C1C1E] text-white border-[#1C1C1E]';
      case 'In Progress':
      case 'Assigned':
      case 'Accepted':
      case 'In Review':
        return 'bg-[#F2F2F4] text-[#1D1D1F] border-black/[0.08]';
      case 'Cancelled':
      case 'Rejected':
        return 'bg-[#F5F5F7] text-[#86868B] border-black/[0.06] line-through';
      default:
        return 'bg-white text-[#1D1D1F] border-black/[0.12]';
    }
  };

  if (isRecoveryMode) {
    return (
      <div
        className="auth-screen min-h-screen bg-[#E8E8ED] text-[#1D1D1F] flex items-center justify-center p-4 sm:p-6 antialiased"
        style={APPLE_FONT_STYLE}
      >
        <div className="w-full max-w-md bg-white/80 backdrop-blur-2xl rounded-[28px] border border-white/80 shadow-[0_24px_70px_rgba(0,0,0,0.08)] p-7 sm:p-10 space-y-6">
          <div className="text-center space-y-2">
            <div className="h-12 px-4 py-2 rounded-2xl nv-logo-plate flex items-center justify-center mx-auto w-fit">
              <img
                src="/brand/nivaro-logo-horizontal.png"
                alt="Nivaro"
                className="h-7 w-auto object-contain"
                width={643}
                height={160}
              />
            </div>
            <h2 className="text-2xl font-semibold text-[#1D1D1F] mt-2 tracking-[-0.03em]">
              {recoveryRole === 'technician'
                ? 'Reset Technician Password'
                : recoveryRole === 'customer'
                ? 'Reset Customer Password'
                : 'Reset Admin Password'}
            </h2>
            <p className="text-xs text-[#86868B]">
              Set a new password for your account
            </p>
          </div>

          {recoveryError && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-[#F5F5F7] border border-black/[0.08] text-[#1D1D1F] text-xs font-medium flex items-start gap-2.5"
            >
              <ShieldAlert className="w-4 h-4 text-[#1D1D1F] shrink-0 mt-0.5" />
              <span>{recoveryError}</span>
            </div>
          )}

          {recoverySuccess ? (
            <div className="space-y-4">
              <div
                role="status"
                className="p-3.5 rounded-2xl bg-[#F5F5F7] border border-black/[0.08] text-[#1D1D1F] text-xs font-medium flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 text-[#1D1D1F] shrink-0 mt-0.5" />
                <span className="leading-relaxed">{recoverySuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsRecoveryMode(false);
                  setRecoverySuccess(null);
                }}
                className="w-full py-3 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white font-medium text-sm transition-colors cursor-pointer"
              >
                Proceed to Sign In
              </button>
            </div>
          ) : (
            <form onSubmit={handleResetPasswordSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="new-password"
                  className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] mb-1.5"
                >
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (recoveryError) setRecoveryError(null);
                    }}
                    placeholder="Minimum 6 characters"
                    required
                    autoComplete="new-password"
                    className="w-full px-4 py-3 pr-11 rounded-2xl border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#1C1C1E] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] mb-1.5"
                >
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    id="confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (recoveryError) setRecoveryError(null);
                    }}
                    placeholder="Re-enter password"
                    required
                    autoComplete="new-password"
                    className="w-full px-4 py-3 pr-11 rounded-2xl border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#1C1C1E] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isUpdatingPassword}
                className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white font-medium text-sm transition-colors cursor-pointer min-h-[46px] disabled:opacity-50"
              >
                {isUpdatingPassword ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Updating Password...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>Reset Password</span>
                  </>
                )}
              </button>
            </form>
          )}

          <div className="pt-2 text-center border-t border-black/[0.06]">
            <button
              type="button"
              onClick={() => {
                setIsRecoveryMode(false);
                setRecoveryError(null);
                setRecoverySuccess(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] transition-colors cursor-pointer py-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Admin Sign In</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!adminUser) {
    return (
      <div
        className="auth-screen min-h-screen bg-[#E8E8ED] text-[#1D1D1F] flex items-center justify-center p-4 sm:p-6 antialiased"
        style={APPLE_FONT_STYLE}
      >
        <div className="w-full max-w-md bg-white/80 backdrop-blur-2xl rounded-[28px] border border-white/80 shadow-[0_24px_70px_rgba(0,0,0,0.08)] p-7 sm:p-10 space-y-6">
          <div className="text-center space-y-2">
            <div className="h-12 px-4 py-2 rounded-2xl nv-logo-plate flex items-center justify-center mx-auto w-fit">
              <img
                src="/brand/nivaro-logo-horizontal.png"
                alt="Nivaro"
                className="h-7 w-auto object-contain"
                width={643}
                height={160}
              />
            </div>
            <h2 className="text-2xl font-semibold text-[#1D1D1F] mt-2 tracking-[-0.03em]">
              Admin Sign In
            </h2>
            <p className="text-xs text-[#86868B]">Authorized Operations &amp; Dispatch Console</p>
          </div>

          {notification && (
            <div
              role="status"
              className="p-3.5 rounded-2xl bg-[#F5F5F7] border border-black/[0.08] text-[#1D1D1F] text-xs font-medium flex items-center gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-[#1D1D1F] shrink-0" />
              <span>{notification}</span>
            </div>
          )}

          {loginError && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-[#F5F5F7] border border-black/[0.08] text-[#1D1D1F] text-xs font-medium flex items-center gap-2.5"
            >
              <ShieldAlert className="w-4 h-4 text-[#1D1D1F] shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          {!isSupabaseConfigured() && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-[#F5F5F7] border border-black/[0.08] text-[#6E6E73] text-xs font-medium flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Administrator sign-in is temporarily unavailable.</span>
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="admin-email"
                className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] mb-1.5"
              >
                Administrator Email
              </label>
              <input
                id="admin-email"
                type="email"
                value={adminEmail}
                onChange={(e) => {
                  setAdminEmail(e.target.value);
                  if (loginError) setLoginError(null);
                }}
                placeholder="admin@nivaro.in"
                required
                autoComplete="username"
                className="w-full px-4 py-3 rounded-2xl border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#1C1C1E] transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  placeholder="Enter administrator password"
                  required
                  autoComplete="current-password"
                  className="w-full px-4 py-3 pr-11 rounded-2xl border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#1C1C1E] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="flex justify-end mt-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotModal(true);
                    setForgotEmail(adminEmail || '');
                    setForgotSuccess(null);
                    setForgotError(null);
                  }}
                  className="text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] transition-colors cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoadingAuth || !isSupabaseConfigured()}
              className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white font-medium text-sm transition-colors cursor-pointer min-h-[46px] disabled:opacity-50"
            >
              {isLoadingAuth ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Sign In to Dispatch Console</span>
                </>
              )}
            </button>
          </form>

          <div className="pt-2 text-center border-t border-black/[0.06]">
            <button
              type="button"
              onClick={handleNavigateToHome}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] transition-colors cursor-pointer py-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Public Website</span>
            </button>
          </div>
        </div>

        {showForgotModal && (
          <div className="fixed inset-0 bg-black/35 backdrop-blur-sm z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
            <div className="bg-white rounded-[24px] border border-black/[0.06] max-w-md w-full p-6 sm:p-8 space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.14)]">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#F5F5F7] flex items-center justify-center">
                    <KeyRound className="w-5 h-5 text-[#1D1D1F]" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#1D1D1F] tracking-[-0.01em]">
                      Reset Admin Password
                    </h3>
                    <p className="text-xs text-[#86868B]">Administrator Credential Recovery</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="p-1.5 rounded-full text-[#86868B] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {forgotError && (
                <div
                  role="alert"
                  className="p-3 rounded-2xl bg-[#F5F5F7] border border-black/[0.08] text-[#1D1D1F] text-xs font-medium flex items-center gap-2"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{forgotError}</span>
                </div>
              )}

              {forgotSuccess ? (
                <div className="space-y-4">
                  <div
                    role="status"
                    className="p-3.5 rounded-2xl bg-[#F5F5F7] border border-black/[0.08] text-[#1D1D1F] text-xs font-medium flex items-start gap-2.5"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{forgotSuccess}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="w-full py-2.5 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white font-medium text-xs sm:text-sm cursor-pointer"
                  >
                    Return to Sign In
                  </button>
                </div>
              ) : (
                <form onSubmit={handleForgotSubmit} className="space-y-4" noValidate>
                  <p className="text-xs text-[#86868B] leading-relaxed">
                    Enter your registered administrator email address. A password reset link will
                    be sent directly to your inbox.
                  </p>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] mb-1.5">
                      Registered Admin Email
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="admin@nivaro.in"
                        required
                        className="w-full px-4 py-3 pl-10 rounded-2xl border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#1C1C1E]"
                      />
                      <Mail className="w-4 h-4 text-[#86868B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowForgotModal(false)}
                      className="px-4 py-2.5 rounded-full bg-white border border-black/[0.08] hover:bg-[#F5F5F7] text-[#1D1D1F] font-medium text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isLoadingForgot}
                      className="px-5 py-2.5 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white font-medium text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isLoadingForgot ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Sending...</span>
                        </>
                      ) : (
                        <span>Send Reset Link</span>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  return (
    <div
      className="min-h-screen bg-gradient-to-br from-[#DCDCE0] via-[#EAEAEF] to-[#D6D6DC] text-[#1D1D1F] p-3 sm:p-6 lg:p-8 antialiased selection:bg-[#1C1C1E] selection:text-white"
      style={APPLE_FONT_STYLE}
    >
      {adminUser?.isDemo && (
        <div className="max-w-[1440px] mx-auto bg-[#1C1C1E] text-white text-xs font-medium px-4 py-2.5 text-center rounded-full mb-4 shadow-sm">
          Local Sandbox Mode — Production database records are isolated.
        </div>
      )}

      <div className="max-w-[1440px] mx-auto rounded-[34px] bg-white/50 backdrop-blur-2xl saturate-150 border border-white/80 shadow-[0_32px_80px_rgba(0,0,0,0.08)] p-4 sm:p-6 lg:p-7 flex flex-col lg:flex-row gap-6">
        <aside className="w-full lg:w-64 shrink-0 bg-white rounded-[26px] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.03)] border border-black/[0.04] flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 px-2 mb-7">
              <div className="h-9 px-1.5 rounded-xl nv-logo-plate flex items-center justify-center shrink-0">
                <img
                  src="/brand/nivaro-icon.png"
                  alt=""
                  className="h-6 w-auto object-contain"
                  width={192}
                  height={192}
                />
              </div>
              <div>
                <span className="block text-[16px] font-semibold tracking-[-0.02em] text-[#1D1D1F] leading-none">
                  Nivaro
                </span>
                <span className="block text-[11px] text-[#86868B] mt-1">Dispatch Desk</span>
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
                    onClick={() =>
                      setAdminTab(
                        item.id as 'overview' | 'bookings' | 'technicians' | 'support' | 'financials' | 'settings'
                      )
                    }
                    className={`w-full flex items-center justify-between px-4 py-2.5 rounded-full text-[13px] font-medium transition-all duration-200 cursor-pointer ${
                      isActive
                        ? 'bg-[#1C1C1E] text-white shadow-[0_4px_12px_rgba(0,0,0,0.12)]'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    {item.count !== undefined && (
                      <span
                        className={`text-[11px] tabular-nums px-2 py-0.5 rounded-full ${
                          isActive ? 'bg-white/15 text-white' : 'bg-[#F5F5F7] text-[#6E6E73]'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="mt-7 pt-5 border-t border-black/[0.05]">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#86868B] mb-2">
                Trades
              </p>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedCategory((prev) =>
                      prev === 'Electrical Repairs' ? 'All' : 'Electrical Repairs'
                    )
                  }
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium transition-colors cursor-pointer ${
                    selectedCategory === 'Electrical Repairs'
                      ? 'bg-[#F5F5F7] text-[#1D1D1F]'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Zap className="w-3.5 h-3.5 text-[#1D1D1F]" strokeWidth={1.75} />
                    <span>Electrical</span>
                  </span>
                  {selectedCategory === 'Electrical Repairs' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1C1C1E]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSelectedCategory((prev) =>
                      prev === 'Plumbing Repairs' ? 'All' : 'Plumbing Repairs'
                    )
                  }
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium transition-colors cursor-pointer ${
                    selectedCategory === 'Plumbing Repairs'
                      ? 'bg-[#F5F5F7] text-[#1D1D1F]'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Droplets className="w-3.5 h-3.5 text-[#1D1D1F]" strokeWidth={1.75} />
                    <span>Plumbing</span>
                  </span>
                  {selectedCategory === 'Plumbing Repairs' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1C1C1E]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedCategory('All')}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12px] font-medium text-[#86868B] hover:text-[#1D1D1F] transition-colors cursor-pointer"
                >
                  <span className="w-4 h-4 rounded-full border border-dashed border-[#86868B] flex items-center justify-center">
                    <Plus className="w-2.5 h-2.5" />
                  </span>
                  <span>Reset trade filter</span>
                </button>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-black/[0.05]">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#86868B] mb-2">
                Service Zones
              </p>
              <ul className="space-y-1.5 px-3 text-[12px] font-medium text-[#1D1D1F]">
                <li className="flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-[#1C1C1E]" />
                  <span>Paparajuthota &amp; Perala</span>
                </li>
                <li className="flex items-center gap-2.5 text-[#6E6E73]">
                  <span className="w-2 h-2 rounded-full bg-[#A1A1A6]" />
                  <span>Kothapeta &amp; Srinivas Colony</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-black/[0.05] space-y-1">
            <button
              type="button"
              onClick={handleNavigateToHome}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
              <span>Public Website</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTempCommType(commissionConfig.type);
                setTempCommRate(commissionConfig.rate);
                setShowCommissionModal(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" strokeWidth={1.75} />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        <main className="flex-1 min-w-0 flex flex-col">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] text-[#1D1D1F] leading-tight">
                Hi, {adminUser.displayName || 'Admin'}!
              </h1>
              <p className="text-xs text-[#86868B] mt-0.5 tabular-nums">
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
                  className="h-10 px-4 rounded-full bg-white border border-black/[0.08] text-xs text-[#1D1D1F] placeholder-[#86868B] focus:outline-none focus:border-[#1C1C1E] w-56 transition-all"
                  autoFocus
                />
              )}

              <button
                type="button"
                onClick={() => {
                  setTempCommType(commissionConfig.type);
                  setTempCommRate(commissionConfig.rate);
                  setShowCommissionModal(true);
                }}
                className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white text-xs font-medium shadow-[0_4px_14px_rgba(0,0,0,0.12)] transition-all cursor-pointer tabular-nums"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                <span>
                  Policy (
                  {commissionConfig.type === 'percentage'
                    ? `${commissionConfig.rate}%`
                    : `₹${commissionConfig.rate}`}
                  )
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowSearch((prev) => !prev)}
                aria-label="Search records"
                className="w-10 h-10 rounded-full bg-white hover:bg-[#F5F5F7] border border-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-center text-[#1D1D1F] transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={handleManualRefresh}
                aria-label="Refresh records"
                title="Refresh from Supabase"
                className="w-10 h-10 rounded-full bg-white hover:bg-[#F5F5F7] border border-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-center text-[#1D1D1F] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAdminTab('bookings')}
                  aria-label="Pending notifications"
                  className="w-10 h-10 rounded-full bg-white hover:bg-[#F5F5F7] border border-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-center text-[#1D1D1F] transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4" strokeWidth={1.75} />
                </button>
                {stats.newCount > 0 && (
                  <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#1C1C1E] ring-2 ring-white" />
                )}
              </div>

              <button
                type="button"
                onClick={handleResetToZero}
                title="Reset session data to 0"
                aria-label="Reset session data"
                className="w-10 h-10 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </header>

          {notification && (
            <div
              role="status"
              className="p-3.5 rounded-2xl bg-white/90 border border-black/[0.08] text-[#1D1D1F] text-xs font-medium flex items-center justify-between gap-2.5 mb-5 shadow-sm"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1D1D1F] shrink-0" />
                <span>{notification}</span>
              </span>
              <button
                type="button"
                onClick={() => setNotification(null)}
                className="text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {adminTab === 'overview' && (
            <>
              <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="rounded-[24px] bg-[#1C1C1E] text-white p-6 flex flex-col justify-between shadow-[0_12px_32px_rgba(0,0,0,0.12)]">
                  <div>
                    <div className="flex items-center justify-between">
                      <h2 className="text-[15px] font-medium tracking-[-0.01em] text-white">
                        Overall Information
                      </h2>
                      <div className="flex items-center gap-2 text-[#98989D]">
                        <button
                          type="button"
                          onClick={handleExportReport}
                          aria-label="Export report"
                          className="hover:text-white transition-colors cursor-pointer"
                        >
                          <Share2 className="w-4 h-4" strokeWidth={1.75} />
                        </button>
                        <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} />
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-4">
                      <div className="flex items-baseline gap-3">
                        <span className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] tabular-nums">
                          {stats.completed}
                        </span>
                        <span className="text-[11px] text-[#98989D] leading-tight">
                          Jobs done
                          <br />
                          for all time
                        </span>
                      </div>

                      <div className="w-px h-9 bg-white/15" aria-hidden="true" />

                      <div className="flex items-baseline gap-3">
                        <span className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] tabular-nums">
                          {cancelledCount}
                        </span>
                        <span className="text-[11px] text-[#98989D] leading-tight">
                          Requests
                          <br />
                          stopped
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 h-1.5 w-full bg-white/15 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-white rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(completionPercentage, 10)}%` }}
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
                        className="rounded-[18px] bg-[#F2F2F4] text-[#1D1D1F] p-3.5 text-center flex flex-col items-center justify-center"
                      >
                        <span className="w-5 h-5 rounded-full border border-[#1D1D1F]/20 flex items-center justify-center mb-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#1C1C1E]" />
                        </span>
                        <span className="text-xl font-semibold tracking-[-0.02em] tabular-nums leading-none">
                          {tile.value}
                        </span>
                        <span className="text-[10px] font-medium text-[#86868B] mt-1.5">
                          {tile.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-[24px] bg-white/60 backdrop-blur-xl border border-white/80 p-6 flex flex-col justify-between shadow-[0_4px_24px_rgba(0,0,0,0.02)]">
                  <div>
                    <div className="flex items-center justify-between">
                      <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                        Weekly progress
                      </h2>
                      <BarChart3 className="w-4 h-4 text-[#86868B]" strokeWidth={1.75} />
                    </div>

                    <div className="flex items-center gap-4 mt-2 text-[11px] font-medium text-[#6E6E73]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#1C1C1E]" />
                        Electrical
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#A1A1A6]" />
                        Plumbing
                      </span>
                    </div>
                  </div>

                  <div className="relative my-4 h-28 w-full">
                    <div className="absolute right-8 top-0 bg-[#1C1C1E] text-white text-[10px] font-semibold px-2 py-0.5 rounded-md tabular-nums">
                      +24%
                    </div>
                    <svg viewBox="0 0 280 90" className="w-full h-full overflow-visible">
                      <path
                        d="M 5 65 Q 45 35, 85 45 T 165 55 T 235 22 T 275 42"
                        fill="none"
                        stroke="#1C1C1E"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 5 55 Q 50 75, 95 55 T 175 40 T 240 60 T 275 48"
                        fill="none"
                        stroke="#A1A1A6"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <circle cx="235" cy="22" r="3.5" fill="#1C1C1E" />
                    </svg>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    {days.map((day, idx) => {
                      const active = selectedDayIndex === idx;
                      return (
                        <button
                          key={`${day}-${idx}`}
                          type="button"
                          onClick={() => setSelectedDayIndex(idx)}
                          className={`w-7 h-7 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                            active
                              ? 'bg-[#1C1C1E] text-white'
                              : 'text-[#86868B] hover:text-[#1D1D1F]'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-[24px] bg-white p-6 flex flex-col justify-between shadow-[0_4px_24px_rgba(0,0,0,0.03)] border border-black/[0.04]">
                  <div>
                    <div className="flex items-center justify-between">
                      <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                        Month progress
                      </h2>
                      <BarChart3 className="w-4 h-4 text-[#86868B]" strokeWidth={1.75} />
                    </div>
                    <p className="text-[11px] text-[#86868B] mt-1 tabular-nums">
                      <strong className="font-semibold text-[#1D1D1F]">
                        ₹{stats.totalCustomerBills}
                      </strong>{' '}
                      total billed &bull; ₹{stats.commissionDue} due
                    </p>
                  </div>

                  <div className="my-4 flex items-center justify-between gap-4">
                    <ul className="space-y-2.5 text-[12px] font-medium text-[#6E6E73]">
                      <li className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#1C1C1E]" />
                        <span>Electrical</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#6E6E73]" />
                        <span>Plumbing</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#D2D2D7]" />
                        <span>Completed</span>
                      </li>
                    </ul>

                    <div className="relative w-24 h-24 flex items-center justify-center shrink-0">
                      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                        <circle cx="50" cy="50" r="42" fill="none" stroke="#F2F2F4" strokeWidth="5" />
                        <circle
                          cx="50"
                          cy="50"
                          r="42"
                          fill="none"
                          stroke="#1C1C1E"
                          strokeWidth="5"
                          strokeDasharray="264"
                          strokeDashoffset={264 - (264 * Math.min(completionPercentage || 78, 100)) / 100}
                          strokeLinecap="round"
                        />
                        <circle cx="50" cy="50" r="33" fill="none" stroke="#F2F2F4" strokeWidth="4.5" />
                        <circle
                          cx="50"
                          cy="50"
                          r="33"
                          fill="none"
                          stroke="#86868B"
                          strokeWidth="4.5"
                          strokeDasharray="207"
                          strokeDashoffset="68"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span className="absolute text-sm font-semibold text-[#1D1D1F] tabular-nums">
                        {completionPercentage || 100}%
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleExportReport}
                      aria-label="Share summary"
                      className="w-10 h-10 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={handleExportReport}
                      className="flex-1 h-10 rounded-full border border-[#D2D2D7] hover:bg-[#F5F5F7] text-xs font-medium text-[#1D1D1F] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <span>Download Report</span>
                      <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              </section>

              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-5">
                <div className="lg:col-span-4 rounded-[24px] bg-white p-6 shadow-[0_4px_24px_rgba(0,0,0,0.03)] border border-black/[0.04]">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                      Dispatch goals:
                    </h2>
                    <div className="flex items-center gap-2 text-[#86868B]">
                      <span className="text-[11px] font-semibold tabular-nums">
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
                            className={`mt-0.5 w-4 h-4 rounded-[5px] flex items-center justify-center shrink-0 transition-colors ${
                              goal.done
                                ? 'bg-[#1C1C1E] text-white'
                                : 'border border-[#C7C7CC] group-hover:border-[#1C1C1E]'
                            }`}
                          >
                            {goal.done && <Check className="w-3 h-3" strokeWidth={2.5} />}
                          </span>
                          <span
                            className={`text-[13px] leading-snug transition-colors ${
                              goal.done ? 'font-medium text-[#1D1D1F]' : 'text-[#86868B]'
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
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F] tabular-nums">
                      Bookings in process ({stats.newCount + stats.inProgress})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setAdminTab('bookings')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] transition-colors cursor-pointer"
                    >
                      <span>Open archive</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
                    {activeProcessBookings.map((booking) => (
                      <div
                        key={booking.id}
                        className="relative rounded-[22px] bg-white p-5 shadow-[0_4px_20px_rgba(0,0,0,0.03)] border border-black/[0.04] hover:-translate-y-0.5 transition-all duration-300 flex flex-col justify-between min-h-[172px]"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="w-8 h-8 rounded-xl bg-[#F5F5F7] flex items-center justify-center text-[#1D1D1F]">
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
                                className="p-1 text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>

                              {openMenuId === booking.id && (
                                <div className="absolute right-0 mt-1 w-36 rounded-xl bg-[#1C1C1E] text-white py-1.5 shadow-xl z-20 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => handleStatusChange(booking.id, 'In Progress')}
                                    className="w-full px-3 py-1.5 text-left hover:bg-white/10 transition-colors cursor-pointer"
                                  >
                                    Start Job
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleStatusChange(booking.id, 'Completed')}
                                    className="w-full px-3 py-1.5 text-left hover:bg-white/10 transition-colors cursor-pointer"
                                  >
                                    Mark Completed
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleStatusChange(booking.id, 'Cancelled')}
                                    className="w-full px-3 py-1.5 text-left text-[#98989D] hover:bg-white/10 transition-colors cursor-pointer"
                                  >
                                    Cancel Request
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          <h3 className="text-[14px] font-semibold text-[#1D1D1F] leading-snug mt-3.5 line-clamp-2">
                            {booking.description}
                          </h3>
                          <p className="text-[11px] text-[#86868B] mt-1">
                            {booking.fullName} &bull; {booking.neighborhood}
                          </p>
                        </div>

                        <div className="flex items-end justify-between mt-4">
                          <span className="text-[11px] font-medium text-[#86868B] tabular-nums">
                            {booking.preferredDate}
                          </span>
                          <a
                            href={`tel:${booking.phoneNumber}`}
                            aria-label={`Call ${booking.fullName}`}
                            className="w-8 h-8 rounded-xl bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white flex items-center justify-center transition-colors"
                          >
                            <Phone className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </a>
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() => setAdminTab('bookings')}
                      className="rounded-[22px] border-[1.5px] border-dashed border-[#AEAEB2] hover:border-[#1C1C1E] hover:bg-white/50 min-h-[172px] flex items-center justify-center gap-2 text-[13px] font-medium text-[#1D1D1F] transition-all cursor-pointer"
                    >
                      <Plus className="w-4 h-4" strokeWidth={1.75} />
                      <span>Manage queue</span>
                    </button>
                  </div>
                </div>
              </section>

              <section className="mt-6">
                <div className="flex items-center justify-between mb-3.5 px-1">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                    Recent Dispatches
                  </h2>

                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6E6E73]">
                      <span>Sort by</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </span>

                    <div className="flex items-center gap-1 bg-white/80 p-1 rounded-lg border border-black/[0.06]">
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        aria-label="Card view"
                        className={`p-1 rounded ${
                          viewMode === 'grid' ? 'bg-[#1C1C1E] text-white' : 'text-[#86868B]'
                        } cursor-pointer`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('list')}
                        aria-label="Table view"
                        className={`p-1 rounded ${
                          viewMode === 'list' ? 'bg-[#1C1C1E] text-white' : 'text-[#86868B]'
                        } cursor-pointer`}
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {recentDispatchBookings.length === 0 ? (
                  <div className="rounded-[24px] bg-white/70 border border-black/[0.05] p-8 text-center">
                    <p className="text-sm font-medium text-[#1D1D1F]">No dispatches yet</p>
                    <p className="text-xs text-[#86868B] mt-1">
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
                          className="rounded-[24px] bg-[#1C1C1E] text-white p-5 flex flex-col justify-between shadow-[0_10px_28px_rgba(0,0,0,0.1)]"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-3">
                              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-white leading-snug">
                                {job.fullName} &mdash; {job.serviceCategory}
                              </h3>
                              <span className="w-7 h-7 rounded-full border-2 border-white/25 border-t-white flex items-center justify-center text-[9px] font-semibold tabular-nums shrink-0">
                                {isDone ? '100' : '60'}
                              </span>
                            </div>

                            <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-[#D1D1D6]">
                              <span className="w-1.5 h-1.5 rounded-full bg-white" />
                              <span>{job.status}</span>
                            </p>
                          </div>

                          <div className="mt-4 pt-3 border-t border-white/10 text-[11px] text-[#98989D] space-y-1">
                            <p className="flex items-center gap-1.5 truncate">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span>
                                {job.neighborhood} &bull; {job.address}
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
                  <div className="rounded-[24px] bg-white border border-black/[0.05] overflow-x-auto shadow-[0_4px_24px_rgba(0,0,0,0.03)]">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-black/[0.06] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B]">
                          <th className="py-3.5 px-5">Customer</th>
                          <th className="py-3.5 px-4">Service</th>
                          <th className="py-3.5 px-4">Area</th>
                          <th className="py-3.5 px-4">Schedule</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-5 text-right">Quote</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.05] text-xs">
                        {filteredBookings.map((b) => (
                          <tr key={b.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                            <td className="py-3.5 px-5 font-semibold text-[#1D1D1F]">
                              {b.fullName}
                              <span className="block font-normal text-[#86868B] tabular-nums">
                                {b.phoneNumber}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-[#1D1D1F]">{b.serviceCategory}</td>
                            <td className="py-3.5 px-4 text-[#6E6E73]">{b.neighborhood}</td>
                            <td className="py-3.5 px-4 text-[#6E6E73] tabular-nums">
                              {b.preferredDate} ({b.timeSlot})
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${getMonochromeBadgeClass(
                                  b.status
                                )}`}
                              >
                                {b.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-5 text-right font-semibold text-[#1D1D1F] tabular-nums">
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
            <section className="bg-white rounded-[24px] border border-black/[0.05] shadow-[0_4px_24px_rgba(0,0,0,0.03)] overflow-hidden">
              <div className="p-5 border-b border-black/[0.06] flex items-center justify-between flex-wrap gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F] tabular-nums">
                    Booking Archive &amp; Dispatch ({filteredBookings.length})
                  </h2>
                  <p className="text-xs text-[#86868B] mt-0.5">
                    Assign verified technicians and update job statuses
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={selectedNeighborhood}
                    onChange={(e) => setSelectedNeighborhood(e.target.value)}
                    className="h-9 px-3.5 rounded-full border border-black/[0.08] text-xs bg-[#F5F5F7] text-[#1D1D1F] focus:outline-none"
                  >
                    <option value="All">All Neighborhoods</option>
                    <option value="Paparajuthota">Paparajuthota</option>
                    <option value="Perala">Perala</option>
                    <option value="Kothapeta">Kothapeta</option>
                    <option value="Srinivas Colony">Srinivas Colony</option>
                  </select>

                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    className="h-9 px-3.5 rounded-full border border-black/[0.08] text-xs bg-[#F5F5F7] text-[#1D1D1F] focus:outline-none"
                  >
                    <option value="All">All Statuses</option>
                    <option value="New">New</option>
                    <option value="Contacted">Contacted</option>
                    <option value="Assigned">Assigned</option>
                    <option value="Accepted">Accepted</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>

                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="h-9 px-3.5 rounded-full border border-black/[0.08] text-xs bg-[#F5F5F7] text-[#1D1D1F] focus:outline-none"
                  >
                    <option value="All">All Trades</option>
                    <option value="Electrical Repairs">Electrical</option>
                    <option value="Plumbing Repairs">Plumbing</option>
                  </select>
                </div>
              </div>

              {filteredBookings.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-medium text-[#1D1D1F]">No matching bookings</p>
                  <p className="text-xs text-[#86868B] mt-1">
                    Adjust your filters or search query to view records.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-black/[0.06] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B]">
                        <th className="py-3.5 px-5">Customer</th>
                        <th className="py-3.5 px-4">Service &amp; Issue</th>
                        <th className="py-3.5 px-4">Location</th>
                        <th className="py-3.5 px-4">Schedule</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">Assign Technician</th>
                        <th className="py-3.5 px-5 text-right">Quote</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05] text-xs">
                      {filteredBookings.map((b) => (
                        <tr key={b.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                          <td className="py-3.5 px-5 font-semibold text-[#1D1D1F]">
                            {b.fullName}
                            <span className="block font-normal text-[#86868B] tabular-nums">
                              {b.phoneNumber} &bull; #{b.id}
                            </span>
                            <span className="block font-normal text-[11px] text-[#6E6E73] tabular-nums">
                              {b.customerDisplayId || b.customerId || 'Guest Booking'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-medium text-[#1D1D1F] block">
                              {b.serviceCategory}
                            </span>
                            <span className="text-[#86868B] line-clamp-1 max-w-[180px]">
                              {b.description}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-[#6E6E73]">
                            <span className="font-medium text-[#1D1D1F] block">
                              {b.neighborhood}
                            </span>
                            <span className="line-clamp-1 max-w-[160px]">{b.address}</span>
                          </td>
                          <td className="py-3.5 px-4 text-[#6E6E73] tabular-nums">
                            {b.preferredDate}
                            <span className="block text-[11px] text-[#86868B]">
                              {b.timeSlot}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <select
                              value={b.status}
                              onChange={(e) =>
                                handleStatusChange(b.id, e.target.value as BookingStatus)
                              }
                              className={`h-7 px-2.5 rounded-full border text-[11px] font-medium focus:outline-none cursor-pointer ${getMonochromeBadgeClass(
                                b.status
                              )}`}
                            >
                              <option value="New">New</option>
                              <option value="Contacted">Contacted</option>
                              <option value="Assigned">Assigned</option>
                              <option value="Accepted">Accepted</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Completed">Completed</option>
                              <option value="Cancelled">Cancelled</option>
                            </select>
                          </td>
                          <td className="py-3.5 px-4">
                            {b.assignedTechnicianName ? (
                              <span className="font-medium text-[#1D1D1F]">
                                {b.assignedTechnicianName}
                              </span>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <select
                                  value={assignSelections[b.id] || ''}
                                  onChange={(e) =>
                                    setAssignSelections((prev) => ({
                                      ...prev,
                                      [b.id]: e.target.value,
                                    }))
                                  }
                                  className="h-7 px-2.5 rounded-full border border-black/[0.08] text-[11px] bg-[#F5F5F7] text-[#1D1D1F] max-w-[130px]"
                                >
                                  <option value="">Select tech...</option>
                                  {approvedTechs
                                    .filter((t) => t.serviceCategory === b.serviceCategory)
                                    .map((t) => (
                                      <option key={t.id} value={t.id}>
                                        {t.displayId ? `${t.displayId} - ` : ''}{t.fullName}
                                      </option>
                                    ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => handleAssignTechnician(b.id)}
                                  className="h-7 px-3 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white text-[11px] font-medium cursor-pointer"
                                >
                                  Assign
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-right font-semibold text-[#1D1D1F] tabular-nums">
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
            <section className="bg-white rounded-[24px] border border-black/[0.05] shadow-[0_4px_24px_rgba(0,0,0,0.03)] overflow-hidden">
              <div className="p-5 border-b border-black/[0.06] flex items-center justify-between flex-wrap gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F] tabular-nums">
                    Technicians ({filteredTechnicians.length})
                  </h2>
                  <p className="text-xs text-[#86868B] mt-0.5 tabular-nums">
                    {approvedTechs.length} approved &bull; {pendingTechs.length} pending verification
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={techFilterStatus}
                    onChange={(e) => setTechFilterStatus(e.target.value)}
                    className="h-9 px-3.5 rounded-full border border-black/[0.08] text-xs bg-[#F5F5F7] text-[#1D1D1F] focus:outline-none"
                  >
                    <option value="All">All Status</option>
                    <option value="Pending Approval">Pending Approval</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                  <select
                    value={techFilterCategory}
                    onChange={(e) => setTechFilterCategory(e.target.value)}
                    className="h-9 px-3.5 rounded-full border border-black/[0.08] text-xs bg-[#F5F5F7] text-[#1D1D1F] focus:outline-none"
                  >
                    <option value="All">All Trades</option>
                    <option value="Electrical Repairs">Electrical</option>
                    <option value="Plumbing Repairs">Plumbing</option>
                  </select>
                </div>
              </div>

              {/* Categorized Technician Status KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-5 border-b border-black/[0.06] bg-[#F5F5F7]/50">
                <div className="rounded-2xl bg-white border border-black/[0.06] p-3.5">
                  <p className="text-[11px] font-medium text-[#6E6E73]">Total Registered</p>
                  <p className="text-xl font-semibold text-[#1D1D1F] tabular-nums mt-0.5">{totalTechsCount}</p>
                </div>
                <div className="rounded-2xl bg-white border border-black/[0.06] p-3.5">
                  <p className="text-[11px] font-medium text-[#6E6E73]">Pending Approvals</p>
                  <p className="text-xl font-semibold text-[#1D1D1F] tabular-nums mt-0.5">{pendingTechs.length}</p>
                </div>
                <div className="rounded-2xl bg-white border border-black/[0.06] p-3.5">
                  <p className="text-[11px] font-medium text-[#6E6E73]">Approved &amp; Active</p>
                  <p className="text-xl font-semibold text-[#1D1D1F] tabular-nums mt-0.5">{approvedTechs.length}</p>
                </div>
                <div className="rounded-2xl bg-white border border-black/[0.06] p-3.5">
                  <p className="text-[11px] font-medium text-[#6E6E73]">Rejected</p>
                  <p className="text-xl font-semibold text-[#1D1D1F] tabular-nums mt-0.5">{rejectedTechs.length}</p>
                </div>
              </div>

              {/* Dedicated Pending Technician Approvals Section */}
              {pendingTechs.length > 0 && (
                <div className="p-5 border-b border-black/[0.06] bg-[#F5F5F7]/40 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#1D1D1F]">
                      Pending Technician Approvals ({pendingTechs.length})
                    </h3>
                    <span className="text-xs text-[#6E6E73]">Review and approve to enable dispatch</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {pendingTechs.map((t) => (
                      <div
                        key={t.id}
                        className="rounded-2xl bg-white border border-black/[0.06] p-4 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1D1D1F] truncate">{t.fullName}</p>
                          <p className="text-xs text-[#6E6E73] truncate">
                            {t.displayId || t.id} &bull; {t.serviceCategory}
                          </p>
                          <p className="text-xs text-[#86868B] tabular-nums">{t.phoneNumber}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleApproveTechnician(t.id)}
                            className="h-8 px-3 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-semibold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectTechnician(t.id)}
                            className="h-8 px-3 rounded-full bg-[#F5F5F7] hover:bg-[#E5E5EA] text-[#1D1D1F] border border-black/[0.08] text-xs font-medium cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {isLoadingTechs ? (
                <PageSkeleton variant="table" />
              ) : techsQueryError ? (
                <div className="p-12 text-center space-y-3">
                  <p className="text-[#1D1D1F] text-sm">{techsQueryError}</p>
                  <button
                    type="button"
                    onClick={handleManualRefresh}
                    className="inline-flex items-center justify-center h-9 px-4 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-semibold cursor-pointer"
                  >
                    Retry Supabase Query
                  </button>
                </div>
              ) : totalTechsCount === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-medium text-[#1D1D1F]">0 Technicians Registered</p>
                  <p className="text-xs text-[#86868B] mt-1">
                    Technician applications will appear here once professionals register.
                  </p>
                </div>
              ) : filteredTechnicians.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-medium text-[#1D1D1F]">No technicians found</p>
                  <p className="text-xs text-[#86868B] mt-1">
                    Technician applications will appear here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-black/[0.06] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B]">
                        <th className="py-3.5 px-5">Technician</th>
                        <th className="py-3.5 px-4">Trade</th>
                        <th className="py-3.5 px-4">Phone</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05] text-xs">
                      {filteredTechnicians.map((t) => (
                        <tr key={t.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                          <td className="py-3.5 px-5 font-semibold text-[#1D1D1F]">
                            {t.fullName}
                            <span className="block font-normal text-[#86868B] tabular-nums">
                              {t.displayId || t.id}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-[#1D1D1F]">{t.serviceCategory}</td>
                          <td className="py-3.5 px-4 text-[#6E6E73] tabular-nums">
                            {t.phoneNumber}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${getMonochromeBadgeClass(
                                t.status
                              )}`}
                            >
                              {t.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            {t.status === 'Pending Approval' ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleApproveTechnician(t.id)}
                                  disabled={actionInProgressTechId === t.id}
                                  className="px-3 py-1 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white text-[11px] font-medium cursor-pointer disabled:opacity-50"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRejectTechnician(t.id)}
                                  disabled={actionInProgressTechId === t.id}
                                  className="px-3 py-1 rounded-full bg-[#F5F5F7] hover:bg-[#E5E5EA] text-[#1D1D1F] text-[11px] font-medium cursor-pointer disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-[#86868B]">—</span>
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

          {adminTab === 'support' && (
            <section className="bg-white rounded-[24px] border border-black/[0.05] shadow-[0_4px_24px_rgba(0,0,0,0.03)] overflow-hidden">
              <div className="p-5 border-b border-black/[0.06] flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F] tabular-nums">
                  Support Tickets ({filteredTickets.length})
                </h2>
                <select
                  value={ticketFilterStatus}
                  onChange={(e) => setTicketFilterStatus(e.target.value)}
                  className="h-9 px-3.5 rounded-full border border-black/[0.08] text-xs bg-[#F5F5F7] text-[#1D1D1F] focus:outline-none"
                >
                  <option value="All">All Status</option>
                  <option value="Open">Open</option>
                  <option value="In Review">In Review</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>

              {supportQueryError ? (
                <div className="p-12 text-center text-[#1D1D1F] text-sm">{supportQueryError}</div>
              ) : filteredTickets.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-medium text-[#1D1D1F]">No support tickets</p>
                  <p className="text-xs text-[#86868B] mt-1">
                    Customer support requests will appear here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-black/[0.06] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B]">
                        <th className="py-3.5 px-5">Ticket</th>
                        <th className="py-3.5 px-4">Customer</th>
                        <th className="py-3.5 px-4">Issue</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05] text-xs">
                      {filteredTickets.map((t) => (
                        <tr key={t.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                          <td className="py-3.5 px-5 font-semibold text-[#1D1D1F] tabular-nums">
                            #{t.id}
                          </td>
                          <td className="py-3.5 px-4 text-[#1D1D1F]">{t.customerName}</td>
                          <td className="py-3.5 px-4 text-[#6E6E73] max-w-[240px] truncate">
                            {t.issueType} &mdash; {t.description}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${getMonochromeBadgeClass(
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
                                  className="px-3 py-1 rounded-full bg-[#F5F5F7] hover:bg-[#E5E5EA] text-[#1D1D1F] text-[11px] font-medium cursor-pointer"
                                >
                                  In Review
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleResolveTicket(t.id)}
                                  className="px-3 py-1 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white text-[11px] font-medium cursor-pointer"
                                >
                                  Resolve
                                </button>
                              </div>
                            ) : (
                              <span className="text-[#86868B]">Closed</span>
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

          {adminTab === 'financials' && (
            <section className="bg-white rounded-[24px] border border-black/[0.05] shadow-[0_4px_24px_rgba(0,0,0,0.03)] overflow-hidden">
              <div className="p-5 border-b border-black/[0.06] flex items-center justify-between">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F] tabular-nums">
                  Commission Ledger ({allCommissions.length})
                </h2>
                <span className="text-xs font-medium text-[#86868B] tabular-nums">
                  Due: ₹{stats.commissionDue} &bull; Total Billed: ₹{stats.totalCustomerBills}
                </span>
              </div>

              {allCommissions.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-medium text-[#1D1D1F]">No commission records</p>
                  <p className="text-xs text-[#86868B] mt-1">
                    Settlement entries appear automatically once bookings are completed.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-black/[0.06] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B]">
                        <th className="py-3.5 px-5">Commission ID</th>
                        <th className="py-3.5 px-4">Booking</th>
                        <th className="py-3.5 px-4">Amount</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05] text-xs">
                      {allCommissions.map((c) => (
                        <tr key={c.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                          <td className="py-3.5 px-5 font-semibold text-[#1D1D1F] tabular-nums">
                            #{c.id}
                          </td>
                          <td className="py-3.5 px-4 text-[#1D1D1F] tabular-nums">
                            #{c.bookingId}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-[#1D1D1F] tabular-nums">
                            ₹{c.marketplaceCommission}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${getMonochromeBadgeClass(
                                c.status
                              )}`}
                            >
                              {c.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            {c.status !== 'Commission Collected' ? (
                              <button
                                type="button"
                                onClick={() => handleMarkCommissionCollected(c.id)}
                                className="px-3 py-1 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white text-[11px] font-medium cursor-pointer"
                              >
                                Mark Collected
                              </button>
                            ) : (
                              <span className="text-[#86868B]">Settled</span>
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

          {adminTab === 'settings' && (
            <section className="bg-white rounded-[24px] border border-black/[0.05] shadow-[0_4px_24px_rgba(0,0,0,0.03)] overflow-hidden">
              <div className="p-5 border-b border-black/[0.06]">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                  Profile Information
                </h2>
                <p className="text-xs text-[#86868B] mt-0.5">
                  Update your admin account details.
                </p>
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] mb-1.5">
                    Username
                  </label>
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full px-4 py-3 rounded-2xl border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#1C1C1E] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    className="w-full px-4 py-3 rounded-2xl border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#1C1C1E] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] mb-1.5">
                    Email ID
                  </label>
                  <input
                    type="email"
                    value={profileEmail}
                    onChange={(e) => setProfileEmail(e.target.value)}
                    className="w-full px-4 py-3 rounded-2xl border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#1C1C1E] transition-colors"
                  />
                </div>
                <button
                  type="button"
                  disabled={isSavingProfile}
                  onClick={async () => {
                    if (!profileName.trim()) {
                      setNotification('Username must not be empty.');
                      setTimeout(() => setNotification(null), 3000);
                      return;
                    }
                    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                    if (!emailRegex.test(profileEmail.trim())) {
                      setNotification('Please enter a valid email address.');
                      setTimeout(() => setNotification(null), 3000);
                      return;
                    }
                    const phoneRegex = /^[0-9+\-\s()]{7,15}$/;
                    if (profilePhone.trim() && !phoneRegex.test(profilePhone.trim())) {
                      setNotification('Please enter a valid phone number.');
                      setTimeout(() => setNotification(null), 3000);
                      return;
                    }
                    setIsSavingProfile(true);
                    try {
                      await authService.updateAdminProfile(profileName.trim(), profileEmail.trim());
                      setAdminUser((prev) =>
                        prev ? { ...prev, displayName: profileName.trim(), email: profileEmail.trim() } : prev
                      );
                      setNotification('Profile updated successfully.');
                      setTimeout(() => setNotification(null), 3000);
                    } catch (err) {
                      setNotification(err instanceof Error ? err.message : 'Failed to update profile.');
                      setTimeout(() => setNotification(null), 4000);
                    } finally {
                      setIsSavingProfile(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white text-xs font-medium shadow-[0_4px_14px_rgba(0,0,0,0.12)] transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSavingProfile ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Changes</span>
                  )}
                </button>
              </div>
            </section>
          )}

          {adminTab === 'settings' && (
            <section className="bg-white rounded-[24px] border border-black/[0.05] shadow-[0_4px_24px_rgba(0,0,0,0.03)] overflow-hidden mt-5">
              <div className="p-5 border-b border-black/[0.06]">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                  Invite New Admin
                </h2>
                <p className="text-xs text-[#86868B] mt-0.5">
                  Generate a single-use link to invite a new administrator. The link expires in 48 hours.
                </p>
              </div>
              <div className="p-5 space-y-4">
                <button
                  type="button"
                  onClick={handleGenerateInvite}
                  disabled={inviteLoading}
                  className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white text-xs font-medium shadow-[0_4px_14px_rgba(0,0,0,0.12)] transition-all cursor-pointer disabled:opacity-50"
                >
                  {inviteLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>Generate Invite Link</span>
                    </>
                  )}
                </button>

                {inviteLink && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={inviteLink}
                      className="flex-1 h-10 px-4 rounded-full bg-[#F5F5F7] border border-black/[0.08] text-xs text-[#1D1D1F] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-white border border-black/[0.08] hover:bg-[#F5F5F7] text-[#1D1D1F] text-xs font-medium transition-colors cursor-pointer"
                    >
                      {inviteCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <span>Copy Link</span>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}

          {adminTab === 'settings' && (
            <section className="bg-white rounded-[24px] border border-black/[0.05] shadow-[0_4px_24px_rgba(0,0,0,0.03)] overflow-hidden mt-5">
              <div className="p-5 border-b border-black/[0.06]">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                  Technician Management
                </h2>
                <p className="text-xs text-[#86868B] mt-0.5">
                  Approve, block, or remove technicians from the platform.
                </p>
              </div>
              <div className="p-5 space-y-4">
                <div className="flex items-center gap-2 flex-wrap">
                  {(['All', 'Pending Approval', 'Approved', 'Blocked'] as const).map((f) => {
                    const count =
                      f === 'All'
                        ? technicians.length
                        : technicians.filter((t) => t.status === f).length;
                    const active = techMgmtFilter === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setTechMgmtFilter(f)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1C1C1E] text-white'
                            : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        {f} ({count})
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={techMgmtSearch}
                  onChange={(e) => setTechMgmtSearch(e.target.value)}
                  placeholder="Search by name, email, or phone..."
                  className="w-full h-10 px-4 rounded-full bg-[#F5F5F7] border border-black/[0.08] text-xs text-[#1D1D1F] placeholder-[#86868B] focus:outline-none focus:border-[#1C1C1E] transition-colors"
                />

                {(() => {
                  const q = techMgmtSearch.trim().toLowerCase();
                  const filtered = technicians.filter((t) => {
                    if (techMgmtFilter !== 'All' && t.status !== techMgmtFilter) return false;
                    if (!q) return true;
                    return (
                      t.fullName.toLowerCase().includes(q) ||
                      (t.email || '').toLowerCase().includes(q) ||
                      t.phoneNumber.toLowerCase().includes(q)
                    );
                  });
                  if (filtered.length === 0) {
                    return (
                      <p className="text-sm text-[#86868B] text-center py-6">
                        No technicians match your filter
                      </p>
                    );
                  }
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-black/[0.06] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B]">
                            <th className="py-3.5 px-5">Technician</th>
                            <th className="py-3.5 px-4">Trade</th>
                            <th className="py-3.5 px-4">Phone</th>
                            <th className="py-3.5 px-4">Status</th>
                            <th className="py-3.5 px-5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.05] text-xs">
                          {filtered.map((t) => (
                            <tr key={t.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                              <td className="py-3.5 px-5 font-semibold text-[#1D1D1F]">
                                {t.fullName}
                                <span className="block font-normal text-[#86868B] tabular-nums">
                                  {t.displayId || t.id}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-[#1D1D1F]">{t.serviceCategory}</td>
                              <td className="py-3.5 px-4 text-[#6E6E73] tabular-nums">
                                {t.phoneNumber}
                              </td>
                              <td className="py-3.5 px-4">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${getMonochromeBadgeClass(
                                    t.status
                                  )}`}
                                >
                                  {t.status}
                                </span>
                              </td>
                              <td className="py-3.5 px-5 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {(t.status === 'Pending Approval' || t.status === 'Blocked') && (
                                    <button
                                      type="button"
                                      onClick={() => handleTechApprove(t.id)}
                                      className="px-3 py-1 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white text-[11px] font-medium cursor-pointer"
                                    >
                                      Approve
                                    </button>
                                  )}
                                  {(t.status === 'Approved' || t.status === 'Pending Approval') && (
                                    <button
                                      type="button"
                                      onClick={() => handleTechBlock(t.id)}
                                      className="px-3 py-1 rounded-full bg-[#F5F5F7] hover:bg-[#E5E5EA] text-[#1D1D1F] text-[11px] font-medium cursor-pointer"
                                    >
                                      Block
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleTechRemove(t.id)}
                                    className="px-3 py-1 rounded-full bg-[#FF3B30] hover:bg-[#D63027] text-white text-[11px] font-medium cursor-pointer"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>
            </section>
          )}

          {showCommissionModal && (
            <div className="fixed inset-0 bg-black/35 backdrop-blur-sm z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
              <div className="bg-white rounded-[24px] border border-black/[0.06] max-w-md w-full p-6 sm:p-8 space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.14)]">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#F5F5F7] flex items-center justify-center">
                      <Settings className="w-5 h-5 text-[#1D1D1F]" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-[#1D1D1F] tracking-[-0.01em]">
                        Commission Settings
                      </h3>
                      <p className="text-xs text-[#86868B]">
                        Configure marketplace commission policy
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCommissionModal(false)}
                    className="p-1.5 rounded-full text-[#86868B] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer"
                    aria-label="Close modal"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveCommissionConfig} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] mb-1.5">
                      Commission Type
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setTempCommType('percentage')}
                        className={`flex-1 py-2.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                          tempCommType === 'percentage'
                            ? 'bg-[#1C1C1E] text-white border-[#1C1C1E]'
                            : 'bg-[#F5F5F7] text-[#1D1D1F] border-black/[0.08]'
                        }`}
                      >
                        Percentage
                      </button>
                      <button
                        type="button"
                        onClick={() => setTempCommType('fixed')}
                        className={`flex-1 py-2.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                          tempCommType === 'fixed'
                            ? 'bg-[#1C1C1E] text-white border-[#1C1C1E]'
                            : 'bg-[#F5F5F7] text-[#1D1D1F] border-black/[0.08]'
                        }`}
                      >
                        Fixed Amount
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B] mb-1.5">
                      Rate {tempCommType === 'percentage' ? '(%)' : '(₹)'}
                    </label>
                    <input
                      type="number"
                      value={tempCommRate}
                      onChange={(e) => setTempCommRate(Number(e.target.value))}
                      min={1}
                      className="w-full px-4 py-3 rounded-2xl border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#1C1C1E] tabular-nums"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowCommissionModal(false)}
                      className="px-4 py-2.5 rounded-full bg-white border border-black/[0.08] hover:bg-[#F5F5F7] text-[#1D1D1F] font-medium text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white font-medium text-xs cursor-pointer"
                    >
                      Save Settings
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
          {adminTab === 'settings' && (
            <section className="bg-white rounded-[24px] border border-black/[0.05] shadow-[0_4px_24px_rgba(0,0,0,0.03)] overflow-hidden mt-5">
              <div className="p-5 border-b border-black/[0.06]">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                  Manage Trades
                </h2>
                <p className="text-xs text-[#86868B] mt-0.5">
                  Add new trades available across the app.
                </p>
              </div>
              <div className="p-5 space-y-4">
                <div className="flex flex-wrap gap-2">
                  {trades.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-[#F5F5F7] text-[#1D1D1F] border border-black/[0.08]"
                    >
                      {t}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newTrade}
                    onChange={(e) => setNewTrade(e.target.value)}
                    placeholder="Enter trade name, e.g., Carpentry, HVAC..."
                    className="flex-1 h-10 px-4 rounded-full bg-[#F5F5F7] border border-black/[0.08] text-xs text-[#1D1D1F] placeholder-[#86868B] focus:outline-none focus:border-[#1C1C1E] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const name = newTrade.trim();
                      if (!name) {
                        setNotification('Trade name must not be empty.');
                        setTimeout(() => setNotification(null), 3000);
                        return;
                      }
                      if (trades.some((t) => t.toLowerCase() === name.toLowerCase())) {
                        setNotification('This trade already exists.');
                        setTimeout(() => setNotification(null), 3000);
                        return;
                      }
                      setTrades((prev) => [...prev, name]);
                      setNewTrade('');
                      setNotification('Trade added successfully.');
                      setTimeout(() => setNotification(null), 3000);
                    }}
                    className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white text-xs font-medium shadow-[0_4px_14px_rgba(0,0,0,0.12)] transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Add Trade</span>
                  </button>
                </div>
              </div>
            </section>
          )}

          {adminTab === 'settings' && (
            <section className="bg-white rounded-[24px] border border-black/[0.05] shadow-[0_4px_24px_rgba(0,0,0,0.03)] overflow-hidden mt-5">
              <div className="p-5 border-b border-black/[0.06]">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                  Appearance
                </h2>
                <p className="text-xs text-[#86868B] mt-0.5">
                  Choose your app theme preference.
                </p>
              </div>
              <div className="p-5 space-y-4">
                <div className="inline-flex items-center gap-1 rounded-xl border border-black/[0.06] bg-[#F5F5F7]">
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
                            ? 'bg-[#1C1C1E] text-white shadow-sm'
                            : 'text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7]/50'
                        }`}
                      >
                        {option.icon}
                        <span>{option.label}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#86868B]">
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
