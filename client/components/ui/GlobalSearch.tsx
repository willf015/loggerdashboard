import React, { useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, FileText, Zap, Map as MapIcon, Network, Settings, Grid3X3, Folder, X, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface SearchResult {
  id: string;
  title: string;
  description: string;
  type: 'page' | 'unit';
  path?: string;
  icon?: React.ReactNode;
  badge?: string;
}

interface GlobalSearchProps {
  units: Map<string, any>;
  className?: string;
}

const PAGES = [
  {
    id: 'dashboard',
    title: 'Dashboard',
    description: 'Main dashboard overview',
    type: 'page' as const,
    path: '/',
    icon: <Grid3X3 className="w-4 h-4" />,
  },
  {
    id: 'unit-view',
    title: 'Unit View',
    description: 'Detailed unit information',
    type: 'page' as const,
    path: '/unit-view',
    icon: <Grid3X3 className="w-4 h-4" />,
  },
  {
    id: 'map-view',
    title: 'Map View',
    description: 'Real-time unit tracking on map',
    type: 'page' as const,
    path: '/map-view',
    icon: <MapIcon className="w-4 h-4" />,
  },
  {
    id: 'network-view',
    title: 'Network View',
    description: 'Message timeline and network activity',
    type: 'page' as const,
    path: '/network-view',
    icon: <Network className="w-4 h-4" />,
  },
  {
    id: 'unit-builder',
    title: 'Unit Builder',
    description: 'Configure custom systems from kit library',
    type: 'page' as const,
    path: '/unit-builder',
    icon: <Wrench className="w-4 h-4" />,
  },
  {
    id: 'all-logs',
    title: 'All Logs',
    description: 'Search and view all system logs',
    type: 'page' as const,
    path: '/all-logs',
    icon: <FileText className="w-4 h-4" />,
  },
  {
    id: 'system-config',
    title: 'System Config',
    description: 'System configuration and settings',
    type: 'page' as const,
    path: '/system-config',
    icon: <Settings className="w-4 h-4" />,
  },
  {
    id: 'settings',
    title: 'Settings',
    description: 'Application settings',
    type: 'page' as const,
    path: '/settings',
    icon: <Settings className="w-4 h-4" />,
  },
];

export function GlobalSearch({ units, className }: GlobalSearchProps) {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  const results = useMemo(() => {
    if (!searchQuery.trim()) {
      return [];
    }

    const query = searchQuery.toLowerCase();
    const unitResults: SearchResult[] = [];
    const pageResults: SearchResult[] = [];

    // Search pages
    PAGES.forEach((page) => {
      if (
        page.title.toLowerCase().includes(query) ||
        page.description.toLowerCase().includes(query)
      ) {
        pageResults.push(page);
      }
    });

    // Search units
    units.forEach((unit, unitId) => {
      if (unitId.toLowerCase().includes(query)) {
        unitResults.push({
          id: unitId,
          title: unitId,
          description: `Unit • ${unit.type || 'Unknown'}`,
          type: 'unit',
          path: `/unit/${unitId}`,
          icon: <Zap className="w-4 h-4" />,
          badge: unit.type,
        });
      }
    });

    return [...pageResults, ...unitResults];
  }, [searchQuery, units]);

  const handleSelect = useCallback((result: SearchResult) => {
    if (result.path) {
      navigate(result.path);
      setSearchQuery('');
      setIsOpen(false);
    }
  }, [navigate]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen || results.length === 0) {
      if (e.key === 'Enter' && searchQuery.trim()) {
        setIsOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev < results.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1));
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0) {
          handleSelect(results[selectedIndex]);
        }
        break;
      case 'Escape':
        setIsOpen(false);
        setSelectedIndex(-1);
        break;
    }
  };

  const handleClear = () => {
    setSearchQuery('');
    setIsOpen(false);
    setSelectedIndex(-1);
  };

  return (
    <div className={cn('relative w-full max-w-md', className)}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
        <Input
          type="text"
          placeholder="Search pages, units..."
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setIsOpen(true);
            setSelectedIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => searchQuery && setIsOpen(true)}
          className="pl-10 pr-10"
        />
        {searchQuery && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClear}
            className="absolute right-1 top-1/2 transform -translate-y-1/2 h-6 w-6 p-0 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <X className="w-4 h-4" />
          </Button>
        )}
      </div>

      {isOpen && results.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg z-50 max-h-96 overflow-y-auto">
          <div className="py-1">
            {results.map((result, index) => (
              <button
                key={`${result.type}-${result.id}`}
                className={cn(
                  'w-full text-left px-4 py-3 flex items-center justify-between hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors',
                  index === selectedIndex && 'bg-blue-50 dark:bg-blue-900/30'
                )}
                onClick={() => handleSelect(result)}
                onMouseEnter={() => setSelectedIndex(index)}
              >
                <div className="flex items-center space-x-3 flex-1 min-w-0">
                  {result.icon && (
                    <div className="flex-shrink-0 text-slate-400">
                      {result.icon}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {result.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {result.description}
                    </div>
                  </div>
                </div>
                {result.badge && (
                  <div className="ml-2 flex-shrink-0">
                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 capitalize">
                      {result.badge}
                    </span>
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {isOpen && searchQuery && results.length === 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg z-50 p-4 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No results found for "{searchQuery}"
          </p>
        </div>
      )}
    </div>
  );
}
