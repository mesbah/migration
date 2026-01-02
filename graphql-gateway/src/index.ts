import 'dotenv/config'; // Load environment variables from .env file
import { ApolloServer } from '@apollo/server';
import { startStandaloneServer } from '@apollo/server/standalone';
import { buildSubgraphSchema } from '@apollo/subgraph';
import gql from 'graphql-tag';
import fetch from 'node-fetch';
import { queryBothServices } from './validation-client';
import { initKafka, disconnectKafka } from './kafka-publisher';

const LEGACY_BACKEND_URL = 'http://localhost:4000';
const MICROSERVICE_URL = process.env.MICROSERVICE_URL || 'http://localhost:5001'; // Changed from 5000 to avoid macOS ControlCenter conflict

// ============================================
// FEATURE FLAGS
// ============================================

/**
 * PHASE 3: Shadow Read Mode (Used for validation)
 * 
 * During Phase 3, we used SHADOW_READ_MODE to query BOTH services in parallel:
 * - Always returned legacy data to users (zero risk)
 * - Queried microservice in background (shadow read)
 * - Published validation events to Kafka
 * - Validation service compared responses
 * 
 * This was TESTING phase - validated data consistency before switching traffic.
 * Now in Phase 4, we use USE_NEW_SERVICE flag to actually switch traffic.
 * 
 * To re-enable shadow testing: set SHADOW_READ_MODE=true
 */
const SHADOW_READ_MODE = process.env.SHADOW_READ_MODE === 'true' || false; // Phase 3 feature - now disabled

/**
 * PHASE 4: Feature Flag - Use New Microservice
 * 
 * PRODUCTION NOTE: In a real system, this should be a gradual rollout feature flag (0-100%)
 * that can be controlled dynamically without deployment, using tools like:
 * - LaunchDarkly
 * - Split.io
 * - AWS AppConfig
 * - Custom feature flag service
 * 
 * For MVP demo purposes, this is a simple boolean flag.
 * Set to true to route queries/mutations to new microservice.
 * Set to false to keep using legacy backend.
 * 
 * Rollout Strategy:
 * - Start at 0% (false) - all traffic to legacy
 * - Increase to 10% - small user subset tries new service
 * - Monitor errors, latency, success rates
 * - Gradually increase: 25% → 50% → 100%
 * - Can instantly rollback by setting to 0% if issues detected
 */
const USE_NEW_SERVICE = process.env.USE_NEW_SERVICE === 'true' || false; // Default: false (legacy)

// Type definitions
const typeDefs = gql`
  type User {
    id: ID!
    email: String!
    name: String!
  }

  type Role {
    id: ID!
    userId: ID!
    roleName: String!
    description: String
  }

  type Seat {
    id: ID!
    userId: ID!
    seatType: String!
    status: String!
  }

  type AuthResponse {
    success: Boolean!
    token: String
    user: User
    role: Role
    seat: Seat
    backendUsed: String!
  }

  type SignupResponse {
    success: Boolean!
    user: User
    backendUsed: String!
  }

  type LogoutResponse {
    success: Boolean!
    message: String
    backendUsed: String!
  }

  type Query {
    me(token: String!): User
  }

  type Mutation {
    signup(email: String!, password: String!, name: String!, role: String, seatType: String): SignupResponse!
    login(email: String!, password: String!): AuthResponse!
    logout(token: String!): LogoutResponse!
  }
`;

// Resolvers
const resolvers = {
  Query: {
    me: async (_: any, { token }: { token: string }) => {
      /**
       * Feature Flag: Route to new microservice or legacy
       */
      if (USE_NEW_SERVICE) {
        try {
          // Try new microservice first
          console.log('🆕 [ME] Routing to new microservice...');
          const response = await fetch(`${MICROSERVICE_URL}/auth/me`, {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
          const data = await response.json();
          
          if (!response.ok) {
            throw new Error(data.error || 'Microservice me query failed');
          }

          console.log('✅ [ME] New microservice succeeded');
          return data.user;
        } catch (error) {
          // Fallback to legacy on any error (circuit breaker pattern)
          console.warn('⚠️  [ME] New microservice failed, falling back to legacy:', error);
          // Fall through to legacy below
        }
      }

      // Default: Use legacy backend (or fallback from new service failure)
      const response = await fetch(`${LEGACY_BACKEND_URL}/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await response.json();
      return data.user;
    },
  },

  Mutation: {
    signup: async (
      _: any,
      { email, password, name, role, seatType }: {
        email: string;
        password: string;
        name: string;
        role?: string;
        seatType?: string;
      }
    ) => {
      /**
       * Feature Flag: Route to new microservice or legacy
       * Note: Microservice will write directly to DynamoDB (no events)
       */
      if (USE_NEW_SERVICE) {
        try {
          // Try new microservice first
          console.log('🆕 [SIGNUP] Routing to new microservice...');
          const response = await fetch(`${MICROSERVICE_URL}/auth/signup`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ email, password, name, role, seatType }),
          });
          const data = await response.json();
          
          if (!response.ok) {
            throw new Error(data.error || 'Microservice signup failed');
          }

          console.log('✅ [SIGNUP] New microservice succeeded');
          
          return {
            success: data.success,
            user: data.user,
            backendUsed: 'New Microservice ✨',
          };
        } catch (error) {
          // Fallback to legacy on any error (circuit breaker pattern)
          console.warn('⚠️  [SIGNUP] New microservice failed, falling back to legacy:', error);
          // Fall through to legacy below
        }
      }

      // Default: Use legacy backend (or fallback from new service failure)
      const response = await fetch(`${LEGACY_BACKEND_URL}/auth/signup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password, name, role, seatType }),
      });
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Signup failed');
      }

      return {
        success: data.success,
        user: data.user,
        backendUsed: USE_NEW_SERVICE ? 'Legacy (Fallback)' : 'Legacy',
      };
    },

    login: async (
      _: any,
      { email, password }: { email: string; password: string }
    ) => {
      /**
       * Feature Flag: Route to new microservice or legacy
       * 
       * In production, this would be a gradual rollout (0-100%) based on:
       * - User ID hash for consistency (same user always gets same experience)
       * - Canary deployments
       * - A/B testing groups
       * 
       * For MVP: Simple boolean switch
       */
      if (USE_NEW_SERVICE) {
        try {
          // Try new microservice first
          console.log('🆕 [LOGIN] Routing to new microservice...');
          const response = await fetch(`${MICROSERVICE_URL}/auth/login`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ email, password }),
          });
          const data = await response.json();
          
          if (!response.ok) {
            throw new Error(data.error || 'Microservice login failed');
          }

          console.log('✅ [LOGIN] New microservice succeeded');
          
          // Map snake_case to camelCase for GraphQL schema
          return {
            success: data.success,
            token: data.token,
            user: data.user,
            role: data.role ? {
              id: data.role.id,
              userId: data.role.userId,
              roleName: data.role.role_name, // snake_case → camelCase
              description: data.role.description
            } : null,
            seat: data.seat ? {
              id: data.seat.id,
              userId: data.seat.userId,
              seatType: data.seat.seat_type, // snake_case → camelCase
              status: data.seat.status
            } : null,
            backendUsed: 'New Microservice ✨', // New system!
          };
        } catch (error) {
          // Fallback to legacy on any error (circuit breaker pattern)
          console.warn('⚠️  [LOGIN] New microservice failed, falling back to legacy:', error);
          // Fall through to legacy below
        }
      }

      // Default: Use legacy backend (or fallback from new service failure)
      const response = await fetch(`${LEGACY_BACKEND_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Login failed');
      }

      return {
        success: data.success,
        token: data.token,
        user: data.user,
        role: data.role || null,
        seat: data.seat || null,
        backendUsed: USE_NEW_SERVICE ? 'Legacy (Fallback)' : 'Legacy',
      };
    },

    logout: async (
      _: any,
      { token }: { token: string }
    ) => {
      /**
       * Feature Flag: Route to new microservice or legacy
       */
      if (USE_NEW_SERVICE) {
        try {
          // Try new microservice first
          console.log('🆕 [LOGOUT] Routing to new microservice...');
          const response = await fetch(`${MICROSERVICE_URL}/auth/logout`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ token }),
          });
          const data = await response.json();
          
          if (!response.ok) {
            throw new Error(data.error || 'Microservice logout failed');
          }

          console.log('✅ [LOGOUT] New microservice succeeded');
          
          return {
            success: data.success,
            message: data.message || 'Logged out successfully',
            backendUsed: 'New Microservice ✨',
          };
        } catch (error) {
          // Fallback to legacy on any error (circuit breaker pattern)
          console.warn('⚠️  [LOGOUT] New microservice failed, falling back to legacy:', error);
          // Fall through to legacy below
        }
      }

      // Default: Use legacy backend (or fallback from new service failure)
      // Note: Legacy doesn't have logout endpoint, so just return success
      console.log('[LOGOUT] Using legacy (no-op)');
      return {
        success: true,
        message: 'Logged out successfully',
        backendUsed: USE_NEW_SERVICE ? 'Legacy (Fallback)' : 'Legacy',
      };
    },
  },
};

// Create Apollo Server
const server = new ApolloServer({
  schema: buildSubgraphSchema({ typeDefs, resolvers }),
});

// Start server
const startServer = async () => {
  // Initialize Kafka for validation events
  if (SHADOW_READ_MODE) {
    console.log('📡 Initializing Kafka for validation events...');
    await initKafka();
  }

  const { url } = await startStandaloneServer(server, {
    listen: { port: 4001 },
  });

  console.log(`🚀 GraphQL Gateway running at ${url}`);
  console.log(`   - GraphQL Playground: ${url}`);
  console.log(`   - Legacy Backend: ${LEGACY_BACKEND_URL}`);
  console.log(`   - Microservice: ${MICROSERVICE_URL}`);
  console.log(`\n📊 Feature Flags:`);
  console.log(`   - Shadow Reads: ${SHADOW_READ_MODE ? 'ENABLED ✅' : 'DISABLED ❌'}`);
  console.log(`   - New Service: ${USE_NEW_SERVICE ? 'ENABLED ✅' : 'DISABLED ❌ (using legacy)'}`);
  if (USE_NEW_SERVICE) {
    console.log(`   - Fallback: Automatic fallback to legacy on error`);
  }
  console.log();
};

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('\n⏸️  SIGTERM received. Shutting down gracefully...');
  await disconnectKafka();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('\n⏸️  SIGINT received. Shutting down gracefully...');
  await disconnectKafka();
  process.exit(0);
});

startServer();
