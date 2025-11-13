import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { AlertCircle, Loader2, Lightbulb } from 'lucide-react';
import { authenticatedGet, authenticatedPost, handleApiResponse } from '@/lib/api';
import { toast } from 'sonner';

interface KitPin {
  state: 'on' | 'off';
  [key: string]: any;
}

interface KitPinsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kitId: string;
  kitName: string;
  unitIP: string;
  unitPort?: number;
}

export function KitPinsDialog({
  open,
  onOpenChange,
  kitId,
  kitName,
  unitIP,
  unitPort = 8000,
}: KitPinsDialogProps) {
  const [pins, setPins] = useState<Record<string, KitPin>>({});
  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Fetch pins when dialog opens
  useEffect(() => {
    if (open && kitId) {
      fetchPins();
    }
  }, [open, kitId]);

  const fetchPins = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = `ip=${encodeURIComponent(unitIP)}&port=${encodeURIComponent(unitPort)}&kitId=${encodeURIComponent(kitId)}`;
      const response = await authenticatedGet(`/api/unit-kit-pins?${params}`);
      
      if (response.ok) {
        const data = await handleApiResponse<any>(response);
        // Extract pins from the response
        setPins(data.pins || {});
      } else {
        setError('Failed to fetch pins');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch pins');
      console.error('Error fetching pins:', err);
    } finally {
      setLoading(false);
    }
  };

  const togglePin = async (pinId: string, currentState: 'on' | 'off') => {
    const newState = currentState === 'on' ? 'off' : 'on';
    setUpdating(pinId);
    
    try {
      const updatedPins = {
        ...pins,
        [pinId]: { ...pins[pinId], state: newState },
      };
      
      const params = `ip=${encodeURIComponent(unitIP)}&port=${encodeURIComponent(unitPort)}&kitId=${encodeURIComponent(kitId)}`;
      const response = await authenticatedPost(`/api/unit-kit-pins?${params}`, {
        pins: updatedPins,
      });

      if (response.ok) {
        setPins(updatedPins);
        toast.success(`Pin ${pinId} turned ${newState}`);
      } else {
        setError('Failed to update pin');
        toast.error('Failed to update pin');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update pin');
      toast.error('Failed to update pin');
      console.error('Error updating pin:', err);
    } finally {
      setUpdating(null);
    }
  };

  const pinEntries = Object.entries(pins).sort((a, b) => {
    // Sort by pin ID numerically if they're numeric
    const aNum = parseInt(a[0]);
    const bNum = parseInt(b[0]);
    if (!isNaN(aNum) && !isNaN(bNum)) {
      return aNum - bNum;
    }
    return a[0].localeCompare(b[0]);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <Lightbulb className="w-5 h-5" />
            <span>Control {kitName}</span>
          </DialogTitle>
          <DialogDescription>
            Toggle pins on and off for {kitName}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-lg p-3 flex items-start space-x-2">
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
            <span className="text-sm text-red-800 dark:text-red-200">{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
          </div>
        ) : pinEntries.length > 0 ? (
          <div className="space-y-3">
            {pinEntries.map(([pinId, pin]) => (
              <div
                key={pinId}
                className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <div className="flex items-center space-x-3 flex-1 min-w-0">
                  <Lightbulb className="w-4 h-4 text-slate-600 dark:text-slate-400 flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      Pin {pinId}
                    </div>
                    <div className="text-xs text-muted-foreground capitalize">
                      {pin.state}
                    </div>
                  </div>
                </div>
                <Switch
                  checked={pin.state === 'on'}
                  onCheckedChange={() => togglePin(pinId, pin.state)}
                  disabled={updating === pinId}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8">
            <div className="text-muted-foreground">No pins available</div>
          </div>
        )}

        <div className="flex justify-between space-x-2">
          <Button variant="outline" onClick={() => fetchPins()} disabled={loading}>
            Refresh
          </Button>
          <Button onClick={() => onOpenChange(false)}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
