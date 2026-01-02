/**
 * Shared TypeScript types for DynamoDB entities
 */

// Base DynamoDB item with keys
export interface DynamoDBItem {
  PK: string;
  SK: string;
  entity_type: string;
  created_at?: string;
}

// User entity
export interface UserItem extends DynamoDBItem {
  entity_type: 'user';
  email: string;
  password: string;
  name: string;
  GSI1PK: string; // EMAIL#<email>
  GSI1SK: string; // USER
}

// Role entity (multiple per user)
export interface RoleItem extends DynamoDBItem {
  entity_type: 'role';
  role_name: string;
  description: string;
  GSI3PK: string; // ROLE_NAME#<roleName>
  GSI3SK: string; // USER#<userId>
}

// Seat entity (multiple per user)
export interface SeatItem extends DynamoDBItem {
  entity_type: 'seat';
  seat_type: string;
  status: string;
}

// Session entity
export interface SessionItem extends DynamoDBItem {
  entity_type: 'session';
  token: string;
  expires_at: string;
  ttl: number; // Unix timestamp for DynamoDB TTL
  GSI2PK: string; // TOKEN#<token>
  GSI2SK: string; // SESSION
}

// Application-level types (without DynamoDB keys)
export interface User {
  id: string;
  email: string;
  password: string;
  name: string;
  created_at: string;
}

export interface Role {
  id: string;
  userId: string;
  role_name: string;
  description: string;
  created_at: string;
}

export interface Seat {
  id: string;
  userId: string;
  seat_type: string;
  status: string;
  created_at: string;
}

export interface Session {
  id: string;
  userId: string;
  token: string;
  expires_at: string;
  created_at: string;
}

// Enums for valid values
export type RoleName = 'admin' | 'manager' | 'developer' | 'user' | 'viewer';
export type SeatType = 'premium' | 'standard' | 'basic' | 'trial';
export type SeatStatus = 'active' | 'inactive' | 'pending';

// Helper function to create partition/sort keys
export const Keys = {
  user: (userId: string) => ({
    PK: `USER#${userId}`,
    SK: 'METADATA'
  }),
  role: (userId: string, roleId: string) => ({
    PK: `USER#${userId}`,
    SK: `ROLE#${roleId}`
  }),
  seat: (userId: string, seatId: string) => ({
    PK: `USER#${userId}`,
    SK: `SEAT#${seatId}`
  }),
  session: (userId: string, sessionId: string) => ({
    PK: `USER#${userId}`,
    SK: `SESSION#${sessionId}`
  }),
  emailGSI: (email: string) => ({
    GSI1PK: `EMAIL#${email}`,
    GSI1SK: 'USER'
  }),
  tokenGSI: (token: string) => ({
    GSI2PK: `TOKEN#${token}`,
    GSI2SK: 'SESSION'
  }),
  roleNameGSI: (roleName: string, userId: string) => ({
    GSI3PK: `ROLE_NAME#${roleName}`,
    GSI3SK: `USER#${userId}`
  })
};

// Helper to extract IDs from keys
export const extractId = (key: string): string => {
  return key.split('#')[1];
};
