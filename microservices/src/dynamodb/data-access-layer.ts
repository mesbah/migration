/**
 * Data Access Layer (DAL) for DynamoDB Operations
 * 
 * This module provides all CRUD operations for the single-table design.
 * Each function maps to a specific access pattern.
 */

import { PutCommand, GetCommand, QueryCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { docClient, TABLE_NAME } from '../shared/dynamodb-client';
import { Keys, UserItem, RoleItem, SeatItem, SessionItem, extractId } from '../shared/types';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';

// ==================== USER OPERATIONS ====================

/**
 * Create a new user
 * Access Pattern: Create user with email uniqueness check
 */
export async function createUser(email: string, password: string, name: string) {
  const userId = uuidv4();
  const hashedPassword = await bcrypt.hash(password, 10);
  const now = new Date().toISOString();

  const userItem: UserItem = {
    ...Keys.user(userId),
    ...Keys.emailGSI(email),
    entity_type: 'user',
    email,
    password: hashedPassword,
    name,
    created_at: now
  };

  const command = new PutCommand({
    TableName: TABLE_NAME,
    Item: userItem,
    // Prevent duplicate emails
    ConditionExpression: 'attribute_not_exists(PK)'
  });

  await docClient.send(command);
  return { userId, email, name, created_at: now };
}

/**
 * Get user by ID
 * Access Pattern: Query by PK = USER#<id>, SK = METADATA
 */
export async function getUserById(userId: string) {
  const command = new GetCommand({
    TableName: TABLE_NAME,
    Key: Keys.user(userId)
  });

  const result = await docClient.send(command);
  if (!result.Item) return null;

  return {
    id: userId,
    email: result.Item.email,
    name: result.Item.name,
    password: result.Item.password,
    created_at: result.Item.created_at
  };
}

/**
 * Get user by email (for login)
 * Access Pattern: Query GSI-1 (EmailIndex)
 */
export async function getUserByEmail(email: string) {
  const command = new QueryCommand({
    TableName: TABLE_NAME,
    IndexName: 'EmailIndex',
    KeyConditionExpression: 'GSI1PK = :email',
    ExpressionAttributeValues: {
      ':email': `EMAIL#${email}`
    }
  });

  const result = await docClient.send(command);
  if (!result.Items || result.Items.length === 0) return null;

  const item = result.Items[0];
  return {
    id: extractId(item.PK),
    email: item.email,
    name: item.name,
    password: item.password,
    created_at: item.created_at
  };
}

/**
 * Verify password
 */
export async function verifyPassword(plainPassword: string, hashedPassword: string): Promise<boolean> {
  return bcrypt.compare(plainPassword, hashedPassword);
}

// ==================== ROLE OPERATIONS ====================

/**
 * Create a role for a user
 * Access Pattern: PutItem with PK = USER#<userId>, SK = ROLE#<roleId>
 */
export async function createRole(userId: string, roleName: string, description: string) {
  const roleId = uuidv4();
  const now = new Date().toISOString();

  const roleItem: RoleItem = {
    ...Keys.role(userId, roleId),
    ...Keys.roleNameGSI(roleName, userId),
    entity_type: 'role',
    role_name: roleName,
    description,
    created_at: now
  };

  const command = new PutCommand({
    TableName: TABLE_NAME,
    Item: roleItem
  });

  await docClient.send(command);
  return { roleId, userId, role_name: roleName, description, created_at: now };
}

/**
 * Get all roles for a user
 * Access Pattern: Query with PK = USER#<userId>, SK begins_with ROLE#
 */
export async function getRolesByUserId(userId: string) {
  const command = new QueryCommand({
    TableName: TABLE_NAME,
    KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
    ExpressionAttributeValues: {
      ':pk': `USER#${userId}`,
      ':sk': 'ROLE#'
    }
  });

  const result = await docClient.send(command);
  if (!result.Items) return [];

  return result.Items.map(item => ({
    id: extractId(item.SK),
    userId,
    role_name: item.role_name,
    description: item.description,
    created_at: item.created_at
  }));
}

/**
 * Get all users with a specific role
 * Access Pattern: Query GSI-3 (RoleIndex)
 */
export async function getUsersByRole(roleName: string) {
  const command = new QueryCommand({
    TableName: TABLE_NAME,
    IndexName: 'RoleIndex',
    KeyConditionExpression: 'GSI3PK = :roleName',
    ExpressionAttributeValues: {
      ':roleName': `ROLE_NAME#${roleName}`
    }
  });

  const result = await docClient.send(command);
  if (!result.Items) return [];

  return result.Items.map(item => ({
    userId: extractId(item.GSI3SK),
    roleId: extractId(item.SK),
    role_name: item.role_name,
    description: item.description,
    created_at: item.created_at
  }));
}

/**
 * Delete a role
 */
export async function deleteRole(userId: string, roleId: string) {
  const command = new DeleteCommand({
    TableName: TABLE_NAME,
    Key: Keys.role(userId, roleId)
  });

  await docClient.send(command);
}

// ==================== SEAT OPERATIONS ====================

/**
 * Create a seat for a user
 * Access Pattern: PutItem with PK = USER#<userId>, SK = SEAT#<seatId>
 */
export async function createSeat(userId: string, seatType: string, status: string) {
  const seatId = uuidv4();
  const now = new Date().toISOString();

  const seatItem: SeatItem = {
    ...Keys.seat(userId, seatId),
    entity_type: 'seat',
    seat_type: seatType,
    status,
    created_at: now
  };

  const command = new PutCommand({
    TableName: TABLE_NAME,
    Item: seatItem
  });

  await docClient.send(command);
  return { seatId, userId, seat_type: seatType, status, created_at: now };
}

/**
 * Get all seats for a user
 * Access Pattern: Query with PK = USER#<userId>, SK begins_with SEAT#
 */
export async function getSeatsByUserId(userId: string) {
  const command = new QueryCommand({
    TableName: TABLE_NAME,
    KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
    ExpressionAttributeValues: {
      ':pk': `USER#${userId}`,
      ':sk': 'SEAT#'
    }
  });

  const result = await docClient.send(command);
  if (!result.Items) return [];

  return result.Items.map(item => ({
    id: extractId(item.SK),
    userId,
    seat_type: item.seat_type,
    status: item.status,
    created_at: item.created_at
  }));
}

/**
 * Delete a seat
 */
export async function deleteSeat(userId: string, seatId: string) {
  const command = new DeleteCommand({
    TableName: TABLE_NAME,
    Key: Keys.seat(userId, seatId)
  });

  await docClient.send(command);
}

// ==================== SESSION OPERATIONS ====================

/**
 * Create a session (login)
 * Access Pattern: PutItem with TTL for auto-expiration
 */
export async function createSession(userId: string, expiresInHours: number = 24) {
  const sessionId = uuidv4();
  const token = uuidv4(); // In production, use proper JWT or secure token generation
  const now = new Date();
  const expiresAt = new Date(now.getTime() + expiresInHours * 60 * 60 * 1000);
  
  const sessionItem: SessionItem = {
    ...Keys.session(userId, sessionId),
    ...Keys.tokenGSI(token),
    entity_type: 'session',
    token,
    expires_at: expiresAt.toISOString(),
    ttl: Math.floor(expiresAt.getTime() / 1000), // Unix timestamp for DynamoDB TTL
    created_at: now.toISOString()
  };

  const command = new PutCommand({
    TableName: TABLE_NAME,
    Item: sessionItem
  });

  await docClient.send(command);
  return { 
    sessionId, 
    userId, 
    token, 
    expires_at: expiresAt.toISOString(),
    created_at: now.toISOString()
  };
}

/**
 * Get session by token (for authentication)
 * Access Pattern: Query GSI-2 (TokenIndex)
 */
export async function getSessionByToken(token: string) {
  const command = new QueryCommand({
    TableName: TABLE_NAME,
    IndexName: 'TokenIndex',
    KeyConditionExpression: 'GSI2PK = :token',
    ExpressionAttributeValues: {
      ':token': `TOKEN#${token}`
    }
  });

  const result = await docClient.send(command);
  if (!result.Items || result.Items.length === 0) return null;

  const item = result.Items[0];
  
  // Check if expired
  if (new Date(item.expires_at) < new Date()) {
    return null;
  }

  return {
    id: extractId(item.SK),
    userId: extractId(item.PK),
    token: item.token,
    expires_at: item.expires_at,
    created_at: item.created_at
  };
}

/**
 * Get all sessions for a user
 */
export async function getSessionsByUserId(userId: string) {
  const command = new QueryCommand({
    TableName: TABLE_NAME,
    KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
    ExpressionAttributeValues: {
      ':pk': `USER#${userId}`,
      ':sk': 'SESSION#'
    }
  });

  const result = await docClient.send(command);
  if (!result.Items) return [];

  return result.Items.map(item => ({
    id: extractId(item.SK),
    userId,
    token: item.token,
    expires_at: item.expires_at,
    created_at: item.created_at
  }));
}

/**
 * Delete a session (logout)
 */
export async function deleteSession(userId: string, sessionId: string) {
  const command = new DeleteCommand({
    TableName: TABLE_NAME,
    Key: Keys.session(userId, sessionId)
  });

  await docClient.send(command);
}

// ==================== COMPOSITE OPERATIONS ====================

/**
 * Get complete user profile (user + roles + seats)
 * Access Pattern: Single Query with PK = USER#<userId>
 * This is the "killer feature" of single-table design!
 */
export async function getUserProfile(userId: string) {
  const command = new QueryCommand({
    TableName: TABLE_NAME,
    KeyConditionExpression: 'PK = :pk',
    ExpressionAttributeValues: {
      ':pk': `USER#${userId}`
    }
  });

  const result = await docClient.send(command);
  if (!result.Items || result.Items.length === 0) return null;

  let user = null;
  const roles: any[] = [];
  const seats: any[] = [];
  const sessions: any[] = [];

  for (const item of result.Items) {
    if (item.SK === 'METADATA') {
      user = {
        id: userId,
        email: item.email,
        name: item.name,
        created_at: item.created_at
      };
    } else if (item.SK.startsWith('ROLE#')) {
      roles.push({
        id: extractId(item.SK),
        role_name: item.role_name,
        description: item.description,
        created_at: item.created_at
      });
    } else if (item.SK.startsWith('SEAT#')) {
      seats.push({
        id: extractId(item.SK),
        seat_type: item.seat_type,
        status: item.status,
        created_at: item.created_at
      });
    } else if (item.SK.startsWith('SESSION#')) {
      sessions.push({
        id: extractId(item.SK),
        token: item.token,
        expires_at: item.expires_at,
        created_at: item.created_at
      });
    }
  }

  return { user, roles, seats, sessions };
}
