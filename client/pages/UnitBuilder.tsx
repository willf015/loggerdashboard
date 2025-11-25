import React, { useState, useEffect, useCallback } from 'react';
import { AppLayout } from '@/components/AppLayout';
import { AppHeader } from '@/components/AppHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertCircle, Save, Download, Plus } from 'lucide-react';
import KitSelector from '@/components/unit-builder/KitSelector';
import BOMView from '@/components/unit-builder/BOMView';
import SpecsView from '@/components/unit-builder/SpecsView';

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

export default function UnitBuilder() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [allKits, setAllKits] = useState<Kit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Selected kits
  const [selectedKits, setSelectedKits] = useState<{ [key: string]: Kit | null }>({
    'Core Kit': null,
    'Power Kit': null,
    'Interface Kit': null,
    'Comm Kit': null,
    'Sensors': null,
    'Mod Kit': null,
  });

  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [validationWarnings, setValidationWarnings] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState('selector');

  // Initialize database and fetch data
  useEffect(() => {
    const initializeAndFetch = async () => {
      try {
        setLoading(true);
        
        // Initialize database
        await fetch('/api/unit-builder/init', { method: 'POST' });

        // Fetch categories
        const catResponse = await fetch('/api/unit-builder/categories');
        if (catResponse.ok) {
          const catData = await catResponse.json();
          setCategories(catData.categories || []);
        }

        // Fetch all kits
        const kitsResponse = await fetch('/api/unit-builder/kits');
        if (kitsResponse.ok) {
          const kitsData = await kitsResponse.json();
          setAllKits(kitsData.kits || []);
        }

        setError(null);
      } catch (err) {
        console.error('Initialization error:', err);
        setError('Failed to load unit builder data');
      } finally {
        setLoading(false);
      }
    };

    initializeAndFetch();
  }, []);

  // Validate configuration
  const validateConfig = useCallback(async () => {
    try {
      const validation = await fetch('/api/unit-builder/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          coreKitId: selectedKits['Core Kit']?.id,
          powerKitId: selectedKits['Power Kit']?.id,
          interfaceKitId: selectedKits['Interface Kit']?.id,
          commKitId: selectedKits['Comm Kit']?.id,
          sensorsKitId: selectedKits['Sensors']?.id,
          modKitId: selectedKits['Mod Kit']?.id,
        })
      });

      const result = await validation.json();
      setValidationErrors(result.errors || []);
      setValidationWarnings(result.warnings || []);
      return result.isValid;
    } catch (err) {
      console.error('Validation error:', err);
      return false;
    }
  }, [selectedKits]);

  // Calculate totals
  const calculateTotals = () => {
    let totalCost = 0;
    let totalPower = 0;
    let totalMass = 0;
    const bom: any[] = [];

    Object.entries(selectedKits).forEach(([category, kit]) => {
      if (kit) {
        totalCost += kit.cost || 0;
        totalPower += kit.power_consumption || 0;
        totalMass += kit.mass || 0;
        bom.push({
          category,
          kitId: kit.id,
          kitName: kit.name,
          cost: kit.cost,
          power: kit.power_consumption,
          mass: kit.mass,
        });
      }
    });

    return { totalCost, totalPower, totalMass, bom };
  };

  // Save configuration
  const handleSaveConfiguration = async () => {
    const isValid = await validateConfig();
    if (!isValid) return;

    const { totalCost, totalPower, totalMass, bom } = calculateTotals();
    const configName = prompt('Configuration name:', 'My Configuration');
    if (!configName) return;

    try {
      const response = await fetch('/api/unit-builder/configurations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: configName,
          coreKitId: selectedKits['Core Kit']?.id,
          powerKitId: selectedKits['Power Kit']?.id,
          interfaceKitId: selectedKits['Interface Kit']?.id,
          commKitId: selectedKits['Comm Kit']?.id,
          sensorsKitId: selectedKits['Sensors']?.id,
          modKitId: selectedKits['Mod Kit']?.id,
          totalCost,
          totalPower,
          totalMass,
          bom,
          specifications: calculateTotals(),
        })
      });

      if (response.ok) {
        alert('Configuration saved successfully!');
      } else {
        alert('Failed to save configuration');
      }
    } catch (err) {
      console.error('Save error:', err);
      alert('Error saving configuration');
    }
  };

  const { totalCost, totalPower, totalMass } = calculateTotals();

  return (
    <AppLayout>
      <div className="bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800 flex-1 flex flex-col">
        <AppHeader
          title="Unit Builder"
          subtitle="Configure a custom system from available kits"
          backTo="/"
          showBack={true}
        />

        <div className="pt-32 md:pt-20 px-6 pb-6 flex-1 overflow-y-auto space-y-6">
          {/* Validation Messages */}
          {validationErrors.length > 0 && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <div className="font-semibold mb-2">Configuration Errors:</div>
                <ul className="list-disc list-inside space-y-1">
                  {validationErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {validationWarnings.length > 0 && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <div className="font-semibold mb-2">Warnings:</div>
                <ul className="list-disc list-inside space-y-1">
                  {validationWarnings.map((warn, i) => (
                    <li key={i}>{warn}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Total Cost</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">${totalCost.toFixed(2)}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Total Power</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{totalPower.toFixed(1)}W</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Total Mass</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{totalMass.toFixed(2)}kg</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Kits Selected</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {Object.values(selectedKits).filter(k => k !== null).length}/6
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Main Content */}
          <Card className="flex-1">
            <CardHeader>
              <CardTitle>Build Configuration</CardTitle>
            </CardHeader>
            <CardContent>
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="selector">Kit Selection</TabsTrigger>
                  <TabsTrigger value="bom">Bill of Materials</TabsTrigger>
                  <TabsTrigger value="specs">Specifications</TabsTrigger>
                </TabsList>

                <TabsContent value="selector" className="space-y-4">
                  {loading ? (
                    <div className="text-center py-8 text-slate-600">Loading kits...</div>
                  ) : (
                    <KitSelector
                      categories={categories}
                      allKits={allKits}
                      selectedKits={selectedKits}
                      onSelectKit={(category, kit) => {
                        setSelectedKits(prev => ({ ...prev, [category]: kit }));
                      }}
                    />
                  )}
                </TabsContent>

                <TabsContent value="bom">
                  <BOMView selectedKits={selectedKits} />
                </TabsContent>

                <TabsContent value="specs">
                  <SpecsView selectedKits={selectedKits} totals={{ totalCost, totalPower, totalMass }} />
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* Action Buttons */}
          <div className="flex gap-3 sticky bottom-0 bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800 py-4">
            <Button
              onClick={handleSaveConfiguration}
              className="flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              Save Configuration
            </Button>
            <Button variant="outline" className="flex items-center gap-2">
              <Download className="w-4 h-4" />
              Export BOM
            </Button>
            <Button variant="outline" className="flex items-center gap-2">
              <Plus className="w-4 h-4" />
              New Configuration
            </Button>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
