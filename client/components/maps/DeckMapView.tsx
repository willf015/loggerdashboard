import React from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface UnitGPSData {
  unitId: string;
  latestPosition: {
    latitude: number;
    longitude: number;
    time: string;
    altitude?: number;
    satellites?: number;
    accuracy?: number;
    isOverride?: boolean;
  };
  track: Array<{ latitude: number; longitude: number; time: string; timestamp: number }>;
  unitType: 'drifter' | 'buoy' | 'shore-station';
}

// Fix for default markers in react-leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

export default function DeckMapView({ unitsGPSData, center }: { unitsGPSData: UnitGPSData[]; center: [number, number] }) {
  const mapCenter = center ?? [32.7767, -79.9311];

  return (
    <div className="w-full h-[60vh] md:h-[calc(100vh-180px)] relative">
      <MapContainer center={mapCenter} zoom={11} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
        />

        {unitsGPSData.map((unit) => {
          if (!unit?.latestPosition) return null;
          const lat = unit.latestPosition.latitude;
          const lon = unit.latestPosition.longitude;
          if (lat === 0 && lon === 0) return null;
          return (
            <Marker key={unit.unitId} position={[lat, lon]}>
              <Popup>
                <div className="space-y-1 text-sm">
                  <div className="font-semibold">{unit.unitId}</div>
                  <div>Lat: {lat.toFixed(6)}</div>
                  <div>Lng: {lon.toFixed(6)}</div>
                  <div>Last Update: {new Date(unit.latestPosition.time).toLocaleString()}</div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
