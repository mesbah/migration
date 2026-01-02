import express, { Request, Response } from 'express';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import { initDatabase, userQueries, roleQueries, seatQueries, sessionQueries } from './db';
import { initKafka, publishEvent, createEvent, disconnectKafka } from './events/publisher';
import { UserCreatedEvent, RoleAssignedEvent, SeatAssignedEvent, SessionCreatedEvent } from './events/schemas';

const app = express();
const PORT = 4000;

// Middleware
app.use(cors());
app.use(express.json());

// Initialize database
initDatabase();

// Initialize Kafka (async, non-blocking)
initKafka().catch(err => {
  console.error('⚠️  Kafka initialization failed, continuing without events:', err);
});

// ============================================
// AUTH SERVICE - Endpoints for authentication
// ============================================

// Signup endpoint
app.post('/auth/signup', (req: Request, res: Response) => {
  try {
    const { email, password, name, role, seatType } = req.body;

    if (!email || !password || !name) {
      return res.status(400).json({ error: 'Email, password, and name are required' });
    }

    // Check if user already exists
    const existingUser = userQueries.findByEmail(email);
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // Create user
    const userId = uuidv4();
    const createdAt = new Date().toISOString();
    userQueries.create(userId, email, password, name);

    // Create role (default to 'user' if not provided)
    const roleId = uuidv4();
    const roleName = role || 'user';
    const roleDescription = `${roleName.charAt(0).toUpperCase() + roleName.slice(1)} role`;
    roleQueries.create(roleId, userId, roleName, roleDescription);

    // Create seat (default to 'standard' if not provided)
    const seatId = uuidv4();
    const seat = seatType || 'standard';
    seatQueries.create(seatId, userId, seat, 'active');

    // Fetch created user
    const user = userQueries.findById(userId);

    // ========== PUBLISH EVENTS (Phase 1: Migration) ==========
    // Events are fire-and-forget - failures won't break signup
    publishEvent('auth.users', createEvent<UserCreatedEvent>('USER_CREATED', {
      userId,
      email,
      name,
      password, // Already hashed in real implementation
      createdAt
    }));

    publishEvent('auth.roles', createEvent<RoleAssignedEvent>('ROLE_ASSIGNED', {
      roleId,
      userId,
      roleName,
      description: roleDescription,
      createdAt
    }));

    publishEvent('auth.seats', createEvent<SeatAssignedEvent>('SEAT_ASSIGNED', {
      seatId,
      userId,
      seatType: seat,
      status: 'active',
      createdAt
    }));
    // ========================================================

    console.log(`[AUTH SERVICE] User signed up: ${email}`);
    res.status(201).json({ 
      success: true, 
      user: {
        id: user!.id,
        email: user!.email,
        name: user!.name
      }
    });
  } catch (error) {
    console.error('[AUTH SERVICE] Signup error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Login endpoint
app.post('/auth/login', (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Find user
    const user = userQueries.findByEmail(email);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Verify password (simple comparison for dummy data)
    if (user.password !== password) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Create session token
    const sessionId = uuidv4();
    const token = uuidv4();
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); // 24 hours

    sessionQueries.create(sessionId, user.id, token, expiresAt);

    // ========== PUBLISH EVENT (Phase 1: Migration) ==========
    publishEvent('auth.sessions', createEvent<SessionCreatedEvent>('SESSION_CREATED', {
      sessionId,
      userId: user.id,
      token,
      expiresAt,
      createdAt
    }));
    // ========================================================

    // Fetch role and seat for complete user profile
    const role = roleQueries.findByUserId(user.id);
    const seat = seatQueries.findByUserId(user.id);

    console.log(`[AUTH SERVICE] User logged in: ${email}`);
    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name
      },
      role: role ? {
        id: role.id,
        userId: role.user_id,
        roleName: role.role_name,
        description: role.description
      } : null,
      seat: seat ? {
        id: seat.id,
        userId: seat.user_id,
        seatType: seat.seat_type,
        status: seat.status
      } : null
    });
  } catch (error) {
    console.error('[AUTH SERVICE] Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get current user by token
app.get('/auth/me', (req: Request, res: Response) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const session = sessionQueries.findByToken(token);
    if (!session) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    // Check if session expired
    if (new Date(session.expires_at) < new Date()) {
      return res.status(401).json({ error: 'Token expired' });
    }

    const user = userQueries.findById(session.user_id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name
      }
    });
  } catch (error) {
    console.error('[AUTH SERVICE] Get user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Health check
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'legacy-backend' });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Legacy Backend running on http://localhost:${PORT}`);
  console.log(`   - Auth Service: POST /auth/signup, POST /auth/login, GET /auth/me`);
  console.log(`   - Roles & Seats: Created/fetched internally during signup/login`);
  console.log(`   - Event Publishing: Enabled (Kafka)`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('Shutting down gracefully...');
  await disconnectKafka();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('Shutting down gracefully...');
  await disconnectKafka();
  process.exit(0);
});
