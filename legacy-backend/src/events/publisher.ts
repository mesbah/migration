/**
 * Event Publisher for Kafka
 * 
 * This module handles publishing events to Kafka topics.
 * Events are fire-and-forget - failures are logged but don't break the main flow.
 */

import { Kafka, Producer, ProducerRecord } from 'kafkajs';
import { v4 as uuidv4 } from 'uuid';
import { AuthEvent } from './schemas';

const kafka = new Kafka({
  clientId: 'legacy-backend',
  brokers: ['localhost:9092'],
  retry: {
    retries: 3,
    initialRetryTime: 100,
    maxRetryTime: 30000
  }
});

let producer: Producer | null = null;
let isConnected = false;

/**
 * Initialize Kafka producer connection
 */
export async function initKafka(): Promise<void> {
  try {
    producer = kafka.producer({
      allowAutoTopicCreation: true,
      transactionTimeout: 30000
    });

    await producer.connect();
    isConnected = true;
    console.log('✅ Kafka producer connected successfully');
  } catch (error) {
    console.error('❌ Failed to connect to Kafka:', error);
    console.warn('⚠️  Events will be logged but not published to Kafka');
    // Don't throw - we want the app to work even if Kafka is down
  }
}

/**
 * Publish an event to a Kafka topic
 * 
 * @param topic - Kafka topic name (e.g., 'auth.users')
 * @param event - Event object with type and data
 */
export async function publishEvent(topic: string, event: AuthEvent): Promise<void> {
  // Always log the event
  console.log(`📤 [EVENT] ${event.eventType} to topic: ${topic}`);

  if (!producer || !isConnected) {
    console.warn('⚠️  Kafka not connected, event logged but not published');
    return;
  }

  try {
    const message: ProducerRecord = {
      topic,
      messages: [{
        key: event.data.userId || 'unknown',
        value: JSON.stringify(event),
        headers: {
          'event-type': event.eventType,
          'event-id': event.eventId,
          'timestamp': event.timestamp
        }
      }]
    };

    await producer.send(message);
    console.log(`✅ [EVENT PUBLISHED] ${event.eventType} successfully sent to Kafka`);
  } catch (error) {
    console.error(`❌ [EVENT FAILED] Failed to publish ${event.eventType}:`, error);
    // Don't throw - we don't want event failures to break legacy flow
    // In production, you might want to:
    // - Store failed events in a database for retry
    // - Send alerts to monitoring system
    // - Use a dead letter queue
  }
}

/**
 * Helper function to create an event with standard fields
 * 
 * @param eventType - Type of event
 * @param data - Event data payload
 * @returns Complete event object
 */
export function createEvent<T extends AuthEvent>(
  eventType: T['eventType'],
  data: T['data']
): T {
  return {
    eventType,
    eventId: uuidv4(),
    timestamp: new Date().toISOString(),
    data
  } as T;
}

/**
 * Gracefully disconnect from Kafka
 */
export async function disconnectKafka(): Promise<void> {
  if (producer && isConnected) {
    try {
      await producer.disconnect();
      isConnected = false;
      console.log('✅ Kafka producer disconnected');
    } catch (error) {
      console.error('❌ Error disconnecting Kafka producer:', error);
    }
  }
}

/**
 * Check if Kafka is connected
 */
export function isKafkaConnected(): boolean {
  return isConnected;
}
