/**
 * Kafka Publisher for GraphQL Gateway
 * 
 * Publishes validation events to Kafka for async processing
 */

import { Kafka, Producer } from 'kafkajs';

const kafka = new Kafka({
  clientId: 'graphql-gateway',
  brokers: ['localhost:9092'],
  retry: {
    retries: 3,
    initialRetryTime: 300
  }
});

let producer: Producer | null = null;

/**
 * Initialize Kafka producer
 */
export async function initKafka(): Promise<void> {
  if (producer) return; // Already initialized
  
  try {
    producer = kafka.producer();
    await producer.connect();
    console.log('✅ Kafka producer connected successfully');
  } catch (error) {
    console.error('❌ Failed to connect to Kafka:', error);
    producer = null;
  }
}

/**
 * Publish validation event to Kafka
 */
export async function publishValidationEvent(data: any): Promise<void> {
  if (!producer) {
    console.warn('⚠️  Kafka not connected, validation event not published');
    return;
  }

  try {
    await producer.send({
      topic: 'validation.requests',
      messages: [
        {
          key: data.userId || 'unknown',
          value: JSON.stringify(data),
          headers: {
            'event-type': 'VALIDATION_REQUEST',
            'timestamp': new Date().toISOString()
          }
        }
      ]
    });
  } catch (error) {
    console.error('❌ Failed to publish validation event:', error);
  }
}

/**
 * Disconnect from Kafka (graceful shutdown)
 */
export async function disconnectKafka(): Promise<void> {
  if (producer) {
    try {
      await producer.disconnect();
      console.log('✅ Kafka producer disconnected');
    } catch (error) {
      console.error('❌ Error disconnecting from Kafka:', error);
    }
  }
}
