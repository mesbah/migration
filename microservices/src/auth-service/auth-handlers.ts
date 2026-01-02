/**
 * Authentication Handlers for Auth Microservice
 * 
 * Handles login/logout operations writing to DynamoDB
 */

import { v4 as uuidv4 } from 'uuid';
import { getUserByEmail, getUserProfile, createSession, getSessionByToken, deleteSession, createUser, createRole, createSeat } from '../dynamodb/data-access-layer';

export interface SignupRequest {
  email: string;
  password: string;
  name: string;
  role?: string;
  seatType?: string;
}

export interface SignupResponse {
  success: boolean;
  user?: {
    id: string;
    email: string;
    name: string;
  };
  error?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  token?: string;
  user?: {
    id: string;
    email: string;
    name: string;
  };
  role?: {
    id: string;
    userId: string;
    role_name: string;
    description: string;
  } | null;
  seat?: {
    id: string;
    userId: string;
    seat_type: string;
    status: string;
  } | null;
  error?: string;
}

export interface LogoutRequest {
  token: string;
}

export interface LogoutResponse {
  success: boolean;
  message?: string;
  error?: string;
}

/**
 * Handle signup - creates user, role, and seat directly in DynamoDB
 * No events - direct write to DynamoDB
 */
export async function handleSignup(request: SignupRequest): Promise<SignupResponse> {
  try {
    const { email, password, name, role, seatType } = request;

    // Check if user already exists
    const existingUser = await getUserByEmail(email);
    if (existingUser) {
      return {
        success: false,
        error: 'User already exists'
      };
    }

    // Create user in DynamoDB
    const user = await createUser(email, password, name);
    
    // Create role (default to 'user' if not provided)
    const roleName = role || 'user';
    const roleDescription = `${roleName.charAt(0).toUpperCase() + roleName.slice(1)} role`;
    await createRole(user.userId, roleName, roleDescription);
    
    // Create seat (default to 'standard' if not provided)
    const seat = seatType || 'standard';
    await createSeat(user.userId, seat, 'active');

    console.log(`✅ [AUTH] User signed up in DynamoDB: ${email}`);

    return {
      success: true,
      user: {
        id: user.userId,
        email: user.email,
        name: user.name
      }
    };

  } catch (error: any) {
    console.error('❌ [AUTH] Signup error:', error);
    return {
      success: false,
      error: error.message || 'Signup failed'
    };
  }
}

/**
 * Handle login - validates credentials and creates session in DynamoDB
 * Uses single query to get user + roles + seats (single-table design benefit!)
 */
export async function handleLogin(request: LoginRequest): Promise<LoginResponse> {
  try {
    const { email, password } = request;

    // First get user by email to validate credentials
    const user = await getUserByEmail(email);
    
    if (!user) {
      return {
        success: false,
        error: 'Invalid credentials'
      };
    }

    // TODO: In production, validate password with bcrypt
    // For MVP, we're doing simple comparison since passwords come pre-hashed from events
    // In a real system: const isValid = await bcrypt.compare(password, user.password);
    if (user.password !== password) {
      return {
        success: false,
        error: 'Invalid credentials'
      };
    }

    // Get complete user profile (user + roles + seats) in ONE query!
    // This is the power of single-table design in DynamoDB
    const profile = await getUserProfile(user.id);
    
    if (!profile || !profile.user) {
      return {
        success: false,
        error: 'User profile not found'
      };
    }

    // Create session in DynamoDB (24 hour expiry)
    const session = await createSession(user.id, 24);
    const token = session.token;

    console.log(`✅ [AUTH] User logged in: ${email}`);
    console.log(`[AUTH] Roles found:`, profile.roles.length, profile.roles);
    console.log(`[AUTH] Seats found:`, profile.seats.length, profile.seats);

    return {
      success: true,
      token,
      user: {
        id: profile.user.id,
        email: profile.user.email,
        name: profile.user.name
      },
      role: profile.roles.length > 0 ? {
        id: profile.roles[0].id,
        userId: user.id,
        role_name: profile.roles[0].role_name,
        description: profile.roles[0].description
      } : null,
      seat: profile.seats.length > 0 ? {
        id: profile.seats[0].id,
        userId: user.id,
        seat_type: profile.seats[0].seat_type,
        status: profile.seats[0].status
      } : null
    };

  } catch (error) {
    console.error('❌ [AUTH] Login error:', error);
    return {
      success: false,
      error: 'Login failed'
    };
  }
}

/**
 * Handle logout - invalidates session in DynamoDB
 */
export async function handleLogout(request: LogoutRequest): Promise<LogoutResponse> {
  try {
    const { token } = request;

    // Verify session exists
    const session = await getSessionByToken(token);
    
    if (!session) {
      return {
        success: false,
        error: 'Invalid session'
      };
    }

    // Delete session from DynamoDB
    await deleteSession(session.userId, session.id);

    console.log(`✅ [AUTH] User logged out: ${session.userId}`);

    return {
      success: true,
      message: 'Logged out successfully'
    };

  } catch (error) {
    console.error('❌ [AUTH] Logout error:', error);
    return {
      success: false,
      error: 'Logout failed'
    };
  }
}
