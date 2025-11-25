import React, { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';

interface Kit {
  id: number;
  name: string;
  category_id: number;
  category_name: string;
  cost?: number;
  power_consumption?: number;
  mass?: number;
  image_url?: string;
  description?: string;
  parameters?: any;
}

interface Category {
  id: number;
  name: string;
  required: boolean;
  order_index: number;
}

interface KitSelectorProps {
  categories: Category[];
  allKits: Kit[];
  selectedKits: { [key: string]: Kit | null };
  onSelectKit: (category: string, kit: Kit | null) => void;
}

export default function KitSelector({
  categories,
  allKits,
  selectedKits,
  onSelectKit,
}: KitSelectorProps) {
  // Check if selections unlock additional categories
  const isInterfaceKitSelected = selectedKits['Interface Kit'] !== null;

  // Get available kits for each category
  const kitsByCategory = useMemo(() => {
    const grouped: { [key: string]: Kit[] } = {};
    categories.forEach(cat => {
      grouped[cat.name] = allKits.filter(k => k.category_name === cat.name);
    });
    return grouped;
  }, [allKits, categories]);

  // Determine which categories should be enabled
  const isCategoryEnabled = (categoryName: string): boolean => {
    // Core and Power are always enabled
    if (categoryName === 'Core Kit' || categoryName === 'Power Kit') return true;

    // Interface Kit is always available
    if (categoryName === 'Interface Kit') return true;

    // Other kits require Interface Kit selection
    return isInterfaceKitSelected;
  };

  return (
    <div className="space-y-6">
      {categories.map(category => {
        const kits = kitsByCategory[category.name] || [];
        const isEnabled = isCategoryEnabled(category.name);
        const selected = selectedKits[category.name];

        return (
          <div key={category.id}>
            <div className="flex items-center gap-2 mb-3">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {category.name}
              </h3>
              {category.required && (
                <span className="inline-block bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-100 text-xs px-2 py-1 rounded">
                  Required
                </span>
              )}
              {!isEnabled && (
                <span className="inline-block bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-400 text-xs px-2 py-1 rounded">
                  Locked - Select Interface Kit
                </span>
              )}
            </div>

            {!isEnabled ? (
              <Card className="opacity-50 bg-slate-50 dark:bg-slate-800">
                <CardContent className="pt-6">
                  <p className="text-slate-500 dark:text-slate-400 text-center py-8">
                    Select an Interface Kit to unlock {category.name} options
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Option to deselect */}
                {selected && (
                  <Card
                    className="cursor-pointer border-2 border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700"
                    onClick={() => onSelectKit(category.name, null)}
                  >
                    <CardContent className="pt-6">
                      <div className="text-center">
                        <p className="font-medium text-slate-900 dark:text-slate-100">None</p>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Deselect current kit</p>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Available kits */}
                {kits.map(kit => (
                  <Card
                    key={kit.id}
                    className={`cursor-pointer transition-all ${
                      selected?.id === kit.id
                        ? 'border-2 border-blue-500 dark:border-blue-400 bg-blue-50 dark:bg-blue-950'
                        : 'border-2 border-slate-200 dark:border-slate-600 hover:border-blue-300 dark:hover:border-blue-400'
                    }`}
                    onClick={() => onSelectKit(category.name, kit)}
                  >
                    {kit.image_url && (
                      <div className="w-full h-32 overflow-hidden bg-slate-200 dark:bg-slate-700">
                        <img
                          src={kit.image_url}
                          alt={kit.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm line-clamp-2">{kit.name}</CardTitle>
                      {kit.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mt-1">
                          {kit.description}
                        </p>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-1 text-xs">
                      {kit.cost !== undefined && (
                        <div className="flex justify-between">
                          <span className="text-slate-600 dark:text-slate-400">Cost:</span>
                          <span className="font-semibold">${kit.cost.toFixed(2)}</span>
                        </div>
                      )}
                      {kit.power_consumption !== undefined && (
                        <div className="flex justify-between">
                          <span className="text-slate-600 dark:text-slate-400">Power:</span>
                          <span className="font-semibold">{kit.power_consumption.toFixed(1)}W</span>
                        </div>
                      )}
                      {kit.mass !== undefined && (
                        <div className="flex justify-between">
                          <span className="text-slate-600 dark:text-slate-400">Mass:</span>
                          <span className="font-semibold">{kit.mass.toFixed(2)}kg</span>
                        </div>
                      )}
                    </CardContent>
                    {selected?.id === kit.id && (
                      <div className="absolute top-2 right-2 bg-blue-500 text-white rounded-full p-1">
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      </div>
                    )}
                  </Card>
                ))}

                {kits.length === 0 && (
                  <Card className="md:col-span-2 lg:col-span-3">
                    <CardContent className="pt-6">
                      <p className="text-slate-500 dark:text-slate-400 text-center py-8">
                        No {category.name.toLowerCase()} kits available yet
                      </p>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
