import { RequestHandler } from "express";

// Example data store (use a real database in production)
let logs: any[] = [
  {
    id: 1,
    time: new Date().toISOString(),
    origin: { id: "server-1" },
    msg: { type_: "info", message: "Server started" }
  }
];

// GET /api/logs - Get all logs
export const getLogs: RequestHandler = (req, res) => {
  res.json(logs);
};

// GET /api/logs/:id - Get specific log
export const getLogById: RequestHandler = (req, res) => {
  const { id } = req.params;
  const log = logs.find(l => l.id === parseInt(id));
  
  if (!log) {
    return res.status(404).json({ error: "Log not found" });
  }
  
  res.json(log);
};

// POST /api/logs - Create new log
export const createLog: RequestHandler = (req, res) => {
  const { time, origin, msg } = req.body;
  
  const newLog = {
    id: logs.length + 1,
    time: time || new Date().toISOString(),
    origin,
    msg
  };
  
  logs.push(newLog);
  res.status(201).json(newLog);
};

// PUT /api/logs/:id - Update log
export const updateLog: RequestHandler = (req, res) => {
  const { id } = req.params;
  const logIndex = logs.findIndex(l => l.id === parseInt(id));
  
  if (logIndex === -1) {
    return res.status(404).json({ error: "Log not found" });
  }
  
  logs[logIndex] = { ...logs[logIndex], ...req.body, id: parseInt(id) };
  res.json(logs[logIndex]);
};

// DELETE /api/logs/:id - Delete log
export const deleteLog: RequestHandler = (req, res) => {
  const { id } = req.params;
  const logIndex = logs.findIndex(l => l.id === parseInt(id));
  
  if (logIndex === -1) {
    return res.status(404).json({ error: "Log not found" });
  }
  
  logs.splice(logIndex, 1);
  res.status(204).send();
};
