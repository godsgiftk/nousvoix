import React from 'react';
import { PWAInstallButton } from './PWAInstallButton';

export type ActiveTab = 'library' | 'audio' | 'studio' | 'wallet' | 'admin';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  isSignedIn: boolean;
  onAuthAction: () => void;
  authBusy: boolean;
  showAdminTab?: boolean;
}

const PUBLIC_NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'library', label: 'Library' },
  { id: 'audio', label: 'Audio' },
  { id: 'studio', label: 'Writer Studio' },
  { id: 'wallet', label: 'Wallet' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  isSignedIn,
  onAuthAction,
  authBusy,
  showAdminTab = false,
}) => {
  const navItems = showAdminTab
    ? [...PUBLIC_NAV_ITEMS, { id: 'admin' as ActiveTab, label: 'Admin' }]
    : PUBLIC_NAV_ITEMS;
  return (
    <header className="sticky top-0 z-30 bg-[#FBF9F5]/95 backdrop-blur-sm border-b border-[#E2DACB]">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onSelectTab('library')}
          className="font-display text-xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer"
        >
          NousVoix
        </button>

        <nav className="hidden md:flex items-center gap-7" aria-label="Primary">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
                  isActive
                    ? 'text-[#14532D] border-[#14532D]'
                    : 'text-[#575049] border-transparent hover:text-[#1C1917] hover:border-[#D6CEBE]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            disabled={authBusy}
            onClick={onAuthAction}
            className="px-4 py-2 text-xs font-medium bg-[#14532D] text-white rounded-md hover:bg-[#0F3F22] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {authBusy ? 'Connecting...' : isSignedIn ? 'Sign Out' : 'Sign In'}
          </button>
        </div>
      </div>

      <nav
        className="md:hidden flex items-center justify-around border-t border-[#E2DACB] px-3 py-2 bg-[#FBF9F5]"
        aria-label="Mobile"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`text-xs font-medium px-2 py-1 whitespace-nowrap shrink-0 ${
                isActive ? 'text-[#14532D] underline underline-offset-4' : 'text-[#575049]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
