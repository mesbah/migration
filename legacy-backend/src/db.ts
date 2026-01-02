import { v4 as uuidv4 } from 'uuid';
import * as fs from 'fs';
import * as path from 'path';

const dbPath = path.join(__dirname, '../data.json');

interface User {
  id: string;
  email: string;
  password: string;
  name: string;
  created_at: string;
}

interface Role {
  id: string;
  user_id: string;
  role_name: string;
  description: string;
}

interface Seat {
  id: string;
  user_id: string;
  seat_type: string;
  status: string;
}

interface Session {
  id: string;
  user_id: string;
  token: string;
  expires_at: string;
  created_at: string;
}

interface Database {
  users: User[];
  roles: Role[];
  seats: Seat[];
  sessions: Session[];
}

let db: Database = {
  users: [],
  roles: [],
  seats: [],
  sessions: []
};

// Load database from file
function loadDatabase() {
  try {
    if (fs.existsSync(dbPath)) {
      const data = fs.readFileSync(dbPath, 'utf-8');
      db = JSON.parse(data);
      console.log('✅ Database loaded from file');
    } else {
      console.log('📝 Creating new database file');
      saveDatabase();
    }
  } catch (error) {
    console.error('Error loading database:', error);
  }
}

// Save database to file
function saveDatabase() {
  try {
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf-8');
  } catch (error) {
    console.error('Error saving database:', error);
  }
}

// Initialize database schema and seed data
export function initDatabase() {
  loadDatabase();
  
  // Seed if empty
  if (db.users.length === 0) {
    seedDatabase();
  } else {
    console.log('✅ Database already seeded');
  }
}

// Seed dummy data
function seedDatabase() {
  const roleTypes = ['admin', 'manager', 'developer', 'user', 'viewer'];
  const seatTypes = ['premium', 'standard', 'basic', 'trial'];
  const seatStatuses = ['active', 'inactive', 'pending'];

  // Create 10 dummy users
  for (let i = 1; i <= 10; i++) {
    const userId = uuidv4();
    const email = `user${i}@test.com`;
    const password = 'password123';
    const name = `Test User ${i}`;

    // Insert user
    db.users.push({
      id: userId,
      email,
      password,
      name,
      created_at: new Date().toISOString()
    });

    // Assign role
    const roleId = uuidv4();
    const role = roleTypes[i % roleTypes.length];
    db.roles.push({
      id: roleId,
      user_id: userId,
      role_name: role,
      description: `${role.charAt(0).toUpperCase() + role.slice(1)} role`
    });

    // Assign seat
    const seatId = uuidv4();
    const seatType = seatTypes[i % seatTypes.length];
    const status = seatStatuses[i % seatStatuses.length];
    db.seats.push({
      id: seatId,
      user_id: userId,
      seat_type: seatType,
      status
    });
  }

  saveDatabase();
  console.log('✅ Database seeded with 10 dummy users');
}

// User operations
export const userQueries = {
  findByEmail: (email: string) => {
    return db.users.find(u => u.email === email);
  },
  
  findById: (id: string) => {
    return db.users.find(u => u.id === id);
  },
  
  create: (id: string, email: string, password: string, name: string) => {
    db.users.push({
      id,
      email,
      password,
      name,
      created_at: new Date().toISOString()
    });
    saveDatabase();
  }
};

// Role operations
export const roleQueries = {
  findByUserId: (userId: string) => {
    return db.roles.find(r => r.user_id === userId);
  },
  
  create: (id: string, userId: string, roleName: string, description: string) => {
    db.roles.push({
      id,
      user_id: userId,
      role_name: roleName,
      description
    });
    saveDatabase();
  }
};

// Seat operations
export const seatQueries = {
  findByUserId: (userId: string) => {
    return db.seats.find(s => s.user_id === userId);
  },
  
  create: (id: string, userId: string, seatType: string, status: string) => {
    db.seats.push({
      id,
      user_id: userId,
      seat_type: seatType,
      status
    });
    saveDatabase();
  }
};

// Session operations
export const sessionQueries = {
  create: (id: string, userId: string, token: string, expiresAt: string) => {
    db.sessions.push({
      id,
      user_id: userId,
      token,
      expires_at: expiresAt,
      created_at: new Date().toISOString()
    });
    saveDatabase();
  },
  
  findByToken: (token: string) => {
    return db.sessions.find(s => s.token === token);
  },
  
  deleteExpired: () => {
    const now = new Date().toISOString();
    db.sessions = db.sessions.filter(s => s.expires_at > now);
    saveDatabase();
  }
};
