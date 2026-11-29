import React, { useState, useEffect } from 'react';
import {
  Wrench,
  Phone,
  MapPin,
  Calendar,
  Clock,
  Search,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  RefreshCw,
  IndianRupee,
  RotateCcw,
  Lock,
  Eye,
  EyeOff,
  LogOut,
  ShieldAlert,
  Users,
  UserCheck,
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
import { bookingService } from '../services/bookingService';
import { technicianService } from '../services/technicianService';
import { supportService } from '../services/supportService';
import { authService, isSupabaseConfigured } from '../services/authService';

export interface AdminDashboardProps {
  onBackToHome?: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onBackToHome }) => {
  // Authentication State via Supabase Auth
  const [adminUser, setAdminUser] = useState<AdminProfile | null>(null);

  const [adminEmail, setAdminEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(false);

  // Verified Email Password Reset Flow States (Supabase Auth)
  const [showForgotModal, setShowForgotModal] = useState<boolean>(false);
  const [forgotEmail, setForgotEmail] = useState<string>('');
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [isLoadingForgot, setIsLoadingForgot] = useState<boolean>(false);

  // New Password Setting State
  const [isRecoveryMode, setIsRecoveryMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const s = window.location.search;
      const h = window.location.hash;
      const p = window.location.pathname;
      return p.includes('reset-password') || s.includes('code=') || s.includes('type=recovery') || h.includes('type=recovery') || s.includes('error=') || h.includes('error=') || authService.isRecoveryMode();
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

  // Commission Settings Modal
  const [showCommissionModal, setShowCommissionModal] = useState<boolean>(false);
  const [commissionConfig, setCommissionConfig] = useState<CommissionConfig>(() => bookingService.getCommissionConfig());
  const [tempCommType, setTempCommType] = useState<'percentage' | 'fixed'>(commissionConfig.type);
  const [tempCommRate, setTempCommRate] = useState<number>(commissionConfig.rate);

  // Admin View Tab
  const [adminTab, setAdminTab] = useState<'bookings' | 'technicians' | 'support' | 'financials'>('bookings');

  // Bookings Data & Filter States
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [selectedNeighborhood, setSelectedNeighborhood] = useState<string>('All');
  const [selectedStatus, setSelectedStatus] = useState<string>('All');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Technicians Data State
  const [technicians, setTechnicians] = useState<TechnicianRecord[]>([]);
  const [isLoadingTechs, setIsLoadingTechs] = useState<boolean>(false);
  const [techsQueryError, setTechsQueryError] = useState<string | null>(null);
  const [techFilterCategory, setTechFilterCategory] = useState<string>('All');
  const [techFilterStatus, setTechFilterStatus] = useState<string>('All');
  const [actionInProgressTechId, setActionInProgressTechId] = useState<string | null>(null);

  // Support Tickets State
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketFilterStatus, setTicketFilterStatus] = useState<string>('All');
  const [supportQueryError, setSupportQueryError] = useState<string | null>(null);

  // Notifications
  const [notification, setNotification] = useState<string | null>(null);

  // Selected technician for assignment per booking
  const [assignSelections, setAssignSelections] = useState<Record<string, string>>({});

  // UI state
  const [showSearch, setShowSearch] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Listen to Supabase Auth state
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

  // Subscribe to real-time updates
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

    const loadInitialTechs = async () => {
      setIsLoadingTechs(true);
      setTechsQueryError(null);
      try {
        await technicianService.fetchFromSupabase();
      } catch (err: unknown) {
        setTechsQueryError((err as Error).message || 'Failed to load technician records from Supabase.');
      } finally {
        setIsLoadingTechs(false);
      }
    };
    loadInitialTechs();

    const loadInitialBookings = async () => {
      try {
        await bookingService.fetchFromSupabase();
      } catch (err: unknown) {
        console.warn('Failed to load initial bookings from Supabase:', err);
      }
    };
    loadInitialBookings();

    return () => {
      unsubBookings();
      unsubTechs();
      unsubTickets();
    };
  }, []);

  useEffect(() => {
    if (!adminUser) return;
    let cancelled = false;
    setSupportQueryError(null);
    supportService.fetchAllTickets().catch((err: unknown) => {
      if (!cancelled) setSupportQueryError((err as Error).message || 'Failed to load support tickets.');
    });
    return () => { cancelled = true; };
  }, [adminUser?.uid]);

  // Handlers
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsLoadingAuth(true);
    try {
      const profile = await authService.loginAdmin(adminEmail, password);
      setAdminUser(profile);
      setAdminEmail('');
      setPassword('');
      setNotification(`Welcome, ${profile.displayName}. Authorized Operations Console Unlocked.`);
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
      setForgotSuccess(`A secure password reset email has been dispatched to ${forgotEmail}. Please open the link in your inbox to reset your administrator credentials.`);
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
    if (!cleanNew || cleanNew.length < 6) { setRecoveryError('Password must be at least 6 characters long.'); return; }
    if (cleanNew !== cleanConfirm) { setRecoveryError('Passwords do not match. Please verify and try again.'); return; }
    setIsUpdatingPassword(true);
    try {
      if (recoveryRole === 'technician') await authService.updateTechnicianPassword(cleanNew);
      else if (recoveryRole === 'customer') await authService.updateCustomerPassword(cleanNew);
      else if (recoveryRole === 'admin') await authService.updateAdminPassword(cleanNew);
      else {
        const result = await authService.updateRecoveryPassword(cleanNew);
        setRecoveryRole(result.role);
      }
      setRecoverySuccess('Your password has been updated successfully! Please log in with your new credentials.');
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
    try { await authService.logout(); } catch (e) { console.warn('Logout error:', e); }
    setAdminUser(null);
    setAdminEmail('');
    setPassword('');
    setLoginError(null);
  };

  const handleStatusChange = (id: string, newStatus: BookingStatus) => {
    const updated = bookingService.updateBookingStatus(id, newStatus, `Admin updated status to ${newStatus}`, adminUser?.uid);
    if (updated) {
      setNotification(`Booking Ref #${id} updated to "${newStatus}"`);
      setTimeout(() => setNotification(null), 4000);
    }
  };

  const handleAssignTechnician = (bookingId: string) => {
    const selectedTechId = assignSelections[bookingId];
    if (!selectedTechId) { alert('Please select an approved technician to assign.'); return; }
    const tech = technicians.find((t) => t.id === selectedTechId);
    if (!tech) return;
    const updated = bookingService.assignTechnician(bookingId, tech.id, tech.fullName, tech.phoneNumber, adminUser?.uid, tech.displayId);
    if (updated) {
      setNotification(`Job ${bookingId} assigned to technician ${tech.fullName} (${tech.id}).`);
      setTimeout(() => setNotification(null), 4000);
    }
  };

  const handleApproveTechnician = async (techId: string) => {
    setActionInProgressTechId(techId);
    try {
      const updated = await technicianService.updateTechnicianStatus(techId, 'Approved');
      if (updated) {
        setNotification(`Technician ${updated.fullName} approved! Record updated in Supabase database.`);
        setTimeout(() => setNotification(null), 4000);
      }
    } catch (err: unknown) {
      alert((err as Error).message || 'Failed to approve technician application in Supabase.');
    } finally {
      setActionInProgressTechId(null);
    }
  };

  const handleRejectTechnician = async (techId: string) => {
    const reason = prompt('Enter rejection reason (optional):', 'Application details could not be verified.');
    if (reason !== null) {
      setActionInProgressTechId(techId);
      try {
        const updated = await technicianService.updateTechnicianStatus(techId, 'Rejected', reason.trim() || undefined);
        if (updated) {
          setNotification(`Technician ${updated.fullName} marked as Rejected in Supabase.`);
          setTimeout(() => setNotification(null), 4000);
        }
      } catch (err: unknown) {
        alert((err as Error).message || 'Failed to reject technician application in Supabase.');
      } finally {
        setActionInProgressTechId(null);
      }
    }
  };

  const handleResolveTicket = async (ticketId: string) => {
    const note = prompt('Enter administrative resolution note:', 'Customer contacted; issue rectified by technician on-site.');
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
      setNotification(`Commission record #${commissionId} marked as Collected & Settled.`);
      setTimeout(() => setNotification(null), 4000);
    } catch (err: unknown) {
      alert((err as Error).message || 'Failed to update commission settlement.');
    }
  };

  const handleSaveCommissionConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (tempCommRate <= 0) { alert('Commission rate must be greater than zero.'); return; }
    try {
      const updated = bookingService.updateCommissionConfig(adminUser?.uid || 'ADMIN', { type: tempCommType, rate: tempCommRate });
      setCommissionConfig(updated);
      setShowCommissionModal(false);
      setNotification(`Commission policy updated: ${updated.type === 'percentage' ? `${updated.rate}%` : `Fixed ₹${updated.rate}`}.`);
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
    try { await supportService.fetchAllTickets(); }
    catch (err: unknown) { supportLoadFailed = true; setSupportQueryError((err as Error).message || 'Failed to refresh support tickets.'); }
    try { await technicianService.fetchFromSupabase(); }
    catch (err: unknown) { setTechsQueryError((err as Error).message || 'Failed to refresh technicians from Supabase.'); }
    finally { setIsLoadingTechs(false); }
    setNotification(supportLoadFailed ? 'Dashboard refreshed, but support tickets could not be loaded.' : 'Dashboard refreshed with latest data from Supabase.');
    setTimeout(() => setNotification(null), 3000);
  };

  const handleResetToZero = () => {
    bookingService.resetToZero();
    technicianService.resetToZero();
    supportService.resetToZero();
    setNotification('All bookings, ratings, technician lists, support tickets, and commission records reset to 0.');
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

  // Live KPI metrics
  const stats = bookingService.getStats();
  const allCommissions = bookingService.getAllCommissions();

  // Filtered booking records
  const filteredBookings = bookings.filter((b) => {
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

  // Filtered technicians
  const totalTechsCount = technicians.length;
  const pendingTechs = technicians.filter((t) => t.status === 'Pending Approval');
  const approvedTechs = technicians.filter((t) => t.status === 'Approved');
  const rejectedTechs = technicians.filter((t) => t.status === 'Rejected');

  const filteredTechnicians = technicians.filter((t) => {
    if (techFilterCategory !== 'All' && t.serviceCategory !== techFilterCategory) return false;
    if (techFilterStatus !== 'All' && t.status !== techFilterStatus) return false;
    return true;
  });

  // Filtered support tickets
  const filteredTickets = tickets.filter((t) => {
    if (ticketFilterStatus !== 'All' && t.status !== ticketFilterStatus) return false;
    return true;
  });

  const getStatusBadgeClass = (status: BookingStatus) => {
    switch (status) {
      case 'New': return 'bg-[#FF9500]/10 text-[#FF9500] border-[#FF9500]/30';
      case 'Contacted': return 'bg-blue-100 text-blue-900 border-blue-300';
      case 'Assigned': return 'bg-[#0071E3]/10 text-[#0071E3] border-[#0071E3]/30';
      case 'Accepted': return 'bg-sky-100 text-sky-900 border-sky-300';
      case 'In Progress': return 'bg-[#FF9500]/20 text-[#FF9500] border-[#FF9500]/40 animate-pulse';
      case 'Completed': return 'bg-emerald-100 text-emerald-900 border-emerald-300';
      case 'Cancelled': return 'bg-rose-100 text-rose-900 border-rose-300';
      default: return 'bg-[#F5F5F7] text-[#1D1D1F] border-black/[0.08]';
    }
  };

  // =========================================================================
  // VIEW 0: ADMIN PASSWORD RECOVERY / RESET SCREEN
  // =========================================================================
  if (isRecoveryMode) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex items-center justify-center p-4 sm:p-6 antialiased" style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif' }}>
        <div className="w-full max-w-lg bg-white rounded-[24px] border border-black/[0.06] shadow-[0_4px_24px_rgba(0,0,0,0.03)] p-6 sm:p-10 space-y-6">
          <div className="text-center space-y-2">
            <div className="h-14 px-5 py-2.5 rounded-[20px] bg-black border border-white/20 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-center mx-auto w-fit">
              <img src="/brand/nivaro-logo.png" alt="Nivaro" className="h-9 w-auto object-contain" width={1024} height={342} />
            </div>
            <div>
              <h2 className="text-2xl font-semibold text-[#1D1D1F] mt-1 tracking-[-0.02em]">
                {recoveryRole === 'technician' ? 'Reset Technician Password' : recoveryRole === 'customer' ? 'Reset Customer Password' : 'Reset Admin Password'}
              </h2>
              <p className="text-xs text-[#86868B] mt-0.5">
                {recoveryRole === 'technician' ? 'Set a new secure password for your technician partner account' : recoveryRole === 'customer' ? 'Set a new secure password for your customer account' : 'Set a new secure password for your administrator account'}
              </p>
            </div>
          </div>

          {recoveryError && (
            <div role="alert" className="p-3.5 rounded-[18px] bg-rose-50 border border-rose-200 text-rose-900 text-xs sm:text-sm font-medium flex items-start gap-2.5 animate-in fade-in">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{recoveryError}</span>
            </div>
          )}

          {recoverySuccess ? (
            <div className="space-y-4">
              <div role="status" className="p-3.5 rounded-[18px] bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-medium flex items-start gap-2.5 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{recoverySuccess}</span>
              </div>
              <button type="button" onClick={() => { setIsRecoveryMode(false); setRecoverySuccess(null); }} className="w-full py-3 rounded-[14px] bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white font-medium text-sm transition-colors cursor-pointer">
                Proceed to Sign In
              </button>
            </div>
          ) : (
            <form onSubmit={handleResetPasswordSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="new-password" className="block text-xs font-medium uppercase tracking-wider text-[#1D1D1F] mb-1.5">New Password *</label>
                <div className="relative">
                  <input id="new-password" type={showNewPassword ? 'text' : 'password'} value={newPassword} onChange={(e) => { setNewPassword(e.target.value); if (recoveryError) setRecoveryError(null); }} placeholder="Enter new password (min. 6 characters)" required autoComplete="new-password" className="w-full px-4 py-2.5 pr-11 rounded-[14px] border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#0071E3] transition-colors" />
                  <button type="button" onClick={() => setShowNewPassword(!showNewPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#86868B] hover:text-[#1D1D1F] rounded cursor-pointer" aria-label={showNewPassword ? 'Hide password' : 'Show password'}>
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-[#86868B] mt-1 font-medium">Must be at least 6 characters long.</p>
              </div>
              <div>
                <label htmlFor="confirm-password" className="block text-xs font-medium uppercase tracking-wider text-[#1D1D1F] mb-1.5">Confirm New Password *</label>
                <div className="relative">
                  <input id="confirm-password" type={showConfirmPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => { setConfirmPassword(e.target.value); if (recoveryError) setRecoveryError(null); }} placeholder="Re-enter your new password" required autoComplete="new-password" className="w-full px-4 py-2.5 pr-11 rounded-[14px] border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#0071E3] transition-colors" />
                  <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#86868B] hover:text-[#1D1D1F] rounded cursor-pointer" aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}>
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={isUpdatingPassword} className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-[14px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-sm transition-colors cursor-pointer min-h-[46px] disabled:opacity-50 disabled:cursor-not-allowed">
                {isUpdatingPassword ? (<><Loader2 className="w-4 h-4 animate-spin" /><span>Updating Password...</span></>) : (<><KeyRound className="w-4 h-4" aria-hidden="true" /><span>Reset Password</span></>)}
              </button>
            </form>
          )}
          <div className="pt-2 text-center border-t border-black/[0.06]">
            <button type="button" onClick={() => { setIsRecoveryMode(false); setRecoveryError(null); setRecoverySuccess(null); }} className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D1D1F] hover:underline transition-colors cursor-pointer py-1">
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /><span>Back to Admin Sign In</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 1: ADMIN LOGIN SCREEN
  // =========================================================================
  if (!adminUser) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex items-center justify-center p-4 sm:p-6 antialiased" style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif' }}>
        <div className="w-full max-w-lg bg-white rounded-[24px] border border-black/[0.06] shadow-[0_4px_24px_rgba(0,0,0,0.03)] p-6 sm:p-10 space-y-6">
          <div className="text-center space-y-2">
            <div className="h-14 px-5 py-2.5 rounded-[20px] bg-black border border-white/20 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-center mx-auto w-fit">
              <img src="/brand/nivaro-logo.png" alt="Nivaro" className="h-9 w-auto object-contain" width={1024} height={342} />
            </div>
            <div>
              <h2 className="text-2xl font-semibold text-[#1D1D1F] mt-1 tracking-[-0.02em]">Admin Sign In</h2>
              <p className="text-xs text-[#86868B] mt-0.5">Authorized Operations &amp; Dispatch Console</p>
            </div>
          </div>

          {notification && (
            <div role="status" className="p-3.5 rounded-[18px] bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-medium flex items-center gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" /><span>{notification}</span>
            </div>
          )}

          {loginError && (
            <div role="alert" className="p-3.5 rounded-[18px] bg-rose-50 border border-rose-200 text-rose-900 text-xs sm:text-sm font-medium flex items-center gap-2.5 animate-in fade-in">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" /><span>{loginError}</span>
            </div>
          )}

          {!isSupabaseConfigured() && (
            <div role="alert" className="p-3.5 rounded-[18px] bg-[#FF9500]/5 border border-[#FF9500]/20 text-[#FF9500] text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#FF9500] shrink-0" /><span>Administrator sign-in is temporarily unavailable. Please contact support.</span>
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="admin-email" className="block text-xs font-medium uppercase tracking-wider text-[#1D1D1F] mb-1.5">Administrator Email *</label>
              <input id="admin-email" type="email" value={adminEmail} onChange={(e) => { setAdminEmail(e.target.value); if (loginError) setLoginError(null); }} placeholder="admin@nivaro.in" required autoComplete="username" className="w-full px-4 py-2.5 rounded-[14px] border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#0071E3] transition-colors" />
            </div>
            <div>
              <label htmlFor="admin-password" className="block text-xs font-medium uppercase tracking-wider text-[#1D1D1F] mb-1.5">Password *</label>
              <div className="relative">
                <input id="admin-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => { setPassword(e.target.value); if (loginError) setLoginError(null); }} placeholder="Enter administrator password" required autoComplete="current-password" className="w-full px-4 py-2.5 pr-11 rounded-[14px] border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#0071E3] transition-colors" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#86868B] hover:text-[#1D1D1F] rounded cursor-pointer" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="flex justify-end mt-1.5">
                <button type="button" onClick={() => { setShowForgotModal(true); setForgotEmail(adminEmail || ''); setForgotSuccess(null); setForgotError(null); }} className="text-xs font-medium text-[#0066CC] hover:underline transition-colors underline-offset-2 cursor-pointer">
                  Forgot Password?
                </button>
              </div>
            </div>
            <button type="submit" disabled={isLoadingAuth || !isSupabaseConfigured()} className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-[14px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-sm transition-colors cursor-pointer min-h-[46px] disabled:opacity-50 disabled:cursor-not-allowed">
              {isLoadingAuth ? (<><Loader2 className="w-4 h-4 animate-spin" /><span>Verifying Credentials...</span></>) : (<><Lock className="w-4 h-4" aria-hidden="true" /><span>Log In to Dispatch Console</span></>)}
            </button>
          </form>

          <div className="pt-2 text-center border-t border-black/[0.06]">
            <button type="button" onClick={handleNavigateToHome} className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D1D1F] hover:underline transition-colors cursor-pointer py-1">
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /><span>Back to Public Website</span>
            </button>
          </div>
        </div>

        {showForgotModal && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-[24px] border border-black/[0.06] max-w-md w-full p-6 sm:p-8 space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.12)] animate-in fade-in zoom-in-95">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-[14px] bg-[#F5F5F7] border border-black/[0.06] flex items-center justify-center">
                    <KeyRound className="w-5 h-5 text-[#1D1D1F]" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#1D1D1F] tracking-[-0.01em]">Reset Admin Password</h3>
                    <p className="text-xs text-[#86868B] font-medium">Verified Administrator Password Reset</p>
                  </div>
                </div>
                <button type="button" onClick={() => setShowForgotModal(false)} className="p-1.5 rounded-[10px] text-[#86868B] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer" aria-label="Close modal">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {forgotError && (
                <div role="alert" className="p-3 rounded-[14px] bg-rose-50 border border-rose-200 text-rose-900 text-xs font-medium flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" /><span>{forgotError}</span>
                </div>
              )}

              {forgotSuccess ? (
                <div className="space-y-4">
                  <div role="status" className="p-3.5 rounded-[14px] bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" /><span className="leading-relaxed">{forgotSuccess}</span>
                  </div>
                  <button type="button" onClick={() => setShowForgotModal(false)} className="w-full py-2.5 rounded-[14px] bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white font-medium text-xs sm:text-sm cursor-pointer">Return to Login</button>
                </div>
              ) : (
                <form onSubmit={handleForgotSubmit} className="space-y-4" noValidate>
                  <p className="text-xs text-[#86868B] leading-relaxed font-medium">Enter your registered administrator email address. A secure password reset link will be dispatched directly to your inbox.</p>
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-[#1D1D1F] mb-1">Registered Admin Email *</label>
                    <div className="relative">
                      <input type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} placeholder="admin@nivaro.in" required className="w-full px-4 py-2.5 pl-10 rounded-[14px] border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#0071E3]" />
                      <Mail className="w-4 h-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setShowForgotModal(false)} className="px-4 py-2.5 rounded-[14px] bg-white border border-black/[0.08] hover:bg-[#F5F5F7] text-[#1D1D1F] font-medium text-xs cursor-pointer">Cancel</button>
                    <button type="submit" disabled={isLoadingForgot} className="px-5 py-2.5 rounded-[14px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                      {isLoadingForgot ? (<><Loader2 className="w-3.5 h-3.5 animate-spin" /><span>Dispatching...</span></>) : (<span>Send Reset Link</span>)}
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

  // =========================================================================
  // VIEW 2: AUTHENTICATED ADMIN DISPATCH DASHBOARD
  // =========================================================================
  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased" style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif' }}>
      {adminUser?.isDemo && (
        <div className="bg-[#FF9500] text-[#1D1D1F] text-xs font-medium px-4 py-2 text-center flex items-center justify-center gap-2 shadow-sm rounded-[16px] mb-4 mx-4 mt-4">
          <span>LOCAL DEV DEMO SANDBOX: Logged in with isolated test admin identity. Real Supabase production data is isolated.</span>
        </div>
      )}

      <div className="max-w-[1440px] mx-auto p-4 sm:p-6 lg:p-8 flex flex-col lg:flex-row gap-6">
        {/* LEFT FLOATING SIDEBAR */}
        <aside className="w-full lg:w-64 shrink-0 bg-white rounded-[24px] p-5 shadow-[0_4px_24px_rgba(0,0,0,0.03)] border border-black/[0.04] flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 px-2 mb-7">
              <div className="w-9 h-9 rounded-[14px] bg-[#1C1C1E] flex items-center justify-center text-white font-semibold text-sm tracking-tight">N</div>
              <div>
                <span className="block text-[17px] font-semibold tracking-[-0.02em] text-[#1D1D1F] leading-none">Nivaro</span>
                <span className="block text-[11px] text-[#86868B] mt-1">Dispatch Console</span>
              </div>
            </div>

            <nav className="space-y-1" aria-label="Admin navigation">
              {[
                { id: 'bookings', label: 'Bookings', icon: <ClipboardList className="w-4 h-4" strokeWidth={1.75} /> },
                { id: 'technicians', label: 'Technicians', icon: <Users className="w-4 h-4" strokeWidth={1.75} /> },
                { id: 'support', label: 'Support', icon: <AlertCircle className="w-4 h-4" strokeWidth={1.75} /> },
                { id: 'financials', label: 'Financials', icon: <DollarSign className="w-4 h-4" strokeWidth={1.75} /> },
              ].map((item) => {
                const isActive = adminTab === item.id;
                return (
                  <button key={item.id} type="button" onClick={() => setAdminTab(item.id as any)} className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-[13px] font-medium transition-all duration-200 cursor-pointer ${isActive ? 'bg-[#1C1C1E] text-white shadow-[0_4px_12px_rgba(0,0,0,0.12)]' : 'text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7]'}`}>
                    {item.icon}<span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="mt-7 pt-5 border-t border-black/[0.05]">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#86868B] mb-2">Quick Stats</p>
              <ul className="space-y-2 px-3 text-[12px] font-medium text-[#1D1D1F]">
                <li className="flex items-center justify-between"><span>Total Bookings</span><span className="tabular-nums">{stats.total}</span></li>
                <li className="flex items-center justify-between text-[#6E6E73]"><span>Pending</span><span className="tabular-nums">{stats.newCount ?? 0}</span></li>
                <li className="flex items-center justify-between text-[#6E6E73]"><span>In Progress</span><span className="tabular-nums">{stats.inProgress}</span></li>
                <li className="flex items-center justify-between text-[#6E6E73]"><span>Completed</span><span className="tabular-nums">{stats.completed}</span></li>
              </ul>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-black/[0.05] space-y-1">
            {onBackToHome && (
              <button type="button" onClick={handleNavigateToHome} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[14px] text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer">
                <ArrowLeft className="w-4 h-4" strokeWidth={1.75} /><span>Public website</span>
              </button>
            )}
            <button type="button" onClick={() => setShowCommissionModal(true)} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[14px] text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer">
              <Settings className="w-4 h-4" strokeWidth={1.75} /><span>Commission Settings</span>
            </button>
            <button type="button" onClick={handleLogout} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[14px] text-[13px] font-medium text-[#6E6E73] hover:text-[#FF3B30] hover:bg-[#FF3B30]/5 transition-colors cursor-pointer">
              <LogOut className="w-4 h-4" strokeWidth={1.75} /><span>Sign out</span>
            </button>
          </div>
        </aside>

        {/* MAIN WORKSPACE */}
        <main className="flex-1 min-w-0 flex flex-col">
          {/* Top Header */}
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.03em] text-[#1D1D1F] leading-tight">
                Hi, {adminUser.displayName || 'Admin'}!
              </h1>
              <p className="text-xs text-[#86868B] mt-0.5 tabular-nums">{adminUser.email} &bull; Operations Desk</p>
            </div>

            <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
              {showSearch && (
                <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search customer, phone, area..." className="h-10 px-4 rounded-full bg-white border border-black/[0.08] text-xs text-[#1D1D1F] placeholder-[#86868B] focus:outline-none focus:border-[#0071E3] w-52 transition-all" autoFocus />
              )}
              <button type="button" onClick={() => { setTempCommType(commissionConfig.type); setTempCommRate(commissionConfig.rate); setShowCommissionModal(true); }} className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] text-white text-xs font-medium shadow-[0_4px_14px_rgba(0,0,0,0.12)] transition-all cursor-pointer">
                <Settings className="w-3.5 h-3.5" strokeWidth={1.75} /><span>Commission</span>
              </button>
              <button type="button" onClick={() => setShowSearch((p) => !p)} aria-label="Search bookings" className="w-10 h-10 rounded-full bg-white hover:bg-[#F5F5F7] border border-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-center text-[#1D1D1F] transition-colors cursor-pointer">
                <Search className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={handleManualRefresh} aria-label="Refresh feed" className="w-10 h-10 rounded-full bg-white hover:bg-[#F5F5F7] border border-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-center text-[#1D1D1F] transition-colors cursor-pointer">
                <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={handleResetToZero} aria-label="Reset all" className="w-10 h-10 rounded-full bg-white hover:bg-[#FF3B30]/10 border border-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-center text-[#FF3B30] transition-colors cursor-pointer" title="Reset all session data to 0">
                <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </header>

          {notification && (
            <div role="status" className="p-3.5 rounded-[18px] bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-medium flex items-center gap-2.5 animate-in fade-in mb-6">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /><span>{notification}</span>
            </div>
          )}

          {/* KPI Cards Row */}
          <section className="grid grid-cols-2 lg:grid-cols-6 gap-3.5 sm:gap-4 mb-6">
            {[
              { label: 'Total Bookings', value: stats.total, color: '#1D1D1F', bg: 'bg-white' },
              { label: 'New / Action', value: stats.newCount, color: '#FF9500', bg: 'bg-[#FF9500]/5' },
              { label: 'In Progress', value: stats.inProgress, color: '#0071E3', bg: 'bg-[#0071E3]/5' },
              { label: 'Completed', value: stats.completed, color: '#34C759', bg: 'bg-[#34C759]/5' },
              { label: 'Commission Due', value: `₹${stats.commissionDue}`, color: '#FF9500', bg: 'bg-[#FF9500]/5' },
              { label: 'Total Bills', value: `₹${stats.totalCustomerBills}`, color: '#1D1D1F', bg: 'bg-white' },
            ].map((card) => (
              <div key={card.label} className={`${card.bg} p-4 rounded-[18px] border border-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.03)]`}>
                <span className="text-xs font-medium text-[#86868B] uppercase tracking-wider block mb-1">{card.label}</span>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-semibold tabular-nums" style={{ color: card.color }}>{card.value}</span>
                </div>
              </div>
            ))}
          </section>

          {/* Tab Content */}
          {adminTab === 'bookings' && (
            <section className="bg-white rounded-[24px] border border-black/[0.06] shadow-[0_4px_24px_rgba(0,0,0,0.03)] overflow-hidden">
              <div className="p-5 border-b border-black/[0.06] flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">All Bookings ({filteredBookings.length})</h2>
                <div className="flex items-center gap-2 flex-wrap">
                  <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="h-9 px-3 rounded-full border border-black/[0.08] text-xs bg-[#F5F5F7] text-[#1D1D1F] focus:outline-none">
                    <option value="All">All Status</option>
                    <option value="New">New</option>
                    <option value="Contacted">Contacted</option>
                    <option value="Assigned">Assigned</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                  <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="h-9 px-3 rounded-full border border-black/[0.08] text-xs bg-[#F5F5F7] text-[#1D1D1F] focus:outline-none">
                    <option value="All">All Categories</option>
                    <option value="Electrical Repairs">Electrical</option>
                    <option value="Plumbing Repairs">Plumbing</option>
                  </select>
                </div>
              </div>

              {filteredBookings.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-medium text-[#1D1D1F]">No bookings found</p>
                  <p className="text-xs text-[#86868B] mt-1">Try adjusting your filters.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-black/[0.06] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B]">
                        <th className="py-3.5 px-5">Customer</th>
                        <th className="py-3.5 px-4">Service</th>
                        <th className="py-3.5 px-4">Area</th>
                        <th className="py-3.5 px-4">Schedule</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">Technician</th>
                        <th className="py-3.5 px-5 text-right">Quote</th>
                        <th className="py-3.5 px-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05] text-xs">
                      {filteredBookings.map((b) => (
                        <tr key={b.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                          <td className="py-3.5 px-5 font-semibold text-[#1D1D1F]">
                            {b.fullName}
                            <span className="block font-normal text-[#86868B] tabular-nums">{b.phoneNumber}</span>
                          </td>
                          <td className="py-3.5 px-4 text-[#1D1D1F]">{b.serviceCategory}</td>
                          <td className="py-3.5 px-4 text-[#6E6E73]">{b.address}</td>
                          <td className="py-3.5 px-4 text-[#6E6E73] tabular-nums">{b.preferredDate} ({b.preferredTimeWindow})</td>
                          <td className="py-3.5 px-4">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${getStatusBadgeClass(b.status)}`}>{b.status}</span>
                          </td>
                          <td className="py-3.5 px-4 text-[#6E6E73]">{b.assignedTechnicianName || 'Unassigned'}</td>
                          <td className="py-3.5 px-5 text-right font-semibold text-[#1D1D1F] tabular-nums">{b.quoteAmount ? `₹${b.quoteAmount}` : '—'}</td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5">
                              <select value={b.status} onChange={(e) => handleStatusChange(b.id, e.target.value as BookingStatus)} className="h-7 px-2 rounded-full border border-black/[0.08] text-[11px] bg-[#F5F5F7] text-[#1D1D1F] focus:outline-none">
                                <option value="New">New</option>
                                <option value="Contacted">Contacted</option>
                                <option value="Assigned">Assigned</option>
                                <option value="In Progress">In Progress</option>
                                <option value="Completed">Completed</option>
                                <option value="Cancelled">Cancelled</option>
                              </select>
                            </div>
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
            <section className="bg-white rounded-[24px] border border-black/[0.06] shadow-[0_4px_24px_rgba(0,0,0,0.03)] overflow-hidden">
              <div className="p-5 border-b border-black/[0.06] flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">Technicians ({filteredTechnicians.length})</h2>
                <div className="flex items-center gap-2 flex-wrap">
                  <select value={techFilterStatus} onChange={(e) => setTechFilterStatus(e.target.value)} className="h-9 px-3 rounded-full border border-black/[0.08] text-xs bg-[#F5F5F7] text-[#1D1D1F] focus:outline-none">
                    <option value="All">All Status</option>
                    <option value="Pending Approval">Pending</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                  <select value={techFilterCategory} onChange={(e) => setTechFilterCategory(e.target.value)} className="h-9 px-3 rounded-full border border-black/[0.08] text-xs bg-[#F5F5F7] text-[#1D1D1F] focus:outline-none">
                    <option value="All">All Trades</option>
                    <option value="Electrical Repairs">Electrical</option>
                    <option value="Plumbing Repairs">Plumbing</option>
                  </select>
                </div>
              </div>

              {isLoadingTechs ? (
                <div className="p-12 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-[#86868B]" /></div>
              ) : techsQueryError ? (
                <div className="p-12 text-center text-rose-600 text-sm">{techsQueryError}</div>
              ) : filteredTechnicians.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-medium text-[#1D1D1F]">No technicians found</p>
                  <p className="text-xs text-[#86868B] mt-1">Technician applications will appear here.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-black/[0.06] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B]">
                        <th className="py-3.5 px-5">Name</th>
                        <th className="py-3.5 px-4">Trade</th>
                        <th className="py-3.5 px-4">Phone</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05] text-xs">
                      {filteredTechnicians.map((t) => (
                        <tr key={t.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                          <td className="py-3.5 px-5 font-semibold text-[#1D1D1F]">{t.fullName}<span className="block font-normal text-[#86868B]">{t.id}</span></td>
                          <td className="py-3.5 px-4 text-[#1D1D1F]">{t.serviceCategory}</td>
                          <td className="py-3.5 px-4 text-[#6E6E73] tabular-nums">{t.phoneNumber}</td>
                          <td className="py-3.5 px-4">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${t.status === 'Approved' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' : t.status === 'Rejected' ? 'bg-rose-100 text-rose-900 border-rose-300' : 'bg-[#FF9500]/10 text-[#FF9500] border-[#FF9500]/30'}`}>{t.status}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5">
                              {t.status === 'Pending Approval' && (
                                <>
                                  <button type="button" onClick={() => handleApproveTechnician(t.id)} disabled={actionInProgressTechId === t.id} className="px-2.5 py-1 rounded-full bg-[#34C759] text-white text-[11px] font-medium cursor-pointer disabled:opacity-50">Approve</button>
                                  <button type="button" onClick={() => handleRejectTechnician(t.id)} disabled={actionInProgressTechId === t.id} className="px-2.5 py-1 rounded-full bg-[#FF3B30] text-white text-[11px] font-medium cursor-pointer disabled:opacity-50">Reject</button>
                                </>
                              )}
                            </div>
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
            <section className="bg-white rounded-[24px] border border-black/[0.06] shadow-[0_4px_24px_rgba(0,0,0,0.03)] overflow-hidden">
              <div className="p-5 border-b border-black/[0.06] flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">Support Tickets ({filteredTickets.length})</h2>
                <select value={ticketFilterStatus} onChange={(e) => setTicketFilterStatus(e.target.value)} className="h-9 px-3 rounded-full border border-black/[0.08] text-xs bg-[#F5F5F7] text-[#1D1D1F] focus:outline-none">
                  <option value="All">All Status</option>
                  <option value="Open">Open</option>
                  <option value="In Review">In Review</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>

              {supportQueryError ? (
                <div className="p-12 text-center text-rose-600 text-sm">{supportQueryError}</div>
              ) : filteredTickets.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-medium text-[#1D1D1F]">No support tickets</p>
                  <p className="text-xs text-[#86868B] mt-1">Customer tickets will appear here.</p>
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
                        <th className="py-3.5 px-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05] text-xs">
                      {filteredTickets.map((t) => (
                        <tr key={t.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                          <td className="py-3.5 px-5 font-semibold text-[#1D1D1F] tabular-nums">#{t.id}</td>
                          <td className="py-3.5 px-4 text-[#1D1D1F]">{t.customerName}</td>
                          <td className="py-3.5 px-4 text-[#6E6E73] max-w-[200px] truncate">{t.issueType} — {t.description}</td>
                          <td className="py-3.5 px-4">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${t.status === 'Resolved' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' : t.status === 'In Review' ? 'bg-[#0071E3]/10 text-[#0071E3] border-[#0071E3]/30' : 'bg-[#FF9500]/10 text-[#FF9500] border-[#FF9500]/30'}`}>{t.status}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5">
                              {t.status !== 'Resolved' && (
                                <>
                                  <button type="button" onClick={() => handleUpdateTicketStatus(t.id, 'In Review')} className="px-2.5 py-1 rounded-full bg-[#0071E3]/10 text-[#0071E3] text-[11px] font-medium cursor-pointer border border-[#0071E3]/30">In Review</button>
                                  <button type="button" onClick={() => handleResolveTicket(t.id)} className="px-2.5 py-1 rounded-full bg-[#34C759] text-white text-[11px] font-medium cursor-pointer">Resolve</button>
                                </>
                              )}
                            </div>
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
            <section className="bg-white rounded-[24px] border border-black/[0.06] shadow-[0_4px_24px_rgba(0,0,0,0.03)] overflow-hidden">
              <div className="p-5 border-b border-black/[0.06]">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">Commission Records ({allCommissions.length})</h2>
              </div>
              {allCommissions.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-medium text-[#1D1D1F]">No commission records</p>
                  <p className="text-xs text-[#86868B] mt-1">Commission records will appear as bookings are completed.</p>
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
                        <th className="py-3.5 px-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05] text-xs">
                      {allCommissions.map((c: any) => (
                        <tr key={c.id} className="hover:bg-[#F5F5F7]/70 transition-colors">
                          <td className="py-3.5 px-5 font-semibold text-[#1D1D1F] tabular-nums">#{c.id}</td>
                          <td className="py-3.5 px-4 text-[#1D1D1F] tabular-nums">#{c.bookingId}</td>
                          <td className="py-3.5 px-4 font-semibold text-[#1D1D1F] tabular-nums">₹{c.amount}</td>
                          <td className="py-3.5 px-4">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${c.status === 'Commission Collected' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' : 'bg-[#FF9500]/10 text-[#FF9500] border-[#FF9500]/30'}`}>{c.status}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            {c.status !== 'Commission Collected' && (
                              <button type="button" onClick={() => handleMarkCommissionCollected(c.id)} className="px-2.5 py-1 rounded-full bg-[#34C759] text-white text-[11px] font-medium cursor-pointer">Mark Collected</button>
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

          {/* Commission Modal */}
          {showCommissionModal && (
            <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-[24px] border border-black/[0.06] max-w-md w-full p-6 sm:p-8 space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.12)] animate-in fade-in zoom-in-95">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-[14px] bg-[#F5F5F7] border border-black/[0.06] flex items-center justify-center">
                      <Settings className="w-5 h-5 text-[#1D1D1F]" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-[#1D1D1F] tracking-[-0.01em]">Commission Settings</h3>
                      <p className="text-xs text-[#86868B] font-medium">Configure marketplace commission policy</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => setShowCommissionModal(false)} className="p-1.5 rounded-[10px] text-[#86868B] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer" aria-label="Close modal">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveCommissionConfig} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-[#1D1D1F] mb-1.5">Commission Type</label>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setTempCommType('percentage')} className={`flex-1 py-2.5 rounded-[14px] text-xs font-medium border transition-colors cursor-pointer ${tempCommType === 'percentage' ? 'bg-[#1C1C1E] text-white border-[#1C1C1E]' : 'bg-[#F5F5F7] text-[#1D1D1F] border-black/[0.08]'}`}>Percentage</button>
                      <button type="button" onClick={() => setTempCommType('fixed')} className={`flex-1 py-2.5 rounded-[14px] text-xs font-medium border transition-colors cursor-pointer ${tempCommType === 'fixed' ? 'bg-[#1C1C1E] text-white border-[#1C1C1E]' : 'bg-[#F5F5F7] text-[#1D1D1F] border-black/[0.08]'}`}>Fixed Amount</button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-[#1D1D1F] mb-1.5">Rate {tempCommType === 'percentage' ? '(%)' : '(₹)'}</label>
                    <input type="number" value={tempCommRate} onChange={(e) => setTempCommRate(Number(e.target.value))} min={1} className="w-full px-4 py-2.5 rounded-[14px] border border-black/[0.08] text-sm text-[#1D1D1F] bg-[#F5F5F7] focus:bg-white focus:outline-none focus:border-[#0071E3]" />
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button type="button" onClick={() => setShowCommissionModal(false)} className="px-4 py-2.5 rounded-[14px] bg-white border border-black/[0.08] hover:bg-[#F5F5F7] text-[#1D1D1F] font-medium text-xs cursor-pointer">Cancel</button>
                    <button type="submit" className="px-5 py-2.5 rounded-[14px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs cursor-pointer">Save Settings</button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
