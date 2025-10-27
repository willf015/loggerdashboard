# Device Name Auto-Detection

## Overview

The meshtastic-api now **automatically detects the device's longName** and uses it as the source ID when pushing data to the aggregator. This means:

- **HH2 instance** → Displays as "TIDE HH2" in the aggregator
- **HH4 instance** → Displays as "TIDE HH4" in the aggregator

Instead of generic labels like "local-api" or "remote-api", you see the actual device names.

## How It Works

1. **Device Connection**: When meshtastic-api connects to a device, it automatically extracts the device's `longName`
2. **Source ID Assignment**: The `longName` becomes the `sourceId` used when pushing data
3. **Aggregator Display**: The aggregator displays cards with the device name instead of a generic ID

## Flow Diagram

```
Meshtastic Device (HH2)
├─ longName: "TIDE HH2"
└─ myInfo: { user: { longName: "TIDE HH2" } }
        ↓
meshtastic-api detects: "TIDE HH2"
        ↓
Pushes with sourceId: "TIDE HH2"
        ↓
Aggregator receives & stores
        ↓
UI displays: "TIDE HH2" card
```

## Log Output Example

When the meshtastic-api starts and connects to HH2:

```
🚀 Meshtastic API Service Starting
   Push Configuration:
   - Aggregator URL: http://10.10.0.31:8002
   - Source ID: local-api (or device longName)
   - API URL: http://meshtastic-api:8000
   - Push Interval: 30s
   Note: Device longName will be auto-detected and used as source ID

Connecting to Meshtastic device at /dev/ttyACM0...
Successfully connected to Meshtastic device!
Device name detected: TIDE HH2

🔄 Periodic push service started
   Interval: 30s
   Aggregator: http://10.10.0.31:8002
   Source ID: TIDE HH2
   Device: TIDE HH2

⏱️ Push cycle triggered at 2024-01-15 14:30:45
  ✅ Pushed 7 nodes to http://10.10.0.31:8002/api/push/nodes
     Source: TIDE HH2
  ✅ Pushed network stats to http://10.10.0.31:8002/api/push/stats
     Nodes: 7, with position: 3, avg SNR: 2.45
```

## Configuration

### For HH2 (Local Instance)

No special configuration needed! The device name is auto-detected.

```env
MESHTASTIC_AGGREGATOR_URL=http://10.10.0.31:8002
MESHTASTIC_SOURCE_ID=local-api  # Fallback only
MESHTASTIC_API_URL=http://meshtastic-api:8000
MESHTASTIC_PUSH_INTERVAL=30
```

**Result**: Auto-detected as "TIDE HH2"

### For HH4 (Remote Instance on VPN)

Configure to point to the remote aggregator:

```env
MESHTASTIC_AGGREGATOR_URL=http://10.10.0.31:8002
MESHTASTIC_SOURCE_ID=TIDE HH4  # Fallback
MESHTASTIC_API_URL=http://10.10.0.31:8000
MESHTASTIC_PUSH_INTERVAL=30
```

**Result**: Auto-detected as "TIDE HH4"

## Fallback Behavior

If the device name cannot be auto-detected (rare cases):
1. The service will print: `⚠️ Could not detect device name`
2. It falls back to using `MESHTASTIC_SOURCE_ID` environment variable
3. This ensures the service continues working even if auto-detection fails

## API Response Example

When you query the aggregator:

```bash
curl http://10.10.0.31:8002/api/sources
```

Response:
```json
{
  "sources": [
    {
      "sourceId": "TIDE HH2",
      "sourceUrl": "http://meshtastic-api:8000",
      "lastUpdate": 1705334445,
      "nodeCount": 7,
      "messageCount": 156,
      "hasNetworkStats": true
    },
    {
      "sourceId": "TIDE HH4",
      "sourceUrl": "http://10.10.0.31:8000",
      "lastUpdate": 1705334442,
      "nodeCount": 5,
      "messageCount": 89,
      "hasNetworkStats": true
    }
  ],
  "count": 2
}
```

## UI Display

The Meshtastic Aggregator page now shows:

```
Meshtastic Aggregator

TIDE HH2                          TIDE HH4
Nodes: 7                          Nodes: 5
Messages: 156                     Messages: 89
Last Update: 2:30:45 PM           Last Update: 2:30:42 PM
Online ✓                          Online ✓
```

Instead of the previous generic names like "local-api" or "remote-api".

## Troubleshooting

### Device name shows as "local-api" instead of "TIDE HH2"

**Cause**: Device name auto-detection failed
**Solution**: 
1. Check device is properly connected: `Connecting to Meshtastic device at...`
2. Look for log message: `Device name detected: ...`
3. If missing, the meshtastic library couldn't read the device info

### Different sources show the same name

**Cause**: Two instances are connected to the same device OR both devices have the same longName
**Solution**: 
1. Ensure each instance is connected to a different device
2. If using the same device on purpose, set unique `MESHTASTIC_SOURCE_ID` values in the environment

### Source ID still shows as fallback value

**Cause**: Device auto-detection failed, using `MESHTASTIC_SOURCE_ID` as fallback
**Solution**:
1. Ensure fallback value matches the device name (e.g., "TIDE HH4")
2. Restart meshtastic-api after making changes
3. Check logs for auto-detection attempt
