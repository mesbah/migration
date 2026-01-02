/**
 * Event Handlers for Auth Microservice
 * 
 * These handlers process events from Kafka and delegate to services.
 * They implement idempotency - same event processed twice = same result.
 */

import {
  UserCreatedEvent,
  RoleAssignedEvent,
  SeatAssignedEvent,
  SessionCreatedEvent
} from './event-schemas';
import { createUser } from './services/user-service';
import { assignRole } from './services/role-service';
import { assignSeat } from './services/seat-service';
import { createSession } from './services/session-service';

/**
 * Handle USER_CREATED event
 * Creates user in DynamoDB with password already hashed
 */
export async function handleUserCreated(event: UserCreatedEvent): Promise<void> {
  const { userId, email, name, password, createdAt } = event.data;
  
  await createUser({
    userId,
    email,
    name,
    password,
    createdAt
  });
}

/**
 * Handle ROLE_ASSIGNED event
 * Creates role in DynamoDB, waits for user if needed
 */
export async function handleRoleAssigned(event: RoleAssignedEvent): Promise<void> {
  const { roleId, userId, roleName, description, createdAt } = event.data;
  
  await assignRole({
    roleId,
    userId,
    roleName,
    description,
    createdAt
  });
}

/**
 * Handle SEAT_ASSIGNED event
 * Creates seat in DynamoDB, waits for user if needed
 */
export async function handleSeatAssigned(event: SeatAssignedEvent): Promise<void> {
  const { seatId, userId, seatType, status, createdAt } = event.data;
  
  await assignSeat({
    seatId,
    userId,
    seatType,
    status,
    createdAt
  });
}

/**
 * Handle SESSION_CREATED event
 * Creates session in DynamoDB with TTL
 */
export async function handleSessionCreated(event: SessionCreatedEvent): Promise<void> {
  const { sessionId, userId, token, expiresAt, createdAt } = event.data;
  
  await createSession({
    sessionId,
    userId,
    token,
    expiresAt,
    createdAt
  });
}
