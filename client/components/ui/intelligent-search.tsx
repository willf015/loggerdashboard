import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Search, X, Clock, Filter } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SearchFilters } from '@/components/ui/search-filters';
import {
  LogEntry,
  SearchQuery,
  SearchSuggestion,
  parseSearchQuery,
  generateSearchSuggestions,
  filterLogs,
  getSearchHistory,
  saveSearchToHistory,
  getPopularSearchPatterns,
  COMMON_SEARCH_PATTERNS
} from '@/lib/log-search';

interface FilterOptions {
  messageTypes: string[];
  unitIds: string[];
  dateRange?: {
    start?: string;
    end?: string;
  };
  fieldFilters: {
    [field: string]: {
      min?: number;
      max?: number;
      values?: string[];
    };
  };
}

interface IntelligentSearchProps {
  logs: LogEntry[];
  onResultsChange: (filteredLogs: LogEntry[], query: SearchQuery) => void;
  placeholder?: string;
  className?: string;
}

export function IntelligentSearch({
  logs,
  onResultsChange,
  placeholder = "Search logs... Try 'type:GpsMessage', 'battery:>3.5', 'unit:3-02'",
  className
}: IntelligentSearchProps) {
  const [inputValue, setInputValue] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [activeFilters, setActiveFilters] = useState<SearchQuery>({});
  const [filterOptions, setFilterOptions] = useState<FilterOptions>({
    messageTypes: [],
    unitIds: [],
    fieldFilters: {}
  });
  
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Load search history on mount
  useEffect(() => {
    setSearchHistory(getSearchHistory());
  }, []);

  // Generate suggestions when input changes
  useEffect(() => {
    if (inputValue.trim()) {
      const newSuggestions = generateSearchSuggestions(inputValue, logs, 8);
      setSuggestions(newSuggestions);
    } else {
      // Show popular patterns, common patterns, and recent searches when input is empty
      const suggestions: SearchSuggestion[] = [];

      // Add popular search patterns based on usage
      const popularPatterns = getPopularSearchPatterns(3);
      suggestions.push(...popularPatterns);

      // Add common search patterns
      suggestions.push(...COMMON_SEARCH_PATTERNS.slice(0, 3));

      // Add recent search history
      const history = getSearchHistory();
      const historySuggestions: SearchSuggestion[] = history.slice(0, 4).map(query => ({
        type: 'value',
        label: query,
        value: query,
        description: 'From search history',
        category: 'Recent Searches'
      }));
      suggestions.push(...historySuggestions);

      setSuggestions(suggestions.slice(0, 10)); // Limit total suggestions
    }
    setSelectedIndex(-1);
  }, [inputValue, logs]);

  // Apply search and update results
  const applySearch = useCallback((queryString: string, additionalFilters?: FilterOptions) => {
    let query = parseSearchQuery(queryString);

    // Merge with filter panel selections
    const filtersToUse = additionalFilters || filterOptions;
    if (filtersToUse.messageTypes.length > 0) {
      query.messageType = filtersToUse.messageTypes[0]; // For now, use first selected type
    }
    if (filtersToUse.unitIds.length > 0) {
      query.unitId = filtersToUse.unitIds[0]; // For now, use first selected unit
    }

    // Apply field filters
    if (Object.keys(filtersToUse.fieldFilters).length > 0) {
      if (!query.fields) query.fields = {};
      Object.entries(filtersToUse.fieldFilters).forEach(([field, filter]) => {
        if (filter.min !== undefined || filter.max !== undefined) {
          query.fields![field] = { min: filter.min, max: filter.max };
        }
      });
    }

    const filteredLogs = filterLogs(logs, query);

    setActiveFilters(query);
    onResultsChange(filteredLogs, query);

    if (queryString.trim()) {
      saveSearchToHistory(queryString);
      setSearchHistory(getSearchHistory());
    }
  }, [logs, onResultsChange, filterOptions]);

  // Handle filter panel changes
  const handleFiltersChange = useCallback((newFilters: FilterOptions) => {
    setFilterOptions(newFilters);
    applySearch(inputValue, newFilters);
  }, [inputValue, applySearch]);

  // Handle input changes
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setInputValue(value);
    setIsOpen(true);
    
    // Apply search in real-time
    applySearch(value);
  };

  // Handle suggestion selection
  const handleSuggestionSelect = (suggestion: SearchSuggestion) => {
    let newValue: string;
    
    if (suggestion.type === 'field') {
      // For field suggestions, append to current input
      newValue = suggestion.value;
    } else if (suggestion.type === 'operator') {
      // Replace the current field:value with the operator version
      newValue = suggestion.value;
    } else {
      // For other types, use the suggestion value directly
      newValue = suggestion.value;
    }
    
    setInputValue(newValue);
    setIsOpen(false);
    applySearch(newValue);
    
    // Focus back to input for continued typing
    if (suggestion.type === 'field') {
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex(prev => 
          prev < suggestions.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex(prev => prev > 0 ? prev - 1 : -1);
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0 && suggestions[selectedIndex]) {
          handleSuggestionSelect(suggestions[selectedIndex]);
        } else {
          setIsOpen(false);
        }
        break;
      case 'Escape':
        setIsOpen(false);
        setSelectedIndex(-1);
        break;
    }
  };

  // Clear search
  const handleClear = () => {
    setInputValue('');
    setActiveFilters({});
    setIsOpen(false);
    applySearch('');
  };

  // Remove individual filter
  const removeFilter = (filterType: string, filterValue?: string) => {
    const newFilters = { ...activeFilters };
    
    switch (filterType) {
      case 'messageType':
        delete newFilters.messageType;
        break;
      case 'unitId':
        delete newFilters.unitId;
        break;
      case 'field':
        if (filterValue && newFilters.fields) {
          delete newFilters.fields[filterValue];
          if (Object.keys(newFilters.fields).length === 0) {
            delete newFilters.fields;
          }
        }
        break;
    }
    
    // Reconstruct input value from remaining filters
    const parts: string[] = [];
    if (newFilters.messageType) parts.push(`type:${newFilters.messageType}`);
    if (newFilters.unitId) parts.push(`unit:${newFilters.unitId}`);
    if (newFilters.fields) {
      Object.entries(newFilters.fields).forEach(([field, value]) => {
        if (typeof value === 'object' && ('min' in value || 'max' in value)) {
          if (value.min !== undefined && value.max !== undefined) {
            parts.push(`${field}:${value.min}-${value.max}`);
          } else if (value.min !== undefined) {
            parts.push(`${field}:>${value.min}`);
          } else if (value.max !== undefined) {
            parts.push(`${field}:<${value.max}`);
          }
        } else {
          parts.push(`${field}:${value}`);
        }
      });
    }
    if (newFilters.text) parts.push(newFilters.text);
    
    const newInputValue = parts.join(' ');
    setInputValue(newInputValue);
    setActiveFilters(newFilters);
    applySearch(newInputValue);
  };

  // Group suggestions by category
  const groupedSuggestions = suggestions.reduce((groups, suggestion) => {
    const category = suggestion.category || 'Other';
    if (!groups[category]) groups[category] = [];
    groups[category].push(suggestion);
    return groups;
  }, {} as Record<string, SearchSuggestion[]>);

  // Count active filters
  const activeFilterCount = 
    (activeFilters.messageType ? 1 : 0) +
    (activeFilters.unitId ? 1 : 0) +
    (activeFilters.fields ? Object.keys(activeFilters.fields).length : 0) +
    (activeFilters.dateRange ? 1 : 0);

  return (
    <div className={cn("relative", className)}>
      {/* Search Input with Filters */}
      <div className="flex space-x-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-4 h-4" />
          <Input
            ref={inputRef}
            type="text"
            placeholder={placeholder}
            value={inputValue}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onFocus={() => setIsOpen(true)}
            className={cn(
              "pl-10 pr-20",
              activeFilterCount > 0 && "border-blue-300 dark:border-blue-600"
            )}
          />
          <div className="absolute right-2 top-1/2 transform -translate-y-1/2 flex items-center space-x-1">
            {activeFilterCount > 0 && (
              <Badge variant="secondary" className="text-xs px-1.5 py-0.5">
                <Filter className="w-3 h-3 mr-1" />
                {activeFilterCount}
              </Badge>
            )}
            {inputValue && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClear}
                className="h-6 w-6 p-0 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <X className="w-3 h-3" />
              </Button>
            )}
          </div>
        </div>
        <SearchFilters
          logs={logs}
          onFiltersChange={handleFiltersChange}
        />
      </div>

      {/* Active Filters */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap gap-1 mt-2">
          {activeFilters.messageType && (
            <Badge 
              variant="outline" 
              className="text-xs"
            >
              Type: {activeFilters.messageType}
              <button
                onClick={() => removeFilter('messageType')}
                className="ml-1 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-full"
              >
                <X className="w-3 h-3" />
              </button>
            </Badge>
          )}
          {activeFilters.unitId && (
            <Badge 
              variant="outline" 
              className="text-xs"
            >
              Unit: {activeFilters.unitId}
              <button
                onClick={() => removeFilter('unitId')}
                className="ml-1 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-full"
              >
                <X className="w-3 h-3" />
              </button>
            </Badge>
          )}
          {activeFilters.fields && Object.entries(activeFilters.fields).map(([field, value]) => (
            <Badge 
              key={field}
              variant="outline" 
              className="text-xs"
            >
              {field}: {typeof value === 'object' ? 
                (value.min !== undefined && value.max !== undefined ? `${value.min}-${value.max}` :
                 value.min !== undefined ? `>${value.min}` : `<${value.max}`) : 
                String(value)}
              <button
                onClick={() => removeFilter('field', field)}
                className="ml-1 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-full"
              >
                <X className="w-3 h-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}

      {/* Suggestions Dropdown */}
      {isOpen && suggestions.length > 0 && (
        <div
          ref={dropdownRef}
          className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md shadow-lg z-50 max-h-80 overflow-y-auto"
        >
          {Object.entries(groupedSuggestions).map(([category, categorySuggestions]) => (
            <div key={category}>
              <div className="px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-700">
                {category}
              </div>
              {categorySuggestions.map((suggestion, index) => {
                const globalIndex = suggestions.findIndex(s => s === suggestion);
                return (
                  <button
                    key={`${category}-${index}`}
                    className={cn(
                      "w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 border-b border-slate-50 dark:border-slate-700 last:border-b-0",
                      globalIndex === selectedIndex && "bg-blue-50 dark:bg-blue-900/50"
                    )}
                    onClick={() => handleSuggestionSelect(suggestion)}
                    onMouseEnter={() => setSelectedIndex(globalIndex)}
                  >
                    <div className="flex items-center space-x-2">
                      {suggestion.type === 'value' && <Clock className="w-3 h-3 text-slate-400" />}
                      <div className="flex-1">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {suggestion.label}
                        </div>
                        {suggestion.description && (
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {suggestion.description}
                          </div>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 font-mono">
                        {suggestion.value}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
