import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AuthProfile } from '../types';

export type PublicRoute = 'home' | 'register' | 'pass' | 'login';

interface PublicHeaderProps {
  currentRoute: PublicRoute;
  authProfile: AuthProfile | null;
  onNavigate: (route: PublicRoute) => void;
  onOpenAdmin: () => void;
}

export const PublicHeader: React.FC<PublicHeaderProps> = ({
  currentRoute,
  authProfile,
  onNavigate,
  onOpenAdmin,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ label: string; route: PublicRoute; scrollToWorkshops?: boolean }> = [
    { label: 'Overview', route: 'home' },
    { label: 'Workshops', route: 'home', scrollToWorkshops: true },
    { label: 'Register', route: 'register' },
    { label: 'My Pass', route: 'pass' },
  ];

  const handleNavClick = (item: { route: PublicRoute; scrollToWorkshops?: boolean }) => {
    setMobileMenuOpen(false);
    onNavigate(item.route);
    if (item.scrollToWorkshops) {
      setTimeout(() => {
        const el = document.getElementById('workshops-directory');
        el?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
  };

  const primaryCtaLabel = authProfile?.isStaff
    ? 'Admin Console'
    : authProfile
    ? 'Account'
    : 'Sign In';

  const handlePrimaryCta = () => {
    setMobileMenuOpen(false);
    if (authProfile?.isStaff) {
      onOpenAdmin();
    } else {
      onNavigate('login');
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#060B17]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element Brand wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick({ route: 'home' })}
          className="cursor-pointer font-display text-lg font-extrabold tracking-tight text-slate-50 transition-colors hover:text-cyan-300 whitespace-nowrap shrink-0"
        >
          FESTPASS <span className="text-cyan-400">X</span>
        </button>

        {/* Zone 2: 4 concise single-line text links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
          {navItems.map((item) => {
            const active = !item.scrollToWorkshops && currentRoute === item.route;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className={`cursor-pointer border-b-2 py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-cyan-400 text-slate-50'
                    : 'border-transparent text-slate-400 hover:border-slate-700 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handlePrimaryCta}
            className="hidden cursor-pointer rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0 sm:inline-flex"
          >
            {primaryCtaLabel}
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-900 hover:text-white md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-slate-800/80 bg-[#080F20] px-4 py-4 md:hidden">
          <div className="flex flex-col gap-2">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className="flex h-11 cursor-pointer items-center rounded-lg px-3 text-left text-sm font-medium text-slate-200 hover:bg-slate-800/70"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="mt-2 flex h-11 cursor-pointer items-center justify-center rounded-lg bg-cyan-500 px-4 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
            >
              {primaryCtaLabel}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
