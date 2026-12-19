import React, { useState } from 'react';
import {
  ClipboardCheck,
  Database,
  FileWarning,
  Home,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  QrCode,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { AdminUser } from '../../types';

export type AdminSection =
  | 'dashboard'
  | 'scanner'
  | 'workshops'
  | 'attendance'
  | 'offline'
  | 'audit'
  | 'registry';

interface AdminLayoutProps {
  user: AdminUser;
  activeSection: AdminSection;
  pendingOfflineCount: number;
  isOfflineActive: boolean;
  onSelectSection: (section: AdminSection) => void;
  onBackToPublic: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

const SECTION_LABELS: Record<AdminSection, string> = {
  dashboard: 'Dashboard',
  scanner: 'QR Scanner',
  workshops: 'Workshops',
  attendance: 'Attendance',
  offline: 'Offline Sync',
  audit: 'Audit Logs',
  registry: 'Students & Roles',
};

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  user,
  activeSection,
  pendingOfflineCount,
  isOfflineActive,
  onSelectSection,
  onBackToPublic,
  onSignOut,
  children,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const canScan = user.role === 'super_admin' || user.role === 'gate_operator';

  const navItems: Array<{
    id: AdminSection;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    hidden?: boolean;
  }> = [
    { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'scanner', label: 'QR Scanner', Icon: QrCode, hidden: !canScan },
    { id: 'workshops', label: 'Workshops', Icon: Layers },
    { id: 'attendance', label: 'Attendance', Icon: ClipboardCheck },
    {
      id: 'offline',
      label: 'Offline Sync',
      Icon: Database,
      badge: pendingOfflineCount > 0 ? pendingOfflineCount : undefined,
      hidden: !canScan,
    },
    { id: 'audit', label: 'Audit Logs', Icon: FileWarning },
    { id: 'registry', label: 'Students & Roles', Icon: Users },
  ];

  const handleSelect = (id: AdminSection) => {
    setDrawerOpen(false);
    onSelectSection(id);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#080E1E]">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="cursor-pointer font-display text-lg font-extrabold tracking-tight text-slate-50 whitespace-nowrap"
          >
            FESTPASS <span className="text-cyan-400">X</span>
          </button>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setDrawerOpen(false)}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Admin console navigation" className="space-y-1 p-3">
          {navItems
            .filter((item) => !item.hidden)
            .map((item) => {
              const Icon = item.Icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`flex h-11 w-full cursor-pointer items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-cyan-500/15 text-cyan-300'
                      : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-3 whitespace-nowrap">
                    <Icon className={`h-4 w-4 ${active ? 'text-cyan-400' : 'text-slate-500'}`} />
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span className="font-mono text-xs font-semibold text-amber-400 tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
        </nav>
      </div>

      <div className="border-t border-slate-800/80 p-4">
        <div className="mb-3 px-2">
          <p className="truncate text-xs font-semibold text-slate-200">{user.name}</p>
          <p className="truncate text-[11px] text-slate-400">{user.email}</p>
          <p className="mt-1 font-mono text-[11px] uppercase text-cyan-400">
            {user.role.replace('_', ' ')}
          </p>
        </div>

        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackToPublic}
            className="flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-xs font-medium text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
          >
            <Home className="h-4 w-4 text-slate-500" />
            Public Event Portal
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-xs font-medium text-red-300 hover:bg-red-950/40"
          >
            <LogOut className="h-4 w-4 text-red-400" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#060B17] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-800/80 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[82vw] border-r border-slate-800">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Contextual Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-800/80 bg-[#060B17]/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-900 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500">Admin Console</span>
              <span className="text-slate-600" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-100 truncate">
                {SECTION_LABELS[activeSection]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-4 text-xs shrink-0">
            <button
              type="button"
              onClick={() => canScan && onSelectSection('offline')}
              className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap"
            >
              {isOfflineActive ? (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                  <span className="font-medium text-amber-300">Offline Mode</span>
                </>
              ) : (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="hidden text-slate-300 sm:inline">Connected</span>
                </>
              )}
              {pendingOfflineCount > 0 && (
                <span className="font-mono font-semibold text-amber-400 tabular-nums">
                  · {pendingOfflineCount} pending
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
};
