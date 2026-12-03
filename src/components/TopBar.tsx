import React from 'react';
import { Menu } from 'lucide-react';
import { UserRole } from '../domain/types';

export function TopBar({
  breadcrumb,
  activeRole,
  onChangeRole,
  onPrimaryAction,
  onOpenMobileMenu,
  onSwitchToClientPortal,
}: {
  breadcrumb: string;
  activeRole: UserRole;
  onChangeRole: (role: UserRole) => void;
  onPrimaryAction: () => void;
  onOpenMobileMenu: () => void;
  onSwitchToClientPortal?: () => void;
}) {
  return (
    <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 rounded-md focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="hidden sm:block text-sm font-medium text-slate-900 truncate">{breadcrumb}</div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <div className="flex items-center gap-2">
          <label htmlFor="role-switcher" className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
            Active Role
          </label>
          <select
            id="role-switcher"
            value={activeRole}
            onChange={(e) => onChangeRole(e.target.value as UserRole)}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {Object.values(UserRole).map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
        </div>

        {onSwitchToClientPortal && (
          <button
            type="button"
            onClick={onSwitchToClientPortal}
            className="hidden md:inline-flex px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            Client Portal
          </button>
        )}

        <button
          type="button"
          onClick={onPrimaryAction}
          className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          What-If Simulator
        </button>
      </div>
    </header>
  );
}
