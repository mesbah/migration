/**
 * Event Schemas for Auth Microservice Consumer
 * 
 * These match the events published by the legacy backend.
 * Used for type safety when consuming Kafka events.
 */

export interface BaseEvent {
  eventType: string;
  eventId: string;
  timestamp: string;
}

export interface UserCreatedEvent extends BaseEvent {
  eventType: 'USER_CREATED';
  data: {
    userId: string;
    email: string;
    name: string;
    password: string; // hashed password from legacy
    createdAt: string;
  };
}

export interface RoleAssignedEvent extends BaseEvent {
  eventType: 'ROLE_ASSIGNED';
  data: {
    roleId: string;
    userId: string;
    roleName: string;
    description: string;
    createdAt: string;
  };
}

export interface SeatAssignedEvent extends BaseEvent {
  eventType: 'SEAT_ASSIGNED';
  data: {
    seatId: string;
    userId: string;
    seatType: string;
    status: string;
    createdAt: string;
  };
}

export interface SessionCreatedEvent extends BaseEvent {
  eventType: 'SESSION_CREATED';
  data: {
    sessionId: string;
    userId: string;
    token: string;
    expiresAt: string;
    createdAt: string;
  };
}

export type AuthEvent = UserCreatedEvent | RoleAssignedEvent | SeatAssignedEvent | SessionCreatedEvent;
