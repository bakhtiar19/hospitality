'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Settings,
  CalendarCheck,
  TrendingUp,
  Share2,
  ConciergeBell,
  Sparkles,
  Receipt,
  Globe,
  CreditCard,
  Users,
  Image as ImageIcon,
  BarChart3,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Hotel,
  DollarSign,
  Crown,
  BedDouble,
  BookOpen,
  FolderTree,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useI18n } from '../../providers/intl-provider';
import { useAuth } from '../../providers/auth-provider';

interface SubNavItem {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavItem {
  id: string;
  nameKey: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  isExternal?: boolean;
  children?: SubNavItem[];
}

const navItems: NavItem[] = [
  { id: 'dashboard', nameKey: 'modules.dashboard', href: '/dashboard', icon: LayoutDashboard },
  { id: 'frontOffice', nameKey: 'modules.frontOffice', href: '/front-office', icon: ConciergeBell, badge: 'Kalender & List' },
  { id: 'roomAvailability', nameKey: 'modules.roomAvailability', href: '/room-availability', icon: BedDouble },
  { id: 'rates', nameKey: 'modules.rates', href: '/rates', icon: TrendingUp },
  { id: 'channels', nameKey: 'modules.channels', href: '/channels', icon: Share2, badge: 'Agoda' },
  { id: 'housekeeping', nameKey: 'modules.housekeeping', href: '/housekeeping', icon: Sparkles },
  {
    id: 'finance',
    nameKey: 'modules.finance',
    href: '/finance',
    icon: DollarSign,
    children: [
      { id: 'finance-journals', label: 'Jurnal', href: '/finance/journals', icon: BookOpen },
      { id: 'finance-coa', label: 'COA', href: '/finance/coa', icon: FolderTree },
      { id: 'finance-ota', label: 'Settlement OTA', href: '/finance/ota-settlement', icon: Receipt },
    ],
  },
  { id: 'bookingEngine', nameKey: 'modules.bookingEngine', href: '/book/hotel-winotosastro', icon: Globe, isExternal: true },
  { id: 'payments', nameKey: 'modules.payments', href: '/payments', icon: CreditCard },
  { id: 'crm', nameKey: 'modules.crm', href: '/crm', icon: Users },
  { id: 'otaContent', nameKey: 'modules.otaContent', href: '/ota-content', icon: ImageIcon },
  { id: 'reports', nameKey: 'modules.reports', href: '/reports', icon: BarChart3 },
  { id: 'settings', nameKey: 'modules.settings', href: '/settings', icon: Settings },
  { id: 'account', nameKey: 'modules.account', href: '/account', icon: ShieldCheck },
];

interface SidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({ mobileOpen = false, onCloseMobile }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const { t } = useI18n();
  const { isSuperAdmin } = useAuth();
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({
    finance: pathname.startsWith('/finance'),
  });

  const toggleMenu = (id: string, el?: HTMLElement | null) => {
    setExpandedMenus((prev) => {
      const next = !prev[id];
      if (next && el) {
        setTimeout(() => {
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }, 60);
      }
      return { ...prev, [id]: next };
    });
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const isCompact = !isMobileDrawer && collapsed;

    return (
      <>
        {/* Brand Header */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-sidebar-border/60 flex-shrink-0">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary text-white shadow-md flex-shrink-0">
              <Hotel className="w-5 h-5" />
            </div>
            {!isCompact && (
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-base tracking-tight truncate text-white">
                  Hospitality PMS
                </span>
                <span className="text-xs text-sidebar-foreground/60 truncate">
                  by AProject
                </span>
              </div>
            )}
          </div>
          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 rounded-lg text-sidebar-foreground/70 hover:text-white hover:bg-sidebar-accent transition-colors"
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="p-1.5 rounded-lg text-sidebar-foreground/70 hover:text-white hover:bg-sidebar-accent transition-colors"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Nav List */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scroll-smooth py-3 px-3 space-y-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/15 hover:[&::-webkit-scrollbar-thumb]:bg-white/30">
          {isSuperAdmin && (
            <Link
              href="/admin"
              onClick={isMobileDrawer ? onCloseMobile : undefined}
              className={cn(
                'group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-bold transition-all duration-150 mb-2 border',
                pathname.startsWith('/admin')
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                  : 'bg-amber-500/10 text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
              )}
              title={isCompact ? 'Super Admin Console' : undefined}
            >
              <Crown className="w-5 h-5 flex-shrink-0" />
              {!isCompact && <span className="flex-1 truncate">Super Admin</span>}
              {!isCompact && (
                <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-amber-400/20 uppercase">
                  All Hotels
                </span>
              )}
            </Link>
          )}

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname.startsWith(item.href) &&
              (item.href !== '/dashboard' || pathname === '/dashboard');

            if (item.children && item.children.length > 0) {
              const isExpanded = expandedMenus[item.id] ?? isActive;
              return (
                <div key={item.id} className="space-y-1">
                  {isCompact ? (
                    <Link
                      href={item.children[0].href}
                      className={cn(
                        'group flex items-center justify-center px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150',
                        isActive
                          ? 'bg-primary text-white shadow-sm'
                          : 'text-sidebar-foreground/70 hover:text-white hover:bg-sidebar-accent'
                      )}
                      title={t(item.nameKey)}
                    >
                      <Icon
                        className={cn(
                          'w-5 h-5 flex-shrink-0',
                          isActive
                            ? 'text-white'
                            : 'text-sidebar-foreground/60 group-hover:text-white'
                        )}
                      />
                    </Link>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={(e) => toggleMenu(item.id, e.currentTarget.parentElement)}
                        className={cn(
                          'w-full group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150',
                          isActive
                            ? 'bg-primary/15 text-white border border-primary/30'
                            : 'text-sidebar-foreground/70 hover:text-white hover:bg-sidebar-accent'
                        )}
                      >
                        <Icon
                          className={cn(
                            'w-5 h-5 flex-shrink-0',
                            isActive
                              ? 'text-primary'
                              : 'text-sidebar-foreground/60 group-hover:text-white'
                          )}
                        />
                        <span className="flex-1 text-left truncate">{t(item.nameKey)}</span>
                        <ChevronDown
                          className={cn(
                            'w-4 h-4 transition-transform duration-200',
                            isExpanded ? 'rotate-180' : ''
                          )}
                        />
                      </button>

                      {isExpanded && (
                        <div className="ml-4 pl-3 border-l border-sidebar-border/60 space-y-1">
                          {item.children.map((sub) => {
                            const SubIcon = sub.icon;
                            const isSubActive = pathname.startsWith(sub.href);
                            return (
                              <Link
                                key={sub.id}
                                href={sub.href}
                                onClick={isMobileDrawer ? onCloseMobile : undefined}
                                className={cn(
                                  'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-150',
                                  isSubActive
                                    ? 'bg-primary text-white shadow-xs'
                                    : 'text-sidebar-foreground/70 hover:text-white hover:bg-sidebar-accent'
                                )}
                              >
                                <SubIcon className="w-4 h-4 flex-shrink-0" />
                                <span className="truncate">{sub.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={item.id}
                href={item.href}
                target={item.isExternal ? '_blank' : undefined}
                onClick={isMobileDrawer ? onCloseMobile : undefined}
                className={cn(
                  'group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150',
                  isActive
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-sidebar-foreground/70 hover:text-white hover:bg-sidebar-accent'
                )}
                title={isCompact ? t(item.nameKey) : undefined}
              >
                <Icon
                  className={cn(
                    'w-5 h-5 flex-shrink-0 transition-transform group-hover:scale-105',
                    isActive
                      ? 'text-white'
                      : 'text-sidebar-foreground/60 group-hover:text-white'
                  )}
                />
                {!isCompact && <span className="flex-1 truncate">{t(item.nameKey)}</span>}
                {!isCompact && item.badge && (
                  <span
                    className={cn(
                      'text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider',
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-primary/20 text-primary-foreground border border-primary/30'
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {/* Footer Status Pill */}
        {!isCompact && (
          <div className="p-4 border-t border-sidebar-border/60 bg-sidebar-accent/30 text-xs flex-shrink-0">
            <div className="flex items-center justify-between text-sidebar-foreground/70">
              <span className="font-semibold text-white">Channel Manager</span>
              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium text-[11px]">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Agoda Live
              </span>
            </div>
            <p className="mt-1 text-[11px] text-sidebar-foreground/50 truncate">
              Winotosastro Surakarta
            </p>
          </div>
        )}
      </>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:flex relative flex-col h-full min-h-0 bg-sidebar text-sidebar-foreground border-r border-sidebar-border transition-all duration-300 ease-in-out z-30 select-none',
          collapsed ? 'w-20' : 'w-64'
        )}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs animate-in fade-in"
            onClick={onCloseMobile}
          />
          <aside className="relative flex flex-col w-72 max-w-[85vw] h-full min-h-0 bg-sidebar text-sidebar-foreground border-r border-sidebar-border shadow-2xl z-10 animate-in slide-in-from-left duration-200 select-none">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
}
