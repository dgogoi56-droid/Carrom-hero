import React from 'react';
import { Home, Trophy, Radio, Users, User, Shield, Scale } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface BottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, setActiveTab }) => {
  const { currentRole } = useAuth();

  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'tournaments', label: 'Tournaments', icon: Trophy },
    { id: 'live', label: 'Live', icon: Radio },
    { id: 'players', label: 'Players', icon: Users },
    {
      id:
        currentRole === 'organiser'
          ? 'organiser'
          : currentRole === 'referee'
          ? 'referee'
          : currentRole === 'superadmin'
          ? 'admin'
          : 'profile',
      label:
        currentRole === 'organiser'
          ? 'Host'
          : currentRole === 'referee'
          ? 'Umpire'
          : currentRole === 'superadmin'
          ? 'Admin'
          : 'Profile',
      icon:
        currentRole === 'organiser'
          ? Trophy
          : currentRole === 'referee'
          ? Scale
          : currentRole === 'superadmin'
          ? Shield
          : User
    }
  ];

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 w-full max-w-full bg-[#0F1218]/95 backdrop-blur-lg border-t border-white/[0.08] text-slate-400 select-none pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-md mx-auto flex items-center justify-around h-16 px-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex-1 min-w-0 flex flex-col items-center justify-center py-1 px-0.5 transition-colors relative ${
                isActive ? 'text-amber-400 font-semibold' : 'hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[10px] sm:text-[11px] mt-1 tracking-tight truncate max-w-full">
                {item.label}
              </span>
              {isActive && (
                <span className="absolute bottom-1 w-6 h-0.5 bg-amber-400 rounded-full" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
