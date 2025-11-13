import { promises as fs, readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { hash, compare } from 'bcrypt';

interface User {
  id: string;
  username: string;
  passwordHash: string;
  email?: string;
  organization?: string;
  justification?: string;
  createdAt: string;
  // Optional list of unit IDs this user is allowed to see
  allowedUnits?: string[];
}

interface UserStore {
  users: User[];
}

const USERS_FILE = join(process.cwd(), 'server', 'auth', 'users.json');

// Initialize with default admin user if file doesn't exist
const defaultUsers: UserStore = {
  users: []
};

// Ensure auth directory exists
const authDir = dirname(USERS_FILE);
if (!existsSync(authDir)) {
  mkdirSync(authDir, { recursive: true });
}

// Initialize users file if it doesn't exist
if (!existsSync(USERS_FILE)) {
  writeFileSync(USERS_FILE, JSON.stringify(defaultUsers, null, 2));
}

function loadUsers(): UserStore {
  try {
    const data = readFileSync(USERS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error loading users:', error);
    return defaultUsers;
  }
}

function saveUsers(store: UserStore): void {
  try {
    writeFileSync(USERS_FILE, JSON.stringify(store, null, 2));
  } catch (error) {
    console.error('Error saving users:', error);
  }
}

export async function createUser(username: string, password: string, email?: string, organization?: string, justification?: string, allowedUnits?: string[]): Promise<User | null> {
  const store = loadUsers();

  // Check if user already exists
  if (store.users.find(u => u.username === username)) {
    return null;
  }

  const saltRounds = 12;
  const passwordHash = await hash(password, saltRounds);

  const newUser: User = {
    id: Date.now().toString(),
    username,
    passwordHash,
    email,
    organization,
    justification,
    createdAt: new Date().toISOString(),
    allowedUnits: allowedUnits || []
  };

  store.users.push(newUser);
  saveUsers(store);

  return newUser;
}

export async function validateUser(username: string, password: string): Promise<User | null> {
  const store = loadUsers();
  const user = store.users.find(u => u.username === username);
  
  if (!user) {
    return null;
  }

  const isValid = await compare(password, user.passwordHash);
  return isValid ? user : null;
}

export function getUserById(id: string): User | null {
  const store = loadUsers();
  return store.users.find(u => u.id === id) || null;
}

export function getUserByUsername(username: string): User | null {
  const store = loadUsers();
  return store.users.find(u => u.username === username) || null;
}

export function getAllUsers(): Omit<User, 'passwordHash'>[] {
  const store = loadUsers();
  return store.users.map(({ passwordHash, ...user }) => user);
}

export async function updateUserPassword(userId: string, newPassword: string): Promise<boolean> {
  try {
    const store = loadUsers();
    const userIndex = store.users.findIndex(u => u.id === userId);

    if (userIndex === -1) {
      return false;
    }

    const saltRounds = 12;
    const newPasswordHash = await hash(newPassword, saltRounds);

    store.users[userIndex].passwordHash = newPasswordHash;
    saveUsers(store);

    return true;
  } catch (error) {
    console.error('Error updating password:', error);
    return false;
  }
}

export function setAllowedUnits(userId: string, allowedUnits: string[]): boolean {
  try {
    const store = loadUsers();
    const userIndex = store.users.findIndex(u => u.id === userId);
    if (userIndex === -1) return false;
    store.users[userIndex].allowedUnits = allowedUnits;
    saveUsers(store);
    return true;
  } catch (error) {
    console.error('Error updating allowedUnits:', error);
    return false;
  }
}

// Initialize with default admin user if no users exist
export async function initializeDefaultUser(): Promise<void> {
  const store = loadUsers();
  if (store.users.length === 0) {
    console.log('🔐 Creating default admin user...');
    const defaultUser = await createUser('admin', 'admin123', 'admin@localhost');
    if (defaultUser) {
      console.log('✅ Default admin user created: admin / admin123');
      console.log('⚠️  IMPORTANT: Change the default password after first login!');
    }
  }
}

export { createUser as createUserWithAllowedUnits };
