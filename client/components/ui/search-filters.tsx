import React, { useState, useEffect } from 'react';
import { Filter, X, Calendar, User, MessageSquare, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { LogEntry, MESSAGE_TYPES } from '@/lib/log-search';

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

interface SearchFiltersProps {
  logs: LogEntry[];
  onFiltersChange: (filters: FilterOptions) => void;
  className?: string;
}

export function SearchFilters({ logs, onFiltersChange, className }: SearchFiltersProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [filters, setFilters] = useState<FilterOptions>({
    messageTypes: [],
    unitIds: [],
    fieldFilters: {}
  });

  // Extract available filter options from logs
  const [availableOptions, setAvailableOptions] = useState({
    messageTypes: [] as string[],
    unitIds: [] as string[],
    fieldValues: {} as Record<string, Set<string>>
  });

  useEffect(() => {
    // Extract unique message types
    const messageTypes = [...new Set(logs.map(log => log.msg?.type_).filter(Boolean))].sort();
    
    // Extract unique unit IDs
    const unitIds = [...new Set(logs.map(log => log.origin?.id).filter(Boolean))].sort();
    
    // Extract field values for string fields
    const fieldValues: Record<string, Set<string>> = {};
    
    logs.forEach(log => {
      if (!log.msg) return;
      
      Object.entries(MESSAGE_TYPES).forEach(([messageType, config]) => {
        if (log.msg!.type_ === messageType) {
          Object.entries(config.fields).forEach(([field, fieldConfig]) => {
            if (fieldConfig.type === 'string' && log.msg![field]) {
              if (!fieldValues[field]) fieldValues[field] = new Set();
              fieldValues[field].add(String(log.msg![field]));
            }
          });
        }
      });
    });

    setAvailableOptions({ messageTypes, unitIds, fieldValues });
  }, [logs]);

  // Update filters and notify parent
  const updateFilters = (newFilters: FilterOptions) => {
    setFilters(newFilters);
    onFiltersChange(newFilters);
  };

  // Toggle message type filter
  const toggleMessageType = (messageType: string) => {
    const newTypes = filters.messageTypes.includes(messageType)
      ? filters.messageTypes.filter(t => t !== messageType)
      : [...filters.messageTypes, messageType];
    
    updateFilters({ ...filters, messageTypes: newTypes });
  };

  // Toggle unit ID filter
  const toggleUnitId = (unitId: string) => {
    const newIds = filters.unitIds.includes(unitId)
      ? filters.unitIds.filter(id => id !== unitId)
      : [...filters.unitIds, unitId];
    
    updateFilters({ ...filters, unitIds: newIds });
  };

  // Update field filter
  const updateFieldFilter = (field: string, update: Partial<{ min?: number; max?: number; values?: string[] }>) => {
    const newFieldFilters = { ...filters.fieldFilters };
    
    if (!newFieldFilters[field]) {
      newFieldFilters[field] = {};
    }
    
    Object.assign(newFieldFilters[field], update);
    
    // Remove empty filters
    if (Object.keys(newFieldFilters[field]).length === 0 || 
        (newFieldFilters[field].values && newFieldFilters[field].values!.length === 0)) {
      delete newFieldFilters[field];
    }
    
    updateFilters({ ...filters, fieldFilters: newFieldFilters });
  };

  // Clear all filters
  const clearAllFilters = () => {
    updateFilters({
      messageTypes: [],
      unitIds: [],
      fieldFilters: {}
    });
  };

  // Count active filters
  const activeFilterCount = 
    filters.messageTypes.length + 
    filters.unitIds.length + 
    Object.keys(filters.fieldFilters).length +
    (filters.dateRange ? 1 : 0);

  return (
    <div className={cn("", className)}>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className={cn(
              "flex items-center space-x-2",
              activeFilterCount > 0 && "border-blue-300 dark:border-blue-600 bg-blue-50 dark:bg-blue-900/20"
            )}
          >
            <Filter className="w-4 h-4" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <Badge variant="secondary" className="ml-1 px-1.5 py-0.5 text-xs">
                {activeFilterCount}
              </Badge>
            )}
            <ChevronDown className="w-4 h-4" />
          </Button>
        </PopoverTrigger>
        
        <PopoverContent className="w-80 p-0" align="start">
          <div className="p-4 border-b">
            <div className="flex items-center justify-between">
              <h4 className="font-medium">Search Filters</h4>
              {activeFilterCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearAllFilters}
                  className="h-auto p-1 text-xs"
                >
                  Clear All
                </Button>
              )}
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {/* Message Types */}
            <Collapsible defaultOpen className="border-b">
              <CollapsibleTrigger className="flex items-center justify-between w-full p-3 hover:bg-slate-50 dark:hover:bg-slate-800">
                <div className="flex items-center space-x-2">
                  <MessageSquare className="w-4 h-4 text-slate-500" />
                  <span className="text-sm font-medium">Message Types</span>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-500" />
              </CollapsibleTrigger>
              <CollapsibleContent className="px-3 pb-3">
                <div className="space-y-2">
                  {availableOptions.messageTypes.map(messageType => {
                    const config = MESSAGE_TYPES[messageType as keyof typeof MESSAGE_TYPES];
                    const count = logs.filter(log => log.msg?.type_ === messageType).length;
                    
                    return (
                      <div key={messageType} className="flex items-center space-x-2">
                        <Checkbox
                          id={`type-${messageType}`}
                          checked={filters.messageTypes.includes(messageType)}
                          onCheckedChange={() => toggleMessageType(messageType)}
                        />
                        <Label
                          htmlFor={`type-${messageType}`}
                          className="text-xs cursor-pointer flex-1"
                        >
                          {config?.label || messageType}
                        </Label>
                        <span className="text-xs text-slate-500">({count})</span>
                      </div>
                    );
                  })}
                </div>
              </CollapsibleContent>
            </Collapsible>

            {/* Unit IDs */}
            <Collapsible defaultOpen className="border-b">
              <CollapsibleTrigger className="flex items-center justify-between w-full p-3 hover:bg-slate-50 dark:hover:bg-slate-800">
                <div className="flex items-center space-x-2">
                  <User className="w-4 h-4 text-slate-500" />
                  <span className="text-sm font-medium">Units</span>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-500" />
              </CollapsibleTrigger>
              <CollapsibleContent className="px-3 pb-3">
                <div className="space-y-2">
                  {availableOptions.unitIds.map(unitId => {
                    const count = logs.filter(log => log.origin?.id === unitId).length;
                    
                    return (
                      <div key={unitId} className="flex items-center space-x-2">
                        <Checkbox
                          id={`unit-${unitId}`}
                          checked={filters.unitIds.includes(unitId)}
                          onCheckedChange={() => toggleUnitId(unitId)}
                        />
                        <Label
                          htmlFor={`unit-${unitId}`}
                          className="text-xs cursor-pointer flex-1"
                        >
                          {unitId}
                        </Label>
                        <span className="text-xs text-slate-500">({count})</span>
                      </div>
                    );
                  })}
                </div>
              </CollapsibleContent>
            </Collapsible>

            {/* Numeric Field Filters */}
            {Object.entries(MESSAGE_TYPES).map(([messageType, config]) => {
              const numericFields = Object.entries(config.fields).filter(([, fieldConfig]) => 
                fieldConfig.type === 'number'
              );
              
              if (numericFields.length === 0) return null;
              
              return (
                <Collapsible key={messageType} className="border-b">
                  <CollapsibleTrigger className="flex items-center justify-between w-full p-3 hover:bg-slate-50 dark:hover:bg-slate-800">
                    <div className="flex items-center space-x-2">
                      <span className="text-sm font-medium">{config.label} Fields</span>
                    </div>
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="px-3 pb-3">
                    <div className="space-y-3">
                      {numericFields.map(([field, fieldConfig]) => (
                        <div key={field} className="space-y-2">
                          <Label className="text-xs font-medium">
                            {fieldConfig.label} {fieldConfig.unit && `(${fieldConfig.unit})`}
                          </Label>
                          <div className="flex space-x-2">
                            <Input
                              type="number"
                              placeholder="Min"
                              className="text-xs h-8"
                              value={filters.fieldFilters[field]?.min || ''}
                              onChange={(e) => {
                                const value = e.target.value ? parseFloat(e.target.value) : undefined;
                                updateFieldFilter(field, { 
                                  min: value,
                                  max: filters.fieldFilters[field]?.max
                                });
                              }}
                            />
                            <Input
                              type="number"
                              placeholder="Max"
                              className="text-xs h-8"
                              value={filters.fieldFilters[field]?.max || ''}
                              onChange={(e) => {
                                const value = e.target.value ? parseFloat(e.target.value) : undefined;
                                updateFieldFilter(field, { 
                                  min: filters.fieldFilters[field]?.min,
                                  max: value
                                });
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
