import React, { useEffect, useState } from 'react';

type UnitGPSData = any;

export default function DeckMapViewLoader(props: { unitsGPSData: UnitGPSData[]; center: [number, number] }) {
  const { unitsGPSData, center } = props;
  const [Comp, setComp] = useState<React.ComponentType<any> | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let mounted = true;
    // Dynamic import performed at runtime inside effect so it only happens on client
    import('./DeckMapView')
      .then((mod) => {
        if (!mounted) return;
        setComp(() => mod.default);
      })
      .catch((e) => {
        console.error('Failed to load DeckMapView dynamically', e);
        if (mounted) setError(e instanceof Error ? e : new Error(String(e)));
      });

    return () => {
      mounted = false;
    };
  }, []);

  if (error) {
    return (
      <div className="h-full w-full flex items-center justify-center p-6">
        <div className="text-center">
          <div className="text-lg font-semibold">3D map failed to load</div>
          <div className="text-sm text-muted-foreground mt-2">{error.message}</div>
        </div>
      </div>
    );
  }

  if (!Comp) {
    return <div className="h-full flex items-center justify-center">Loading 3D map...</div>;
  }

  return <Comp unitsGPSData={unitsGPSData} center={center} />;
}
