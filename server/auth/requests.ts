import { promises as fs, readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';

interface AccountRequest {
  id: string;
  fullName: string;
  email?: string;
  reason?: string;
  status: 'pending' | 'approved' | 'declined';
  createdAt: string;
  processedAt?: string;
  processedBy?: string;
}

interface RequestStore {
  requests: AccountRequest[];
}

const REQUESTS_FILE = join(process.cwd(), 'server', 'auth', 'accountRequests.json');

// Ensure directory exists
const requestsDir = dirname(REQUESTS_FILE);
if (!existsSync(requestsDir)) {
  mkdirSync(requestsDir, { recursive: true });
}

const defaultStore: RequestStore = { requests: [] };

if (!existsSync(REQUESTS_FILE)) {
  writeFileSync(REQUESTS_FILE, JSON.stringify(defaultStore, null, 2));
}

function loadRequests(): RequestStore {
  try {
    const data = readFileSync(REQUESTS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error loading account requests:', error);
    return defaultStore;
  }
}

function saveRequests(store: RequestStore): void {
  try {
    writeFileSync(REQUESTS_FILE, JSON.stringify(store, null, 2));
  } catch (error) {
    console.error('Error saving account requests:', error);
  }
}

export function addRequest(fullName: string, email?: string, reason?: string): AccountRequest {
  const store = loadRequests();
  const req: AccountRequest = {
    id: Date.now().toString(),
    fullName,
    email,
    reason,
    status: 'pending',
    createdAt: new Date().toISOString()
  };
  store.requests.push(req);
  saveRequests(store);
  return req;
}

export function listRequests(): AccountRequest[] {
  const store = loadRequests();
  return store.requests.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function updateRequestStatus(id: string, status: 'pending' | 'approved' | 'declined', processedBy?: string): AccountRequest | null {
  const store = loadRequests();
  const idx = store.requests.findIndex(r => r.id === id);
  if (idx === -1) return null;
  store.requests[idx].status = status;
  store.requests[idx].processedAt = new Date().toISOString();
  store.requests[idx].processedBy = processedBy;
  saveRequests(store);
  return store.requests[idx];
}

export function getRequestById(id: string): AccountRequest | null {
  const store = loadRequests();
  return store.requests.find(r => r.id === id) || null;
}
