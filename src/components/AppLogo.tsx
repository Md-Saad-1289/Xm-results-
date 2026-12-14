import React from 'react';
import appBrandLogo from '../assets/images/minimal_app_logo_1797221553190.jpg';

interface AppLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AppLogoProps['size']>, string> = {
  xs: 'w-7 h-7 rounded-lg',
  sm: 'w-8 h-8 sm:w-9 sm:h-9 rounded-xl',
  md: 'w-11 h-11 rounded-xl',
  lg: 'w-14 h-14 rounded-2xl'
};

export const AppLogo: React.FC<AppLogoProps> = ({ size = 'sm', className = '' }) => {
  return (
    <div
      className={`inline-flex items-center justify-center overflow-hidden bg-[#0F172A] shadow-xs ring-1 ring-slate-900/10 shrink-0 ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src={appBrandLogo}
        alt="পরীক্ষা নম্বর ও ফলাফল ব্যবস্থাপনা পদ্ধতি লোগো"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover select-none"
      />
    </div>
  );
};
