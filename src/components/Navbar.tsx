import React, { useEffect, useState } from 'react';
import {
  Bell,
  Search,
  LogIn,
  LogOut,
  ChevronDown,
  Check
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CarromDbService } from '../firebase/db';
import { NotificationItem } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  onSearch?: (query: string) => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenProfile?: () => void;
  onSelectNotification?: (notif: NotificationItem) => void;
}

const getInitials = (name: string) =>
  name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export const Navbar: React.FC<NavbarProps> = ({
  onSearch,
  setActiveTab,
  onOpenProfile,
  onSelectNotification
}) => {
  const {
    currentUser,
    isCloudAuthenticated,
    authError,
    clearAuthError,
    currentRole,
    switchRole,
    switchPersona,
    signInWithGoogle,
    signOut,
    allPersonas
  } = useAuth();

  const [showPersonaDropdown, setShowPersonaDropdown] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [searchVal, setSearchVal] = useState('');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    const unsub = CarromDbService.subscribeNotifications(
      currentUser?.uid,
      currentUser?.displayName,
      (list) => setNotifications(list)
    );
    return () => unsub();
  }, [currentUser?.uid, currentUser?.displayName]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearch) onSearch(searchVal);
  };

  return (
    <header className="sticky top-0 z-40 w-full max-w-full bg-[#0F1218]/95 backdrop-blur-md border-b border-white/[0.08] text-slate-100 select-none">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
        {/* Brand Logo */}
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="flex items-center gap-2 sm:gap-3 cursor-pointer min-w-0 text-left focus:outline-none"
        >
          <div className="h-8 w-11 sm:h-10 sm:w-14 rounded-lg overflow-hidden bg-[#181818] border border-amber-400/25 shrink-0">
            <img
              src="/assets/aistudio/1794627208722_c0b7a2d5.png"
              alt="CARROMHERO logo"
              className="w-full h-full object-cover object-center scale-[1.45]"
            />
          </div>
          <span className="font-display font-extrabold text-sm sm:text-lg tracking-tight text-white whitespace-nowrap truncate">
            CARROM<span className="text-amber-400">HERO</span>
          </span>
        </button>

        {/* Global Search Bar (Desktop) */}
        <form
          onSubmit={handleSearchSubmit}
          className="hidden md:flex flex-1 max-w-md relative"
        >
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search tournaments, players, or rules..."
            value={searchVal}
            onChange={(e) => {
              setSearchVal(e.target.value);
              if (onSearch) onSearch(e.target.value);
            }}
            className="w-full bg-[#151922] border border-white/[0.08] rounded-lg pl-10 pr-4 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400/60 transition-colors"
          />
        </form>

        {/* Right Controls: Install App, Role Switcher, Notifications, Auth, Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <PWAInstallButton />

          {/* Persona / Role Switcher */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowPersonaDropdown(!showPersonaDropdown);
                setShowNotifications(false);
              }}
              className="flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#151922] border border-white/[0.08] hover:border-white/20 text-[11px] sm:text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
              title="Switch active role or persona"
            >
              <span className="hidden sm:inline text-slate-400">Role:</span>
              <span className="capitalize text-white font-semibold">{currentRole}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {showPersonaDropdown && (
              <div className="fixed left-3 right-3 top-15 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-72 bg-[#141820] border border-white/10 rounded-xl shadow-2xl p-2 z-50 text-xs">
                <div className="px-3 py-2 text-[11px] font-semibold text-slate-400 border-b border-white/[0.06]">
                  Switch Active Persona
                </div>

                <div className="py-1 space-y-1">
                  {allPersonas.map((persona) => {
                    const isSelected = currentUser?.uid === persona.uid;
                    return (
                      <button
                        key={persona.uid}
                        type="button"
                        onClick={() => {
                          switchPersona(persona.uid);
                          setShowPersonaDropdown(false);
                        }}
                        className={`w-full flex items-center justify-between p-2 rounded-lg text-left transition-colors ${
                          isSelected
                            ? 'bg-amber-500/15 text-white border border-amber-400/30'
                            : 'hover:bg-white/[0.05] text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {persona.photoURL ? (
                            <img
                              src={persona.photoURL}
                              alt={persona.displayName}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full object-cover border border-white/10 shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-slate-800 border border-white/10 flex items-center justify-center text-[10px] font-bold text-slate-200 shrink-0">
                              {getInitials(persona.displayName)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-xs leading-tight truncate">
                              {persona.displayName}
                            </div>
                            <div className="text-[11px] text-slate-400 capitalize">{persona.role}</div>
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-white/[0.06] px-2 py-1">
                  <div className="text-[11px] text-slate-400 font-medium mb-1.5">Quick Role</div>
                  <div className="grid grid-cols-2 gap-1 text-[11px]">
                    {(['player', 'organiser', 'referee', 'superadmin'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          switchRole(r);
                          setShowPersonaDropdown(false);
                        }}
                        className="px-2 py-1.5 bg-white/[0.04] hover:bg-white/[0.09] rounded-md text-slate-200 capitalize text-left transition-colors"
                      >
                        {r === 'superadmin' ? 'Super Admin' : r}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowNotifications(!showNotifications);
                setShowPersonaDropdown(false);
              }}
              aria-label="Notifications"
              className="p-2 rounded-lg bg-[#151922] border border-white/[0.08] hover:border-white/20 text-slate-300 relative transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px] tabular-nums flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="fixed left-3 right-3 top-15 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 bg-[#141820] border border-white/10 rounded-xl shadow-2xl p-3 z-50 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
                  <span className="font-semibold text-white">Notifications</span>
                  <span className="text-[11px] text-slate-400 tabular-nums">{unreadCount} unread</span>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-2 py-2">
                  {notifications.length === 0 ? (
                    <div className="text-center py-4 text-slate-500">No notifications yet.</div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => {
                          CarromDbService.markNotificationRead(n.id);
                          setShowNotifications(false);
                          onSelectNotification?.(n);
                        }}
                        className={`p-2.5 rounded-lg border transition-colors cursor-pointer ${
                          n.isRead
                            ? 'bg-transparent border-white/[0.06] text-slate-400 hover:bg-white/[0.03]'
                            : 'bg-amber-500/10 border-amber-400/25 text-slate-200 hover:bg-amber-500/15'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">{n.title}</span>
                          {!n.isRead && (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{n.message}</p>
                        {n.link && (
                          <div className="text-[10px] font-semibold text-amber-400 mt-1">
                            View Event Draw →
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Cloud Auth Controls */}
          {!isCloudAuthenticated ? (
            <button
              type="button"
              onClick={signInWithGoogle}
              className="flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] sm:text-xs transition-colors whitespace-nowrap shrink-0"
              title="Sign in with Google to sync tournaments, scores, and registrations"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={signOut}
              className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#151922] border border-white/[0.08] hover:border-white/20 text-slate-200 font-medium text-xs transition-colors whitespace-nowrap shrink-0"
              title="Signed in with Google. Click to sign out."
            >
              <LogOut className="w-3.5 h-3.5 text-slate-400" />
              <span>Sign Out</span>
            </button>
          )}

          {/* Current User Avatar */}
          {currentUser && (
            <button
              type="button"
              onClick={() => {
                if (onOpenProfile) onOpenProfile();
              }}
              className="flex items-center rounded-full p-0.5 hover:ring-2 hover:ring-amber-400/40 transition-all shrink-0"
              aria-label="Open player profile"
            >
              {currentUser.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={currentUser.displayName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-white/15"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-slate-800 border border-white/15 flex items-center justify-center text-xs font-bold text-slate-200">
                  {getInitials(currentUser.displayName)}
                </div>
              )}
            </button>
          )}
        </div>
      </div>

      {authError && (
        <div className="bg-rose-950/90 border-t border-rose-500/30 px-3 sm:px-4 py-2 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-2 max-w-7xl mx-auto">
          <span className="min-w-0 break-words">Google sign-in notice: {authError}</span>
          <button
            type="button"
            onClick={clearAuthError}
            className="text-rose-300 hover:text-white font-semibold shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
    </header>
  );
};
