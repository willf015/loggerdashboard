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

export const getVpnOnlineStatus: RequestHandler = async (_req, res) => {
  try {
    const vpnUrl = process.env.VPN_ENDPOINT_URL || 'http://10.10.0.1:5000/connected';
    const response = await fetch(vpnUrl, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    });

    if (!response.ok) {
      return res.status(response.status).json({
        error: `VPN endpoint returned ${response.status}`
      });
    }

    const data = await response.json();
    res.json(data);
  } catch (e) {
    res.status(500).json({
      error: 'Failed to fetch VPN online status',
      details: e instanceof Error ? e.message : String(e)
    });
  }
};
