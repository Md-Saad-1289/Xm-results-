import React, { useState, useEffect } from 'react';
import { AuthResponse } from '../types';
import { api } from '../services/api';
import { LogIn, UserPlus, Phone, Lock, User, Eye, EyeOff, ShieldCheck, Shield } from 'lucide-react';
import { AppLogo } from './AppLogo';

interface AuthScreenProps {
  mode: 'login' | 'register' | 'admin-setup';
  onModeChange: (mode: 'login' | 'register' | 'admin-setup') => void;
  onAuthSuccess: (auth: AuthResponse) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ mode, onModeChange, onAuthSuccess }) => {
  const [name, setName] = useState('');
  const [mobileNo, setMobileNo] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);

  useEffect(() => {
    setError('');
  }, [mode]);

  useEffect(() => {
    let active = true;
    api
      .getAdminSetupStatus()
      .then((res) => {
        if (active) setNeedsAdminSetup(res.needsSetup);
      })
      .catch(() => {
        if (active) setNeedsAdminSetup(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const switchMode = (nextMode: 'login' | 'register' | 'admin-setup') => {
    setError('');
    onModeChange(nextMode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanMobile = mobileNo.trim();
    if (!cleanMobile) {
      setError('মোবাইল নম্বর অবশ্যই দিতে হবে।');
      return;
    }

    if (mode === 'register' || mode === 'admin-setup') {
      if (mode === 'register' && (!name.trim() || name.trim().length < 2)) {
        setError('পূর্ণ নাম দিন (কমপক্ষে ২ অক্ষর)।');
        return;
      }
      if (password.length < 6) {
        setError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
        return;
      }
      if (password !== confirmPassword) {
        setError('দুইবার দেওয়া পাসওয়ার্ড মিলছে না।');
        return;
      }
    } else {
      if (!password) {
        setError('পাসওয়ার্ড দিন।');
        return;
      }
    }

    try {
      setIsSubmitting(true);
      const response =
        mode === 'admin-setup'
          ? await api.setupAdmin(name.trim() || 'অ্যাডমিন', cleanMobile, password)
          : mode === 'register'
          ? await api.register(name.trim(), cleanMobile, password)
          : await api.login(cleanMobile, password);
      onAuthSuccess(response);
    } catch (err: any) {
      setError(
        err?.message ||
          (mode === 'admin-setup'
            ? 'অ্যাডমিন একাউন্ট সেটআপ করতে ব্যর্থ হয়েছে।'
            : mode === 'register'
            ? 'একাউন্ট তৈরি করতে ব্যর্থ হয়েছে।'
            : 'লগইন করতে ব্যর্থ হয়েছে।')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center items-center px-4 py-8 selection:bg-blue-100">
      <div className="w-full max-w-md">
        {/* App Title Header */}
        <div className="text-center mb-6">
          <div className="flex justify-center mb-3">
            {mode === 'admin-setup' ? (
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-slate-900 text-white shadow-sm">
                <Shield className="w-7 h-7" />
              </div>
            ) : (
              <AppLogo size="lg" />
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {mode === 'admin-setup' ? 'প্রথমবার অ্যাডমিন সেটআপ' : 'পরীক্ষা নম্বর ও ফলাফল ব্যবস্থাপনা পদ্ধতি'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {mode === 'admin-setup'
              ? 'সিস্টেম পরিচালনার জন্য প্রথম অ্যাডমিন একাউন্ট তৈরি করুন'
              : 'আপনার ব্যক্তিগত একাউন্টে লগইন বা নতুন একাউন্ট তৈরি করুন'}
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-7">
          {mode !== 'admin-setup' ? (
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl mb-5">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`flex items-center justify-center gap-1.5 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LogIn className="w-4 h-4" />
                <span>লগইন</span>
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`flex items-center justify-center gap-1.5 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                <span>নতুন একাউন্ট</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between mb-5 pb-3 border-b border-slate-100">
              <span className="text-xs font-semibold text-indigo-700 flex items-center gap-1.5">
                <Shield className="w-4 h-4" />
                অ্যাডমিন ক্লেইম ফর্ম
              </span>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                লগইনে ফিরুন
              </button>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs sm:text-sm leading-relaxed">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {(mode === 'register' || mode === 'admin-setup') && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {mode === 'admin-setup' ? 'অ্যাডমিনের নাম' : 'আপনার নাম'}{' '}
                  {mode === 'register' && <span className="text-rose-500">*</span>}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={mode === 'admin-setup' ? 'যেমন: সুপার অ্যাডমিন' : 'যেমন: মো: করিম উদ্দিন'}
                    autoComplete="name"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent min-h-[44px]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                মোবাইল নম্বর <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  inputMode="tel"
                  value={mobileNo}
                  onChange={(e) => setMobileNo(e.target.value)}
                  placeholder="017XXXXXXXX"
                  autoComplete="tel"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent font-mono-numbers min-h-[44px]"
                  autoFocus
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                পাসওয়ার্ড <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode !== 'login' ? 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড' : 'আপনার পাসওয়ার্ড দিন'}
                  autoComplete={mode !== 'login' ? 'new-password' : 'current-password'}
                  className="w-full pl-10 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent min-h-[44px]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                  aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {(mode === 'register' || mode === 'admin-setup') && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  পুনরায় পাসওয়ার্ড দিন <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="আবার একই পাসওয়ার্ড লিখুন"
                    autoComplete="new-password"
                    className="w-full pl-10 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent min-h-[44px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                    aria-label={showConfirmPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-3 min-h-[46px] text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 active:bg-slate-950 disabled:opacity-50 rounded-xl transition-colors cursor-pointer shadow-xs"
            >
              {mode === 'login' ? (
                <LogIn className="w-4 h-4" />
              ) : mode === 'admin-setup' ? (
                <Shield className="w-4 h-4" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              <span>
                {isSubmitting
                  ? 'অপেক্ষা করুন...'
                  : mode === 'admin-setup'
                  ? 'অ্যাডমিন সেটআপ সম্পন্ন করুন'
                  : mode === 'login'
                  ? 'লগইন করুন'
                  : 'একাউন্ট তৈরি করুন'}
              </span>
            </button>
          </form>

          {needsAdminSetup && mode !== 'admin-setup' && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => switchMode('admin-setup')}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer"
              >
                প্রথমবার অ্যাডমিন একাউন্ট সেটআপ করুন
              </button>
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              প্রতিটি মোবাইল নম্বরের একাউন্টের প্রজেক্ট, বিষয়, শিক্ষার্থী, খাতার কোড ও ফলাফল সম্পূর্ণ আলাদা ও সুরক্ষিত থাকে।
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
