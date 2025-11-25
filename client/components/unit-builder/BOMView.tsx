import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Copy } from 'lucide-react';

interface Kit {
  id: number;
  name: string;
  cost?: number;
  power_consumption?: number;
  mass?: number;
}

interface BOMViewProps {
  selectedKits: { [key: string]: Kit | null };
}

export default function BOMView({ selectedKits }: BOMViewProps) {
  const selectedItems = Object.entries(selectedKits)
    .filter(([_, kit]) => kit !== null)
    .map(([category, kit]) => ({
      category,
      kit: kit!,
      quantity: 1,
    }));

  const totalCost = selectedItems.reduce((sum, item) => sum + (item.kit.cost || 0), 0);
  const totalPower = selectedItems.reduce((sum, item) => sum + (item.kit.power_consumption || 0), 0);
  const totalMass = selectedItems.reduce((sum, item) => sum + (item.kit.mass || 0), 0);

  const handleCopyToClipboard = () => {
    const bomText = selectedItems
      .map(item => `${item.category}: ${item.kit.name} (Qty: 1)`)
      .join('\n');
    navigator.clipboard.writeText(bomText);
    alert('BOM copied to clipboard!');
  };

  const handleExportCSV = () => {
    const csv = [
      ['Category', 'Kit Name', 'Quantity', 'Unit Cost', 'Total Cost', 'Power (W)', 'Mass (kg)'],
      ...selectedItems.map(item => [
        item.category,
        item.kit.name,
        '1',
        item.kit.cost?.toFixed(2) || '0.00',
        item.kit.cost?.toFixed(2) || '0.00',
        item.kit.power_consumption?.toFixed(2) || '0.00',
        item.kit.mass?.toFixed(2) || '0.00',
      ]),
      ['', '', '', '', totalCost.toFixed(2), totalPower.toFixed(2), totalMass.toFixed(2)],
    ]
      .map(row => row.map(cell => `"${cell}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bom.csv';
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  return (
    <div className="space-y-4">
      {selectedItems.length === 0 ? (
        <Card className="bg-slate-50 dark:bg-slate-800">
          <CardContent className="pt-6">
            <p className="text-slate-500 dark:text-slate-400 text-center py-8">
              Select kits to generate Bill of Materials
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* BOM Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700">
                  <th className="text-left py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">Category</th>
                  <th className="text-left py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">Kit Name</th>
                  <th className="text-center py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">Qty</th>
                  <th className="text-right py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">Cost</th>
                  <th className="text-right py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">Power</th>
                  <th className="text-right py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">Mass</th>
                </tr>
              </thead>
              <tbody>
                {selectedItems.map((item, idx) => (
                  <tr key={idx} className="border-b border-slate-100 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50">
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-400">{item.category}</td>
                    <td className="py-3 px-3 font-medium text-slate-900 dark:text-slate-100">{item.kit.name}</td>
                    <td className="py-3 px-3 text-center text-slate-600 dark:text-slate-400">1</td>
                    <td className="py-3 px-3 text-right text-slate-900 dark:text-slate-100">${item.kit.cost?.toFixed(2) || '0.00'}</td>
                    <td className="py-3 px-3 text-right text-slate-900 dark:text-slate-100">{item.kit.power_consumption?.toFixed(1) || '0.0'}W</td>
                    <td className="py-3 px-3 text-right text-slate-900 dark:text-slate-100">{item.kit.mass?.toFixed(2) || '0.00'}kg</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800">
                  <td colSpan={3} className="py-3 px-3 font-semibold text-slate-900 dark:text-slate-100">TOTAL</td>
                  <td className="py-3 px-3 text-right font-bold text-slate-900 dark:text-slate-100">${totalCost.toFixed(2)}</td>
                  <td className="py-3 px-3 text-right font-bold text-slate-900 dark:text-slate-100">{totalPower.toFixed(1)}W</td>
                  <td className="py-3 px-3 text-right font-bold text-slate-900 dark:text-slate-100">{totalMass.toFixed(2)}kg</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Export Options */}
          <div className="flex gap-2 pt-4">
            <Button
              onClick={handleCopyToClipboard}
              variant="outline"
              className="flex items-center gap-2"
            >
              <Copy className="w-4 h-4" />
              Copy to Clipboard
            </Button>
            <Button
              onClick={handleExportCSV}
              variant="outline"
              className="flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
