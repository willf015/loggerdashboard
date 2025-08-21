# Python Log Server

This is a simple Python Flask server that provides log data to your dashboard. It's much easier to understand and modify than JavaScript!

## Setup

1. **Install Python dependencies:**
   ```bash
   cd python-backend
   pip install -r requirements.txt
   ```

2. **Run the server:**
   ```bash
   python app.py
   ```

The server will start on `http://localhost:3000` and provide realistic log data.

## Features

- **GET /logs** - Returns recent log entries (what your dashboard needs)
- **GET /health** - Health check endpoint
- **POST /logs/clear** - Clear all stored logs

## Customization

You can easily modify `app.py` to:

- **Change the port:** Modify the `app.run()` line at the bottom
- **Add new log types:** Add entries to the `log_types` list in `generate_log_entry()`
- **Change device IDs:** Modify the `device_ids` list
- **Adjust data frequency:** Change the `random.randint(1, 3)` in the `/logs` endpoint

## Connecting to Your Dashboard

Your dashboard is already configured to connect to this Python server. Just:

1. Start this Python server: `python app.py`
2. In your dashboard, turn **Demo OFF**
3. The dashboard will now show data from this Python server!

## Changing the IP Address

If you want to run this Python server on a different IP address, you can:

1. **In the Python server:** Change the `host='0.0.0.0'` to your desired IP in `app.py`
2. **In your dashboard:** Update the `.env` file:
   ```
   EXTERNAL_LOG_SERVER_URL=http://YOUR_IP_HERE:3000/logs
   ```

For example:
```
EXTERNAL_LOG_SERVER_URL=http://192.168.1.100:3000/logs
```
