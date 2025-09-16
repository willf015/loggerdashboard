import type { RequestHandler } from 'express';
import { getPingStatuses, runPingCheck } from '../services/pinger';

export const getUnitPingStatus: RequestHandler = async (_req, res) => {
  try {
    await runPingCheck();
    const statuses = getPingStatuses();
    res.json(statuses);
  } catch (e) {
    res.status(500).json({ error: 'Failed to get ping statuses', details: e instanceof Error ? e.message : String(e) });
  }
};

export const runUnitPingNow: RequestHandler = async (_req, res) => {
  try {
    const statuses = await runPingCheck();
    res.json(statuses);
  } catch (e) {
    res.status(500).json({ error: 'Failed to run ping check', details: e instanceof Error ? e.message : String(e) });
  }
};
