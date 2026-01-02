/**
 * Kafka Event Consumer for Auth Microservice
 * 
 * Consumes events from Kafka topics and routes them to appropriate handlers.
 * Implements automatic retry on failure via Kafka's built-in retry mechanism.
 */

import { Kafka, Consumer, EachMessagePayload } from 'kafkajs';
import {
  handleUserCreated,
  handleRoleAssigned,
  handleSeatAssigned,
  handleSessionCreated
} from './handlers';
import { AuthEvent } from './event-schemas';

const kafka = new Kafka({
  clientId: 'auth-microservice',
  brokers: ['localhost:9092'],
  retry: {
    retries: 5,
    initialRetryTime: 300,
    maxRetryTime: 30000
  }
});

let consumer: Consumer | null = null;

/**
 * Start the Kafka event consumer
 * Subscribes to all auth topics and processes events
 */
export async function startEventConsumer(): Promise<void> {
  consumer = kafka.consumer({ 
    groupId: 'auth-service-group',
    sessionTimeout: 30000,
    heartbeatInterval: 3000
  });
  
  try {
    await consumer.connect();
    console.log('✅ [CONSUMER] Connected to Kafka');

    // Subscribe to all auth topics
    await consumer.subscribe({ 
      topics: ['auth.users', 'auth.roles', 'auth.seats', 'auth.sessions'],
      fromBeginning: true // Process historical events on first run
    });

    console.log('📥 [CONSUMER] Subscribed to topics: auth.users, auth.roles, auth.seats, auth.sessions');

    await consumer.run({
      eachMessage: async ({ topic, partition, message }: EachMessagePayload) => {
        const eventValue = message.value?.toString();
        if (!eventValue) {
          console.warn('⚠️  [CONSUMER] Received empty message');
          return;
        }

        let event: AuthEvent;
        try {
          event = JSON.parse(eventValue) as AuthEvent;
        } catch (error) {
          console.error('❌ [CONSUMER] Failed to parse event:', error);
          return; // Skip malformed events
        }

        const eventId = message.headers?.['event-id']?.toString() || event.eventId;
        const eventType = event.eventType;

        console.log(`\n📦 [CONSUMER] Event received from ${topic}`);
        console.log(`   Type: ${eventType}`);
        console.log(`   ID: ${eventId}`);
        console.log(`   Partition: ${partition}`);

        try {
          // Route event to appropriate handler
          switch (eventType) {
            case 'USER_CREATED':
              await handleUserCreated(event as any);
              break;
            
            case 'ROLE_ASSIGNED':
              await handleRoleAssigned(event as any);
              break;
            
            case 'SEAT_ASSIGNED':
              await handleSeatAssigned(event as any);
              break;
            
            case 'SESSION_CREATED':
              await handleSessionCreated(event as any);
              break;
            
            default:
              console.warn(`⚠️  [CONSUMER] Unknown event type: ${eventType}`);
          }

          console.log(`✅ [CONSUMER] Event processed successfully: ${eventType}\n`);
        } catch (error: any) {
          console.error(`❌ [CONSUMER] Error processing event ${eventType}:`, error.message);
          
          // If user not found, Kafka will retry automatically
          // after a backoff period (configured in retry settings)
          throw error; // Trigger Kafka retry mechanism
        }
      }
    });
  } catch (error) {
    console.error('❌ [CONSUMER] Failed to start consumer:', error);
    throw error;
  }
}

/**
 * Stop the Kafka event consumer
 * Called during graceful shutdown
 */
export async function stopEventConsumer(): Promise<void> {
  if (consumer) {
    try {
      await consumer.disconnect();
      console.log('✅ [CONSUMER] Disconnected from Kafka');
    } catch (error) {
      console.error('❌ [CONSUMER] Error disconnecting:', error);
    }
  }
}

/**
 * Get consumer status
 */
export function isConsumerConnected(): boolean {
  return consumer !== null;
}
