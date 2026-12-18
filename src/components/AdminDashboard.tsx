import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  AuthUser,
  AdminStats,
  AdminUserSummary,
  AdminUserProjectDetail
} from '../types';
import { api } from '../services/api';
import { ConfirmationModal } from './ConfirmationModal';
import { AppLogo } from './AppLogo';
import {
  Users,
  UserCheck,
  FolderKanban,
  GraduationCap,
  Search,
  Eye,
  EyeOff,
  Ban,
  CheckCircle2,
  KeyRound,
  Trash2,
  LogIn,
  LogOut,
  X,
  AlertCircle,
  RefreshCw,
  ArrowRight
} from 'lucide-react';

interface AdminDashboardProps {
  currentUser: AuthUser;
  onOpenProjects: () => void;
  onImpersonateUser: (userId: string) => Promise<void>;
  onLogout: () => void;
}

type UserFilter = 'all' | 'active' | 'blocked' | 'admin';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  onOpenProjects,
  onImpersonateUser,
  onLogout
}) => {
  const [stats, setStats] = useState<AdminStats>({
    totalUsers: 0,
    activeUsers: 0,
    blockedUsers: 0,
    adminUsers: 0,
    totalProjects: 0,
    totalSubjects: 0,
    totalStudents: 0,
    totalMarkEntries: 0
  });
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // User Projects Detail Modal
  const [detailUser, setDetailUser] = useState<AdminUserSummary | null>(null);
  const [detailProjects, setDetailProjects] = useState<AdminUserProjectDetail[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // Password Reset Modal
  const [resetUser, setResetUser] = useState<AdminUserSummary | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);

  // Delete Confirmation Modal
  const [deleteUser, setDeleteUser] = useState<AdminUserSummary | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const overviewReqIdRef = useRef(0);
  const overviewAbortRef = useRef<AbortController | null>(null);

  const loadOverview = useCallback(async () => {
    overviewAbortRef.current?.abort();
    const controller = new AbortController();
    overviewAbortRef.current = controller;
    const reqId = ++overviewReqIdRef.current;

    try {
      setLoading(true);
      setBannerError(null);
      const data = await api.getAdminOverview(search.trim(), filter, controller.signal);
      if (overviewReqIdRef.current !== reqId) return;
      setStats(data.stats);
      setUsers(data.users);
    } catch (err: any) {
      if (err?.name === 'AbortError' || overviewReqIdRef.current !== reqId) return;
      setBannerError(err?.message || 'অ্যাডমিন তথ্য লোড করতে সমস্যা হয়েছে।');
    } finally {
      if (overviewReqIdRef.current === reqId) {
        setLoading(false);
      }
    }
  }, [search, filter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadOverview();
    }, 150);
    return () => {
      clearTimeout(timer);
      overviewAbortRef.current?.abort();
    };
  }, [loadOverview]);

  const showSuccess = (msg: string) => {
    setBannerError(null);
    setBannerSuccess(msg);
    setTimeout(() => {
      setBannerSuccess(prev => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleToggleStatus = async (target: AdminUserSummary) => {
    if (target._id === currentUser._id) return;
    const nextStatus = target.status === 'blocked' ? 'active' : 'blocked';
    try {
      setBusyUserId(target._id);
      setBannerError(null);
      const res = await api.updateAdminUserStatus(target._id, nextStatus);
      showSuccess(res.message);
      await loadOverview();
    } catch (err: any) {
      setBannerError(err?.message || 'স্ট্যাটাস পরিবর্তন করতে সমস্যা হয়েছে।');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleRole = async (target: AdminUserSummary) => {
    if (target._id === currentUser._id) return;
    const nextRole = target.role === 'admin' ? 'user' : 'admin';
    try {
      setBusyUserId(target._id);
      setBannerError(null);
      const res = await api.updateAdminUserRole(target._id, nextRole);
      showSuccess(res.message);
      await loadOverview();
    } catch (err: any) {
      setBannerError(err?.message || 'রোল পরিবর্তন করতে সমস্যা হয়েছে।');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleOpenDetails = async (target: AdminUserSummary) => {
    setDetailUser(target);
    setDetailProjects([]);
    try {
      setDetailLoading(true);
      const data = await api.getAdminUserProjects(target._id);
      setDetailProjects(data.projects);
    } catch (err: any) {
      setBannerError(err?.message || 'প্রজেক্ট তালিকা লোড করতে সমস্যা হয়েছে।');
      setDetailUser(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenReset = (target: AdminUserSummary) => {
    setResetUser(target);
    setNewPassword('');
    setShowResetPassword(false);
    setResetError('');
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUser) return;
    setResetError('');

    if (newPassword.length < 6) {
      setResetError('নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }

    try {
      setResetSubmitting(true);
      const res = await api.resetAdminUserPassword(resetUser._id, newPassword);
      setResetUser(null);
      setNewPassword('');
      showSuccess(res.message);
    } catch (err: any) {
      setResetError(err?.message || 'পাসওয়ার্ড রিসেট করতে সমস্যা হয়েছে।');
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleImpersonate = async (target: AdminUserSummary) => {
    if (target._id === currentUser._id || busyUserId) return;
    try {
      setBusyUserId(target._id);
      setBannerError(null);
      await onImpersonateUser(target._id);
    } catch (err: any) {
      setBannerError(err?.message || 'অ্যাকাউন্টে প্রবেশ করতে সমস্যা হয়েছে।');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteUser || isDeleting) return;
    try {
      setIsDeleting(true);
      setDeleteError(null);
      const res = await api.deleteAdminUser(deleteUser._id);
      setDeleteUser(null);
      showSuccess(res.message);
      await loadOverview();
    } catch (err: any) {
      setDeleteError(err?.message || 'একাউন্ট মুছতে ব্যর্থ হয়েছে।');
    } finally {
      setIsDeleting(false);
    }
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('bn-BD', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return iso.slice(0, 10);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col selection:bg-blue-100">
      {/* Minimal Top Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AppLogo size="sm" />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                অ্যাডমিন প্যানেল
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block truncate">
                অ্যাকাউন্ট ও সিস্টেম ব্যবস্থাপনা
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="hidden md:flex items-center gap-2 px-2.5 py-1.5 bg-slate-100 rounded-lg text-xs text-slate-700">
              <span className="font-semibold text-slate-900">{currentUser.name}</span>
              <span className="text-slate-400">|</span>
              <span className="font-mono-numbers text-slate-600">{currentUser.mobileNo}</span>
            </div>
            <button
              type="button"
              onClick={onOpenProjects}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <FolderKanban className="w-4 h-4 shrink-0" />
              <span className="hidden xs:inline">প্রজেক্টসমূহ</span>
              <ArrowRight className="w-3.5 h-3.5 hidden sm:inline" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[40px] text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
              title="লগআউট"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">লগআউট</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full flex-1 space-y-6">
        {/* Notifications */}
        {bannerError && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs sm:text-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{bannerError}</span>
            </div>
            <button type="button" onClick={() => setBannerError(null)} className="text-rose-500 hover:text-rose-800 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {bannerSuccess && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs sm:text-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{bannerSuccess}</span>
            </div>
            <button type="button" onClick={() => setBannerSuccess(null)} className="text-emerald-600 hover:text-emerald-900 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Section 1: 4 Minimal Summary Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>মোট অ্যাকাউন্ট</span>
              <Users className="w-4 h-4 text-slate-400" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono-numbers text-slate-900">{stats.totalUsers}</p>
            <p className="mt-0.5 text-[11px] text-slate-400 font-mono-numbers">
              অ্যাডমিন: {stats.adminUsers}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>সক্রিয় অ্যাকাউন্ট</span>
              <UserCheck className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono-numbers text-slate-900">{stats.activeUsers}</p>
            <p className="mt-0.5 text-[11px] text-slate-400 font-mono-numbers">
              ব্লকড: {stats.blockedUsers}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>মোট প্রজেক্ট</span>
              <FolderKanban className="w-4 h-4 text-blue-500" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono-numbers text-slate-900">{stats.totalProjects}</p>
            <p className="mt-0.5 text-[11px] text-slate-400 font-mono-numbers">
              বিষয়: {stats.totalSubjects}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>মোট শিক্ষার্থী</span>
              <GraduationCap className="w-4 h-4 text-indigo-500" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono-numbers text-slate-900">{stats.totalStudents}</p>
            <p className="mt-0.5 text-[11px] text-slate-400 font-mono-numbers">
              নম্বর এন্ট্রি: {stats.totalMarkEntries}
            </p>
          </div>
        </section>

        {/* Section 2: Search, Filter & Account List */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="নাম বা মোবাইল নম্বর দিয়ে খুঁজুন..."
                className="w-full pl-10 pr-4 py-2 min-h-[40px] text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'all', label: 'সব' },
                  { id: 'active', label: 'সক্রিয়' },
                  { id: 'blocked', label: 'ব্লকড' },
                  { id: 'admin', label: 'অ্যাডমিন' }
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    filter === item.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={loadOverview}
                className="p-2 min-h-[36px] min-w-[36px] bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-600 cursor-pointer flex items-center justify-center"
                title="রিফ্রেশ"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {loading && users.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : users.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              কোনো অ্যাকাউন্ট পাওয়া যায়নি।
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="sm:hidden space-y-3">
                {users.map((u) => {
                  const isSelf = u._id === currentUser._id;
                  const isBusy = busyUserId === u._id;
                  return (
                    <div key={u._id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-2xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 text-sm truncate">
                            {u.name} {isSelf && <span className="text-[11px] font-normal text-slate-500">(আপনি)</span>}
                          </p>
                          <p className="text-xs font-mono-numbers text-slate-600 mt-0.5">{u.mobileNo}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${
                              u.role === 'admin'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {u.role === 'admin' ? 'অ্যাডমিন' : 'ইউজার'}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${
                              u.status === 'blocked'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {u.status === 'blocked' ? 'ব্লকড' : 'সক্রিয়'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-500 py-2 border-y border-slate-100">
                        <span className="font-mono-numbers">প্রজেক্ট: <strong className="text-slate-900">{u.projectCount}</strong></span>
                        <span className="font-mono-numbers">শিক্ষার্থী: <strong className="text-slate-900">{u.studentCount}</strong></span>
                        <span>{formatDate(u.createdAt)}</span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenDetails(u)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>প্রজেক্ট</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenReset(u)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>রিসেট</span>
                        </button>
                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy || u.status === 'blocked'}
                              onClick={() => handleImpersonate(u)}
                              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              title={u.status === 'blocked' ? 'ব্লকড অ্যাকাউন্টে প্রবেশ করা যাবে না' : 'লগইন ছাড়াই এই অ্যাকাউন্টে প্রবেশ করুন'}
                            >
                              <LogIn className="w-3.5 h-3.5" />
                              <span>প্রবেশ</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleRole(u)}
                              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              <span>{u.role === 'admin' ? 'ইউজার করুন' : 'অ্যাডমিন করুন'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleStatus(u)}
                              className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50 ${
                                u.status === 'blocked'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {u.status === 'blocked' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                              <span>{u.status === 'blocked' ? 'সক্রিয়' : 'ব্লক'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteUser(u);
                              }}
                              className="inline-flex items-center justify-center p-2 text-rose-600 bg-rose-50 border border-rose-200 rounded-lg cursor-pointer disabled:opacity-50"
                              title="মুছে ফেলুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View */}
              <div className="hidden sm:block bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="py-3 px-4">নাম ও মোবাইল</th>
                        <th className="py-3 px-4">রোল</th>
                        <th className="py-3 px-4">অবস্থা</th>
                        <th className="py-3 px-4 text-right">প্রজেক্ট / শিক্ষার্থী</th>
                        <th className="py-3 px-4">তৈরির তারিখ</th>
                        <th className="py-3 px-4 text-right">অ্যাকশন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {users.map((u) => {
                        const isSelf = u._id === currentUser._id;
                        const isBusy = busyUserId === u._id;
                        return (
                          <tr key={u._id} className="hover:bg-slate-50/60 transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-900">
                                {u.name} {isSelf && <span className="text-xs font-normal text-slate-500">(আপনি)</span>}
                              </div>
                              <div className="text-xs font-mono-numbers text-slate-500">{u.mobileNo}</div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-block px-2 py-0.5 text-xs font-semibold rounded-md border ${
                                  u.role === 'admin'
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {u.role === 'admin' ? 'অ্যাডমিন' : 'ইউজার'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-block px-2 py-0.5 text-xs font-semibold rounded-md border ${
                                  u.status === 'blocked'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {u.status === 'blocked' ? 'ব্লকড' : 'সক্রিয়'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono-numbers text-slate-700">
                              <span className="font-semibold text-slate-900">{u.projectCount}</span> প্রজেক্ট ·{' '}
                              <span className="text-slate-600">{u.studentCount}</span> শিক্ষার্থী
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                              {formatDate(u.createdAt)}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenDetails(u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                                  title="প্রজেক্টসমূহ দেখুন"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>দেখুন</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenReset(u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                                  title="পাসওয়ার্ড রিসেট"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  <span>রিসেট</span>
                                </button>
                                {!isSelf && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isBusy || u.status === 'blocked'}
                                      onClick={() => handleImpersonate(u)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                      title={u.status === 'blocked' ? 'ব্লকড অ্যাকাউন্টে প্রবেশ করা যাবে না' : 'লগইন ছাড়াই এই অ্যাকাউন্টে প্রবেশ করুন'}
                                    >
                                      <LogIn className="w-3.5 h-3.5" />
                                      <span>প্রবেশ</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleToggleRole(u)}
                                      className="px-2.5 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md cursor-pointer disabled:opacity-50"
                                      title="রোল পরিবর্তন"
                                    >
                                      {u.role === 'admin' ? 'ইউজার করুন' : 'অ্যাডমিন করুন'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleToggleStatus(u)}
                                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md border cursor-pointer disabled:opacity-50 ${
                                        u.status === 'blocked'
                                          ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                                          : 'text-amber-800 bg-amber-50 hover:bg-amber-100 border-amber-200'
                                      }`}
                                    >
                                      {u.status === 'blocked' ? 'সক্রিয় করুন' : 'ব্লক করুন'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => {
                                        setDeleteError(null);
                                        setDeleteUser(u);
                                      }}
                                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer disabled:opacity-50"
                                      title="অ্যাকাউন্ট মুছে ফেলুন"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>
      </main>

      {/* User Projects Detail Modal */}
      {detailUser && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-xl shadow-xl border border-slate-200 p-5 sm:p-6 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">{detailUser.name} - প্রজেক্ট তালিকা</h3>
                <p className="text-xs font-mono-numbers text-slate-500 mt-0.5">{detailUser.mobileNo}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailUser(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 overflow-y-auto flex-1 space-y-2.5">
              {detailLoading ? (
                <div className="py-8 text-center text-sm text-slate-500 animate-pulse">লোড হচ্ছে...</div>
              ) : detailProjects.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  এই অ্যাকাউন্টে এখনো কোনো প্রজেক্ট তৈরি করা হয়নি।
                </div>
              ) : (
                detailProjects.map((p) => (
                  <div key={p._id} className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-semibold text-sm text-slate-900">{p.name}</h4>
                      <span className="text-xs font-mono-numbers text-slate-500">
                        কার্যদিবস: {p.totalWorkingDays} দিন
                      </span>
                    </div>
                    {(p.instituteName || p.examName || p.className) && (
                      <p className="text-xs text-slate-500">
                        {[p.instituteName, p.examName, p.className, p.sectionName].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    <div className="flex items-center gap-4 text-xs font-mono-numbers text-slate-600 pt-1">
                      <span>বিষয়: <strong className="text-slate-900">{p.subjectCount}</strong></span>
                      <span>শিক্ষার্থী: <strong className="text-slate-900">{p.studentCount}</strong></span>
                      <span>নম্বর এন্ট্রি: <strong className="text-slate-900">{p.markEntryCount}</strong></span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {detailUser._id !== currentUser._id && (
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={detailUser.status === 'blocked' || busyUserId === detailUser._id}
                  onClick={() => {
                    const target = detailUser;
                    setDetailUser(null);
                    handleImpersonate(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                  title={detailUser.status === 'blocked' ? 'ব্লকড অ্যাকাউন্টে প্রবেশ করা যাবে না' : undefined}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>এই অ্যাকাউন্টে প্রবেশ করুন</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Password Reset Modal */}
      {resetUser && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full sm:max-w-sm bg-white rounded-t-2xl sm:rounded-xl shadow-xl border border-slate-200 p-5 sm:p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">পাসওয়ার্ড রিসেট</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {resetUser.name} (<span className="font-mono-numbers">{resetUser.mobileNo}</span>)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetUser(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {resetError && (
              <div className="mt-3 p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs">
                {resetError}
              </div>
            )}

            <form onSubmit={handleResetPasswordSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  নতুন পাসওয়ার্ড <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="কমপক্ষে ৬ অক্ষরের নতুন পাসওয়ার্ড"
                    autoComplete="new-password"
                    className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[44px]"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword(v => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                    aria-label={showResetPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  >
                    {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetUser(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={resetSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {resetSubmitting ? 'সংরক্ষণ হচ্ছে...' : 'রিসেট করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!deleteUser}
        title="অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলতে চান?"
        message={
          deleteUser
            ? `"${deleteUser.name}" (${deleteUser.mobileNo}) অ্যাকাউন্টটি মুছে ফেললে এর অধীনে থাকা সকল প্রজেক্ট (${deleteUser.projectCount}টি), বিষয়, শিক্ষার্থী ও ফলাফল স্থায়ীভাবে মুছে যাবে।`
            : ''
        }
        confirmLabel="হ্যাঁ, মুছে ফেলুন"
        cancelLabel="না, বাতিল"
        isLoading={isDeleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeleteUser(null);
          setDeleteError(null);
        }}
      />
    </div>
  );
};
