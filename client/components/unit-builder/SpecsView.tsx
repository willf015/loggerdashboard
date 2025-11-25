import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface Kit {
  id: number;
  name: string;
  cost?: number;
  power_consumption?: number;
  mass?: number;
  parameters?: any;
}

interface SpecsViewProps {
  selectedKits: { [key: string]: Kit | null };
  totals: {
    totalCost: number;
    totalPower: number;
    totalMass: number;
  };
}

export default function SpecsView({ selectedKits, totals }: SpecsViewProps) {
  const selectedItems = Object.entries(selectedKits).filter(([_, kit]) => kit !== null);

  if (selectedItems.length === 0) {
    return (
      <Card className="bg-slate-50 dark:bg-slate-800">
        <CardContent className="pt-6">
          <p className="text-slate-500 dark:text-slate-400 text-center py-8">
            Select kits to view specifications
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* System Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total System Cost</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
              ${totals.totalCost.toFixed(2)}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              {selectedItems.length} kits selected
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Power Draw</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
              {totals.totalPower.toFixed(1)}W
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Peak consumption
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total System Mass</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
              {totals.totalMass.toFixed(2)}kg
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Dry weight
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Component Specifications */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Component Specifications
        </h3>

        {selectedItems.map(([category, kit]) => (
          <Card key={kit!.id}>
            <CardHeader>
              <CardTitle className="text-base">{category}: {kit!.name}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {kit!.cost !== undefined && (
                  <div>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase">Cost</p>
                    <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      ${kit!.cost.toFixed(2)}
                    </p>
                  </div>
                )}

                {kit!.power_consumption !== undefined && (
                  <div>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase">Power</p>
                    <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      {kit!.power_consumption.toFixed(1)}W
                    </p>
                  </div>
                )}

                {kit!.mass !== undefined && (
                  <div>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase">Mass</p>
                    <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      {kit!.mass.toFixed(2)}kg
                    </p>
                  </div>
                )}

                {kit!.parameters?.type && (
                  <div>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase">Type</p>
                    <p className="text-sm text-slate-900 dark:text-slate-100">{kit!.parameters.type}</p>
                  </div>
                )}
              </div>

              {/* Additional Parameters */}
              {kit!.parameters && Object.keys(kit!.parameters).length > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-700">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase mb-2">
                    Additional Parameters
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    {Object.entries(kit!.parameters).map(([key, value]) => (
                      <div key={key} className="flex justify-between">
                        <span className="text-slate-600 dark:text-slate-400">{key}:</span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">{String(value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* System Notes */}
      <Card className="bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800">
        <CardHeader>
          <CardTitle className="text-base">System Notes</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-slate-700 dark:text-slate-300 space-y-2">
          <p>• All specifications are nominal values and may vary by ±10% in production</p>
          <p>• Power consumption figures are based on typical operating conditions</p>
          <p>• Mass includes packaging; subtract approximately 5% for operational weight</p>
          <p>• Contact engineering for custom configurations or modifications</p>
        </CardContent>
      </Card>
    </div>
  );
}
