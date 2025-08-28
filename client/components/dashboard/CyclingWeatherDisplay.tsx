import { useEffect, useState } from 'react';
import { Thermometer, Droplets, Wind, Gauge, Sun, Zap } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export interface WeatherData {
  temperature?: number;
  humidity?: number;
  pressure?: number;
  wind_speed?: number;
  wind_direction?: number;
  wind_gust?: number;
  rainfall?: number;
  solar_radiation?: number;
  uv_index?: number;
  dewpoint?: number;
  heat_index?: number;
  wind_chill?: number;
  timestamp: string;
}

interface CyclingWeatherDisplayProps {
  weatherData?: WeatherData;
  cycleInterval?: number; // milliseconds
  unitId: string;
}

interface WeatherAttribute {
  key: keyof WeatherData;
  label: string;
  unit: string;
  icon: React.ComponentType<{ className?: string }>;
  formatValue: (value: number) => string;
  color: string;
}

const weatherAttributes: WeatherAttribute[] = [
  {
    key: 'temperature',
    label: 'Temperature',
    unit: '°C',
    icon: Thermometer,
    formatValue: (value) => value.toFixed(1),
    color: 'text-orange-600 dark:text-orange-400'
  },
  {
    key: 'humidity',
    label: 'Humidity',
    unit: '%',
    icon: Droplets,
    formatValue: (value) => value.toFixed(0),
    color: 'text-blue-600 dark:text-blue-400'
  },
  {
    key: 'wind_speed',
    label: 'Wind Speed',
    unit: 'm/s',
    icon: Wind,
    formatValue: (value) => value.toFixed(1),
    color: 'text-emerald-600 dark:text-emerald-400'
  },
  {
    key: 'pressure',
    label: 'Pressure',
    unit: 'hPa',
    icon: Gauge,
    formatValue: (value) => value.toFixed(1),
    color: 'text-purple-600 dark:text-purple-400'
  },
  {
    key: 'solar_radiation',
    label: 'Solar Radiation',
    unit: 'W/m²',
    icon: Sun,
    formatValue: (value) => value.toFixed(0),
    color: 'text-yellow-600 dark:text-yellow-400'
  },
  {
    key: 'uv_index',
    label: 'UV Index',
    unit: '',
    icon: Zap,
    formatValue: (value) => value.toFixed(1),
    color: 'text-red-600 dark:text-red-400'
  },
  {
    key: 'dewpoint',
    label: 'Dew Point',
    unit: '°C',
    icon: Droplets,
    formatValue: (value) => value.toFixed(1),
    color: 'text-teal-600 dark:text-teal-400'
  },
  {
    key: 'wind_gust',
    label: 'Wind Gust',
    unit: 'm/s',
    icon: Wind,
    formatValue: (value) => value.toFixed(1),
    color: 'text-cyan-600 dark:text-cyan-400'
  }
];

export function CyclingWeatherDisplay({ 
  weatherData, 
  cycleInterval = 15000, // 15 seconds default
  unitId 
}: CyclingWeatherDisplayProps) {
  const [currentAttributeIndex, setCurrentAttributeIndex] = useState(0);
  const [animationKey, setAnimationKey] = useState(0);

  // Filter available attributes based on the data
  const availableAttributes = weatherAttributes.filter(attr => {
    const value = weatherData?.[attr.key];
    return value !== undefined && value !== null && value !== 0;
  });

  // Cycle through attributes
  useEffect(() => {
    if (availableAttributes.length <= 1) return;

    const interval = setInterval(() => {
      setCurrentAttributeIndex((prev) => (prev + 1) % availableAttributes.length);
      setAnimationKey(prev => prev + 1);
    }, cycleInterval);

    return () => clearInterval(interval);
  }, [availableAttributes.length, cycleInterval]);

  // Reset index if available attributes change
  useEffect(() => {
    if (currentAttributeIndex >= availableAttributes.length) {
      setCurrentAttributeIndex(0);
    }
  }, [availableAttributes.length, currentAttributeIndex]);

  if (!weatherData || availableAttributes.length === 0) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Weather Station</CardTitle>
          <Thermometer className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-slate-400">No Data</div>
          <p className="text-xs text-muted-foreground">
            No weather data available
          </p>
        </CardContent>
      </Card>
    );
  }

  const currentAttribute = availableAttributes[currentAttributeIndex];
  const value = weatherData[currentAttribute.key] as number;
  const Icon = currentAttribute.icon;

  return (
    <Card className="relative overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">Weather Station {unitId}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div 
          key={animationKey}
          className="transition-all duration-1000 ease-in-out transform"
          style={{
            animation: 'fadeInScale 1s ease-in-out'
          }}
        >
          <div className={`text-2xl font-bold ${currentAttribute.color}`}>
            {currentAttribute.formatValue(value)}{currentAttribute.unit}
          </div>
          <p className="text-xs text-muted-foreground">
            {currentAttribute.label}
          </p>
        </div>
        
        {/* Progress indicator for cycling */}
        {availableAttributes.length > 1 && (
          <div className="flex items-center justify-between mt-2">
            <div className="flex space-x-1">
              {availableAttributes.map((_, index) => (
                <div
                  key={index}
                  className={`w-2 h-2 rounded-full transition-colors duration-300 ${
                    index === currentAttributeIndex 
                      ? 'bg-blue-500' 
                      : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                />
              ))}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {currentAttributeIndex + 1} of {availableAttributes.length}
            </div>
          </div>
        )}
        
        {weatherData.timestamp && (
          <p className="text-xs text-muted-foreground mt-1">
            Updated: {new Date(weatherData.timestamp).toLocaleTimeString()}
          </p>
        )}
      </CardContent>
      
      <style jsx>{`
        @keyframes fadeInScale {
          0% {
            opacity: 0;
            transform: scale(0.9);
          }
          50% {
            opacity: 0.5;
            transform: scale(1.05);
          }
          100% {
            opacity: 1;
            transform: scale(1);
          }
        }
      `}</style>
    </Card>
  );
}
