import express from 'express';
import cors from 'cors';
import { startPinger, runPingCheck, getPingStatuses } from './services/pinger';

const app = express();
app.use(cors());
app.use(express.json());

app.get('/status', async (_req, res) => {
  try {
    await runPingCheck();
    res.json(getPingStatuses());
  } catch (e) {
    res.status(500).json({ error: 'failed', details: e instanceof Error ? e.message : String(e) });
  }
});

app.post('/run', async (_req, res) => {
  try {
    const s = await runPingCheck();
    res.json(s);
  } catch (e) {
    res.status(500).json({ error: 'failed', details: e instanceof Error ? e.message : String(e) });
  }
});

startPinger();

const PORT = process.env.PORT ? Number(process.env.PORT) : 8080;
app.listen(PORT, () => {
  console.log(`Pinger service listening on :${PORT}`);
  console.log('Settings base:', process.env.EXTERNAL_SETTINGS_BASE_URL || process.env.EXTERNAL_LOG_SERVER_URL || '(default)');
});
