/**
 * Unit Tests for Auth Handlers
 * 
 * Tests the core authentication business logic:
 * - Signup (user creation)
 * - Login (authentication)
 * - Logout (session invalidation)
 */

import { handleSignup, handleLogin, handleLogout } from '../auth-handlers';
import * as dal from '../../dynamodb/data-access-layer';

// Mock the data access layer
jest.mock('../../dynamodb/data-access-layer');

const mockedDAL = dal as jest.Mocked<typeof dal>;

describe('Auth Handlers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Suppress console.error during tests (we test error cases intentionally)
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    // Restore console.error after each test
    jest.restoreAllMocks();
  });

  describe('handleSignup', () => {
    it('should successfully create a new user', async () => {
      // Arrange
      const signupRequest = {
        email: 'test@example.com',
        password: 'password123',
        name: 'Test User',
        role: 'user',
        seatType: 'standard'
      };

      mockedDAL.getUserByEmail.mockResolvedValue(null);
      mockedDAL.createUser.mockResolvedValue({
        userId: 'user-123',
        email: signupRequest.email,
        name: signupRequest.name,
        created_at: '2026-01-01T00:00:00Z'
      });
      mockedDAL.createRole.mockResolvedValue({
        roleId: 'role-1',
        userId: 'user-123',
        role_name: 'user',
        description: 'User role',
        created_at: '2026-01-01T00:00:00Z'
      });
      mockedDAL.createSeat.mockResolvedValue({
        seatId: 'seat-1',
        userId: 'user-123',
        seat_type: 'standard',
        status: 'active',
        created_at: '2026-01-01T00:00:00Z'
      });

      // Act
      const result = await handleSignup(signupRequest);

      // Assert
      expect(result.success).toBe(true);
      expect(result.user).toEqual({
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User'
      });
      expect(mockedDAL.getUserByEmail).toHaveBeenCalledWith('test@example.com');
      expect(mockedDAL.createUser).toHaveBeenCalledWith('test@example.com', 'password123', 'Test User');
      expect(mockedDAL.createRole).toHaveBeenCalledWith('user-123', 'user', 'User role');
      expect(mockedDAL.createSeat).toHaveBeenCalledWith('user-123', 'standard', 'active');
    });

    it('should fail if user already exists', async () => {
      // Arrange
      const signupRequest = {
        email: 'existing@example.com',
        password: 'password123',
        name: 'Existing User'
      };

      mockedDAL.getUserByEmail.mockResolvedValue({
        id: 'user-456',
        email: 'existing@example.com',
        password: 'hashedpassword',
        name: 'Existing User',
        created_at: '2026-01-01T00:00:00Z'
      });

      // Act
      const result = await handleSignup(signupRequest);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toBe('User already exists');
      expect(mockedDAL.createUser).not.toHaveBeenCalled();
    });

    it('should use default role and seat if not provided', async () => {
      // Arrange
      const signupRequest = {
        email: 'test2@example.com',
        password: 'password123',
        name: 'Test User 2'
      };

      mockedDAL.getUserByEmail.mockResolvedValue(null);
      mockedDAL.createUser.mockResolvedValue({
        userId: 'user-789',
        email: signupRequest.email,
        name: signupRequest.name,
        created_at: '2026-01-01T00:00:00Z'
      });
      mockedDAL.createRole.mockResolvedValue({
        roleId: 'role-2',
        userId: 'user-789',
        role_name: 'user',
        description: 'User role',
        created_at: '2026-01-01T00:00:00Z'
      });
      mockedDAL.createSeat.mockResolvedValue({
        seatId: 'seat-2',
        userId: 'user-789',
        seat_type: 'standard',
        status: 'active',
        created_at: '2026-01-01T00:00:00Z'
      });

      // Act
      const result = await handleSignup(signupRequest);

      // Assert
      expect(result.success).toBe(true);
      expect(mockedDAL.createRole).toHaveBeenCalledWith('user-789', 'user', 'User role');
      expect(mockedDAL.createSeat).toHaveBeenCalledWith('user-789', 'standard', 'active');
    });

    it('should handle errors gracefully', async () => {
      // Arrange
      const signupRequest = {
        email: 'error@example.com',
        password: 'password123',
        name: 'Error User'
      };

      mockedDAL.getUserByEmail.mockRejectedValue(new Error('Database error'));

      // Act
      const result = await handleSignup(signupRequest);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toBe('Database error');
    });
  });

  describe('handleLogin', () => {
    it('should successfully login with valid credentials', async () => {
      // Arrange
      const loginRequest = {
        email: 'user@example.com',
        password: 'password123'
      };

      const mockUser = {
        id: 'user-123',
        email: 'user@example.com',
        password: 'password123', // In real app, this would be hashed
        name: 'Test User',
        created_at: '2026-01-01T00:00:00Z'
      };

      const mockProfile = {
        user: mockUser,
        roles: [{
          id: 'role-1',
          role_name: 'admin',
          description: 'Admin role',
          created_at: '2026-01-01T00:00:00Z'
        }],
        seats: [{
          id: 'seat-1',
          seat_type: 'premium',
          status: 'active',
          created_at: '2026-01-01T00:00:00Z'
        }],
        sessions: []
      };

      mockedDAL.getUserByEmail.mockResolvedValue(mockUser);
      mockedDAL.getUserProfile.mockResolvedValue(mockProfile);
      mockedDAL.createSession.mockResolvedValue({
        sessionId: 'session-1',
        userId: 'user-123',
        token: 'token-abc-123',
        expires_at: '2026-01-02T00:00:00Z',
        created_at: '2026-01-01T00:00:00Z'
      });

      // Act
      const result = await handleLogin(loginRequest);

      // Assert
      expect(result.success).toBe(true);
      expect(result.token).toBe('token-abc-123');
      expect(result.user).toEqual({
        id: 'user-123',
        email: 'user@example.com',
        name: 'Test User'
      });
      expect(result.role).toEqual({
        id: 'role-1',
        userId: 'user-123',
        role_name: 'admin',
        description: 'Admin role'
      });
      expect(result.seat).toEqual({
        id: 'seat-1',
        userId: 'user-123',
        seat_type: 'premium',
        status: 'active'
      });
    });

    it('should fail with invalid email', async () => {
      // Arrange
      const loginRequest = {
        email: 'nonexistent@example.com',
        password: 'password123'
      };

      mockedDAL.getUserByEmail.mockResolvedValue(null);

      // Act
      const result = await handleLogin(loginRequest);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid credentials');
      expect(mockedDAL.getUserProfile).not.toHaveBeenCalled();
      expect(mockedDAL.createSession).not.toHaveBeenCalled();
    });

    it('should fail with invalid password', async () => {
      // Arrange
      const loginRequest = {
        email: 'user@example.com',
        password: 'wrongpassword'
      };

      const mockUser = {
        id: 'user-123',
        email: 'user@example.com',
        password: 'correctpassword',
        name: 'Test User',
        created_at: '2026-01-01T00:00:00Z'
      };

      mockedDAL.getUserByEmail.mockResolvedValue(mockUser);

      // Act
      const result = await handleLogin(loginRequest);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid credentials');
      expect(mockedDAL.getUserProfile).not.toHaveBeenCalled();
      expect(mockedDAL.createSession).not.toHaveBeenCalled();
    });

    it('should return null role and seat if none exist', async () => {
      // Arrange
      const loginRequest = {
        email: 'newuser@example.com',
        password: 'password123'
      };

      const mockUser = {
        id: 'user-999',
        email: 'newuser@example.com',
        password: 'password123',
        name: 'New User',
        created_at: '2026-01-01T00:00:00Z'
      };

      const mockProfile = {
        user: mockUser,
        roles: [],
        seats: [],
        sessions: []
      };

      mockedDAL.getUserByEmail.mockResolvedValue(mockUser);
      mockedDAL.getUserProfile.mockResolvedValue(mockProfile);
      mockedDAL.createSession.mockResolvedValue({
        sessionId: 'session-2',
        userId: 'user-999',
        token: 'token-xyz-789',
        expires_at: '2026-01-02T00:00:00Z',
        created_at: '2026-01-01T00:00:00Z'
      });

      // Act
      const result = await handleLogin(loginRequest);

      // Assert
      expect(result.success).toBe(true);
      expect(result.role).toBeNull();
      expect(result.seat).toBeNull();
    });
  });

  describe('handleLogout', () => {
    it('should successfully logout with valid token', async () => {
      // Arrange
      const logoutRequest = {
        token: 'valid-token-123'
      };

      const mockSession = {
        id: 'session-1',
        userId: 'user-123',
        token: 'valid-token-123',
        expires_at: '2026-01-02T00:00:00Z',
        created_at: '2026-01-01T00:00:00Z'
      };

      mockedDAL.getSessionByToken.mockResolvedValue(mockSession);
      mockedDAL.deleteSession.mockResolvedValue(undefined);

      // Act
      const result = await handleLogout(logoutRequest);

      // Assert
      expect(result.success).toBe(true);
      expect(result.message).toBe('Logged out successfully');
      expect(mockedDAL.getSessionByToken).toHaveBeenCalledWith('valid-token-123');
      expect(mockedDAL.deleteSession).toHaveBeenCalledWith('user-123', 'session-1');
    });

    it('should fail with invalid token', async () => {
      // Arrange
      const logoutRequest = {
        token: 'invalid-token'
      };

      mockedDAL.getSessionByToken.mockResolvedValue(null);

      // Act
      const result = await handleLogout(logoutRequest);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid session');
      expect(mockedDAL.deleteSession).not.toHaveBeenCalled();
    });

    it('should handle errors gracefully', async () => {
      // Arrange
      const logoutRequest = {
        token: 'error-token'
      };

      mockedDAL.getSessionByToken.mockRejectedValue(new Error('Database connection failed'));

      // Act
      const result = await handleLogout(logoutRequest);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toBe('Logout failed');
    });
  });
});
