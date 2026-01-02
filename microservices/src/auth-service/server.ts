/**
 * Auth Microservice REST API Server
 * 
 * Provides REST endpoints to read data from DynamoDB.
 * Also starts the Kafka event consumer.
 */

import express, { Request, Response } from 'express';
import cors from 'cors';
import { startEventConsumer, stopEventConsumer } from './event-consumer';
import { 
  getUserById, 
  getUserByEmail, 
  getUserProfile,
  getRolesByUserId,
  getSeatsByUserId,
  getSessionByToken
} from '../dynamodb/data-access-layer';
import { handleSignup, handleLogin, handleLogout } from './auth-handlers';

const app = express();
const PORT = process.env.AUTH_SERVICE_PORT ? parseInt(process.env.AUTH_SERVICE_PORT) : 5001; // Changed from 5000 to avoid macOS ControlCenter conflict

// Middleware
app.use(cors());
app.use(express.json());

// ============================================
// USER ENDPOINTS
// ============================================

/**
 * GET /users/:userId
 * Get user by ID
 */
app.get('/users/:userId', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    
    const user = await getUserById(userId);
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        error: 'User not found' 
      });
    }

    res.json({ 
      success: true, 
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.created_at
      }
    });
  } catch (error) {
    console.error('[API] Error fetching user:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Internal server error' 
    });
  }
});

/**
 * GET /users/email/:email
 * Get user by email (for login)
 */
app.get('/users/email/:email', async (req: Request, res: Response) => {
  try {
    const { email } = req.params;
    
    const user = await getUserByEmail(email);
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        error: 'User not found' 
      });
    }

    res.json({ 
      success: true, 
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.created_at
      }
    });
  } catch (error) {
    console.error('[API] Error fetching user by email:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Internal server error' 
    });
  }
});

/**
 * GET /users/:userId/profile
 * Get complete user profile (user + roles + seats + sessions)
 * This is the "killer feature" of single-table design - ONE query!
 */
app.get('/users/:userId/profile', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    
    const profile = await getUserProfile(userId);
    if (!profile || !profile.user) {
      return res.status(404).json({ 
        success: false, 
        error: 'User not found' 
      });
    }

    res.json({ 
      success: true, 
      profile: {
        user: profile.user,
        roles: profile.roles,
        seats: profile.seats,
        sessions: profile.sessions
      }
    });
  } catch (error) {
    console.error('[API] Error fetching user profile:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Internal server error' 
    });
  }
});

// ============================================
// SESSION ENDPOINTS
// ============================================

/**
 * GET /sessions/token/:token
 * Get session by token (for authentication)
 */
app.get('/sessions/token/:token', async (req: Request, res: Response) => {
  try {
    const { token } = req.params;
    
    const session = await getSessionByToken(token);
    if (!session) {
      return res.status(404).json({ 
        success: false, 
        error: 'Session not found or expired' 
      });
    }

    res.json({ 
      success: true, 
      session 
    });
  } catch (error) {
    console.error('[API] Error fetching session:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Internal server error' 
    });
  }
});

// ============================================
// AUTHENTICATION ENDPOINTS
// ============================================

/**
 * POST /auth/signup
 * Create new user with role and seat directly in DynamoDB
 */
app.post('/auth/signup', async (req: Request, res: Response) => {
  try {
    const { email, password, name, role, seatType } = req.body;
    
    if (!email || !password || !name) {
      return res.status(400).json({
        success: false,
        error: 'Email, password, and name required'
      });
    }

    const result = await handleSignup({ email, password, name, role, seatType });
    
    if (!result.success) {
      return res.status(400).json(result);
    }

    res.status(201).json(result);
  } catch (error) {
    console.error('[API] Error during signup:', error);
    res.status(500).json({
      success: false,
      error: 'Signup failed'
    });
  }
});

/**
 * POST /auth/login
 * Login user and create session
 */
app.post('/auth/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Email and password required'
      });
    }

    const result = await handleLogin({ email, password });
    
    if (!result.success) {
      return res.status(401).json(result);
    }

    res.json(result);
  } catch (error) {
    console.error('[API] Error during login:', error);
    res.status(500).json({
      success: false,
      error: 'Login failed'
    });
  }
});

/**
 * GET /auth/me
 * Get current user by token
 */
app.get('/auth/me', async (req: Request, res: Response) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'No token provided'
      });
    }

    const session = await getSessionByToken(token);
    if (!session) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired token'
      });
    }

    const user = await getUserById(session.userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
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
    console.error('[API] Error fetching current user:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * POST /auth/logout
 * Logout user and invalidate session
 */
app.post('/auth/logout', async (req: Request, res: Response) => {
  try {
    const { token } = req.body;
    
    if (!token) {
      return res.status(400).json({
        success: false,
        error: 'Token required'
      });
    }

    const result = await handleLogout({ token });
    
    if (!result.success) {
      return res.status(401).json(result);
    }

    res.json(result);
  } catch (error) {
    console.error('[API] Error during logout:', error);
    res.status(500).json({
      success: false,
      error: 'Logout failed'
    });
  }
});

// ============================================
// HEALTH CHECK
// ============================================

/**
 * GET /health
 * Health check endpoint
 */
app.get('/health', (req: Request, res: Response) => {
  res.json({ 
    status: 'ok', 
    service: 'auth-microservice',
    timestamp: new Date().toISOString()
  });
});

// ============================================
// SERVER STARTUP
// ============================================

/**
 * Start the server and event consumer
 */
async function startServer() {
  try {
    // Start HTTP server
    app.listen(PORT, () => {
      console.log(`\n🚀 Auth Microservice running on http://localhost:${PORT}`);
      console.log(`   Endpoints:`);
      console.log(`   - GET /users/:userId`);
      console.log(`   - GET /users/email/:email`);
      console.log(`   - GET /users/:userId/profile (includes roles & seats)`);
      console.log(`   - GET /sessions/token/:token`);
      console.log(`   - POST /auth/signup (creates user + role + seat in DynamoDB)`);
      console.log(`   - POST /auth/login (returns user + role + seat)`);
      console.log(`   - POST /auth/logout`);
      console.log(`   - GET /health`);
      console.log(`   Note: Roles & Seats are created/fetched internally, not exposed as separate endpoints\n`);
    });

    // Start Kafka event consumer
    console.log('📥 Starting event consumer...');
    await startEventConsumer();
    console.log('✅ Event consumer started\n');
    console.log('🎧 Listening for events from Kafka...\n');
    
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// ============================================
// GRACEFUL SHUTDOWN
// ============================================

/**
 * Handle graceful shutdown
 */
async function gracefulShutdown(signal: string) {
  console.log(`\n${signal} received. Shutting down gracefully...`);
  
  try {
    await stopEventConsumer();
    console.log('✅ Event consumer stopped');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during shutdown:', error);
    process.exit(1);
  }
}

// Register shutdown handlers
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Start the server
startServer();
