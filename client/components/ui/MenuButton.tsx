import React from 'react';
import { cn } from '@/lib/utils';

interface MenuButtonProps {
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
}

export function MenuButton({ label, icon, active = false, onClick }: MenuButtonProps) {
  return (
    <button onClick={onClick} className="relative group/item w-full">
      <div className={cn(
        'flex items-center space-x-3 p-3 rounded-lg text-sm font-medium transition-colors justify-center group-hover:justify-start',
        active
          ? 'bg-blue-50 dark:bg-blue-900 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-700'
          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
      )}>
        <span className="w-5 h-5 flex-shrink-0">{icon}</span>
        <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 whitespace-nowrap overflow-hidden">{label}</span>
      </div>

      <div className="absolute left-full top-0 ml-2 px-2 py-1 bg-gray-800 dark:bg-gray-900 text-white text-xs rounded opacity-0 group-hover/item:opacity-0 group/item:hover:opacity-100 group-hover:opacity-0 pointer-events-none z-50 transition-opacity whitespace-nowrap">
        {label}
      </div>
    </button>
  );
}

export default MenuButton;
