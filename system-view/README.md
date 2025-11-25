# System View Module

A compartmentalized, production-ready React component for displaying system status, kit information, and real-time messaging data. Designed for portability and easy integration into other applications.

## Overview

The System View module provides a complete UI for monitoring:
- **System Overview**: Unit type display with color-coded identification
- **Kit Status**: Real-time status monitoring of installed kits (healthy, warning, error states)
- **Message Timeline**: Visual timeline of recent messages from units
- **Recent Messages**: Detailed table of the last 25 messages with timestamps and metadata
- **Kit Details Modal**: Interactive control panel for individual kits including:
  - Pin control (GPIO management)
  - LED status and control
  - Pressure sensor readings
  - Temperature sensor readings

## Folder Structure

```
system-view/
├── components/
│   └── SystemViewContent.tsx    # Main component
├── types/
│   └── index.ts                 # TypeScript interfaces and types
├── index.ts                     # Public API exports
└── README.md                    # This file
```

## Installation & Usage

### 1. Copy to Your Project
Copy the entire `system-view` folder to your project's appropriate location (e.g., `src/system-view/` or `modules/system-view/`).

### 2. Import the Component
```typescript
import { SystemViewContent } from 'system-view';
import type { SystemViewContentProps, Kit, UnitIPConfig } from 'system-view';

// Use in your component
<SystemViewContent
  unitType="buoy"
  unitId="unit-123"
  unitColor="blue"
  kits={kits}
  loading={false}
  hasFetchedKits={true}
  unitIPConfig={unitIPConfig}
/>
```

## Component Props

```typescript
interface SystemViewContentProps {
  unitType: string;              // Type of unit: 'buoy', 'drifter', or 'shore-station'
  unitId: string;                // Unique identifier for the unit
  unitColor: string;             // Color theme: 'green', 'blue', or 'purple'
  kits?: Kit[];                  // Array of kit objects with status info
  loading?: boolean;             // Loading state for kit status
  hasFetchedKits?: boolean;      // Whether kits have been fetched from API
  unitIPConfig?: UnitIPConfig;   // IP configuration for REST API control
}
```

## API Communication

The component uses authenticated API calls to fetch recent messages. It relies on `authenticatedGet` and `handleApiResponse` from the client's API utilities.

**Important**: The component expects these to be imported from `@/lib/api`:
```typescript
import { authenticatedGet, handleApiResponse } from '@/lib/api';
```

These helpers automatically handle:
- Authentication headers (JWT/OAuth tokens)
- Error handling
- Response parsing
- Network error fallbacks

## Dependencies

### Required UI Components
The component imports Radix UI components from `@/components/ui/`:
- `card` - Card container components
- `button` - Button component
- `dialog` - Modal dialog component

### Required Icons
Uses Lucide React icons (already in package.json):
- AlertCircle, Package, Lightbulb, Droplets, Thermometer, RefreshCw

### Required Components (External to this module)
These components must exist in your application:

1. **MessageTimeline** (`@/components/dashboard/MessageTimeline.tsx`)
   - Displays timeline visualization of messages
   - Props: `messages?: Message[], unitId?: string`

2. **KitPinsDialog** (`@/components/unit/KitPinsDialog.tsx`)
   - Modal for GPIO pin control
   - Props: `open, onOpenChange, kitId, kitName, unitIP, unitPort`

3. **Card UI Component** (`@/components/ui/card.tsx`)
   - Standard Radix-based card component

4. **Button UI Component** (`@/components/ui/button.tsx`)
   - Standard Radix-based button component

5. **Dialog UI Component** (`@/components/ui/dialog.tsx`)
   - Standard Radix-based dialog component

### Required API Endpoints
The component expects these endpoints to be available:
- `GET /api/influxdb/all-messages?timeRange=-24h&limit=1000`
  - Returns messages in format: `{ success: boolean, results: Array<{ columns: string[], values: any[] }> }`

## Type Exports

All types are exported from the module's `index.ts` for convenience:

```typescript
import type {
  Kit,
  UnitIPConfig,
  SystemViewContentProps,
  StatusColor,
  SensorData,
  Message,
} from 'system-view';
```

### Key Types

**Kit**
```typescript
interface Kit {
  id?: string;
  name: string;
  status?: 'healthy' | 'warning' | 'error';
  lastUpdate?: string;
  [key: string]: any;  // Additional properties
}
```

**UnitIPConfig**
```typescript
interface UnitIPConfig {
  ipAddress: string;
  port?: number;
}
```

**Message**
```typescript
interface Message {
  time?: string;
  server_received_at?: string;
  timestamp?: number;
  buoy_id?: string;
  id?: string;
  type_?: string;
  type?: string;
  [key: string]: any;
}
```

## Features

### Real-Time Data Refresh
- Messages auto-refresh every 5 seconds
- Manual refresh button available

### Status Indicators
- Color-coded kit status badges (healthy=green, warning=yellow, error=red)
- Hover effects and smooth transitions

### Dark Mode Support
- Full dark mode compatibility with TailwindCSS classes
- Uses HSL color variables for theme consistency

### Time Formatting
- Automatic UTC to EST conversion
- Readable timestamp formatting (HH:MM:SS AM/PM)
- Date formatting (MM/DD/YYYY)

### Responsive Design
- Grid layout adapts to screen size (1 column on mobile, 2 columns on desktop)
- Scrollable message table with horizontal overflow handling
- Touch-friendly button sizes

## API Response Format

The component expects InfluxDB query results in this format:

```typescript
{
  success: boolean,
  results: [
    {
      columns: string[],        // Column names
      values: any[][]          // Array of rows (each row is array of values)
    }
  ]
}
```

Example:
```json
{
  "success": true,
  "results": [
    {
      "columns": ["time", "buoy_id", "id", "type_"],
      "values": [
        ["2025-01-15T10:30:45Z", "buoy-001", "msg-123", "GpsMessage"],
        ["2025-01-15T10:31:12Z", "buoy-001", "msg-124", "EnvironmentMessage"]
      ]
    }
  ]
}
```

## Customization

### Styling
The component uses TailwindCSS utility classes. To customize:
1. Modify class names in the JSX
2. Use `cn()` utility for conditional classes
3. Override in your global CSS or TailwindCSS config

### Status Colors
Modify the `getStatusColor()` function to change color schemes for different statuses.

### Time Formatting
The component includes hardcoded EST timezone conversion. To change:
1. Modify the `formatTime()` function
2. Add timezone configuration prop
3. Use a library like `date-fns` with timezone support

## Integration Checklist

When porting to a new application, ensure:

- [ ] All Radix UI components installed and configured
- [ ] Lucide React icons package available
- [ ] TailwindCSS configured with dark mode support
- [ ] `MessageTimeline` component exists and is importable
- [ ] `KitPinsDialog` component exists and is importable
- [ ] `/api/influxdb/all-messages` endpoint is available
- [ ] Path aliases (`@/components`, `@/types`, etc.) configured in your build tool
- [ ] TypeScript configuration supports the module imports

## Development Notes

### State Management
- Uses React hooks (`useState`, `useEffect`, `useCallback`)
- No external state management required (Redux, Zustand, etc.)
- Internal state: `selectedKit`, `pinsDialogOpen`, `ledStatus`, `sensorData`, `recentMessages`

### Performance Considerations
- `useCallback` used for `fetchRecentMessages` to prevent unnecessary re-renders
- Message refresh interval: 5 seconds (configurable)
- Table display limited to 25 messages (with total count shown)

### Accessibility
- Uses semantic HTML (table elements, button roles)
- Dialog component accessible (keyboard navigation, focus management)
- Color contrast meets WCAG standards with TailwindCSS defaults

## Troubleshooting

### Component not rendering
- Verify all required components are importable
- Check that path aliases are configured correctly
- Ensure UI components use consistent Radix/TailwindCSS setup

### Messages not loading
- Check InfluxDB endpoint URL
- Verify API response format matches expected structure
- Check browser console for fetch errors
- Verify CORS configuration if API is on different origin

### Styling issues
- Confirm TailwindCSS is processing the system-view folder (check `tailwind.config.ts` content paths)
- Verify dark mode configuration (`darkMode: ["class"]`)
- Check CSS variable definitions in root/dark selectors

### Kit dialog not opening
- Ensure `KitPinsDialog` component exists and is properly imported
- Verify `unitIPConfig` prop is provided with valid IP address
- Check dialog component implementation for errors

## License

Same as parent application

## Support

For issues or questions about this module, refer to the parent application's documentation or contact the development team.
