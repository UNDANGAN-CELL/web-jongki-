import { useState, type ReactNode } from 'react';
import { Menu, X, LogOut, Home } from 'lucide-react';
import type { AuthSession, UserRole } from '../types/platform';
import { BrandMark } from './PublicHome';

export interface NavItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: ReactNode;
  badge?: number;
}

interface DashboardShellProps {
  session: AuthSession;
  roleTitle: string;
  sectionTitle: string;
  navItems: NavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  onSwitchRole: (role: UserRole) => void;
  onBackHome: () => void;
  onLogout: () => void;
  topAction?: ReactNode;
  children: ReactNode;
}

export function DashboardShell({
  session,
  roleTitle,
  sectionTitle,
  navItems,
  activeTab,
  onTabChange,
  onSwitchRole,
  onBackHome,
  onLogout,
  topAction,
  children,
}: DashboardShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white">
      <div className="h-16 px-5 flex items-center justify-between">
        <button type="button" onClick={onBackHome} className="shrink-0">
          <BrandMark size="sm" />
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Tutup menu"
          className="lg:hidden p-1.5 text-[#64748B]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-5 pt-2 pb-5">
        <p className="text-xs font-medium text-[#1253E0]">{roleTitle}</p>
        <p className="mt-0.5 text-sm font-bold text-[#0D1B36] truncate">{session.name}</p>
      </div>

      <nav aria-label={`Menu ${roleTitle}`} className="flex-1 px-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = item.id === activeTab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onTabChange(item.id);
                setDrawerOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#EEF4FF] text-[#1253E0]'
                  : 'text-[#475569] hover:bg-[#F5F8FC] hover:text-[#0D1B36]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#1253E0]">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 mt-auto border-t border-[#EEF2F7] space-y-3">
        <p className="px-1 text-[11px] font-medium text-[#64748B]">
          {session.isDemoMode ? 'Mode Pratinjau Lokal' : 'Tersinkron ke Cloud'}
        </p>
        {(session.isDemoMode || session.isBootstrappedAdmin) && (
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F3F6FB] rounded-xl">
            {(['MEMBER', 'BUYER', 'ADMIN'] as UserRole[]).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => {
                  onSwitchRole(role);
                  setDrawerOpen(false);
                }}
                className={`py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  session.role === role
                    ? 'bg-white text-[#0D1B36] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0D1B36]'
                }`}
              >
                {role === 'MEMBER' ? 'Member' : role === 'BUYER' ? 'Buyer' : 'Admin'}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0D1B36]"
          >
            <Home className="h-3.5 w-3.5" />
            Beranda
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#B91C1C]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8FC] flex">
      {/* Desktop Slim Sidebar */}
      <aside className="hidden lg:block w-[236px] shrink-0 border-r border-[#EAEFF6] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer (Role switch & account) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0D1B36]/35"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[82vw] h-full bg-white z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-[#EAEFF6] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-1.5 -ml-1.5 text-[#475569] hover:text-[#0D1B36] rounded-lg"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-bold text-[#0D1B36] truncate">
              {sectionTitle}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">{topAction}</div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-10 max-w-[1040px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Navigation (compact 58px) */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-[60px] bg-white border-t border-[#EAEFF6] flex items-center justify-around px-1"
      >
        {navItems.slice(0, 5).map((item) => {
          const isActive = item.id === activeTab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`flex-1 h-full flex flex-col items-center justify-center gap-1 min-w-0 transition-colors ${
                isActive ? 'text-[#1253E0]' : 'text-[#64748B]'
              }`}
            >
              <span className="relative">{item.icon}</span>
              <span className="text-[11px] font-medium truncate max-w-[68px]">
                {item.shortLabel ?? item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
