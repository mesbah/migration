/**
 * Simple Kafka Consumer for Testing Event Publishing
 * 
 * Run this script to verify that events are being published correctly.
 * This is a temporary test consumer - the real consumer will be in the microservice.
 */

import { Kafka } from 'kafkajs';

const kafka = new Kafka({
  clientId: 'test-consumer',
  brokers: ['localhost:9092']
});

const consumer = kafka.consumer({ groupId: 'test-group' });

async function testConsumer() {
  try {
    await consumer.connect();
    console.log('✅ Test consumer connected to Kafka');

    // Subscribe to all auth topics
    await consumer.subscribe({ 
      topics: ['auth.users', 'auth.roles', 'auth.seats', 'auth.sessions'],
      fromBeginning: true 
    });

    console.log('📥 Listening for events on topics: auth.users, auth.roles, auth.seats, auth.sessions');
    console.log('---');

    await consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        const event = JSON.parse(message.value?.toString() || '{}');
        const headers = message.headers || {};
        
        console.log(`\n📦 Event Received:`);
        console.log(`   Topic: ${topic}`);
        console.log(`   Event Type: ${headers['event-type']?.toString()}`);
        console.log(`   Event ID: ${headers['event-id']?.toString()}`);
        console.log(`   Timestamp: ${headers['timestamp']?.toString()}`);
        console.log(`   Data:`, JSON.stringify(event.data, null, 2));
        console.log('---');
      }
    });
  } catch (error) {
    console.error('❌ Error running test consumer:', error);
    process.exit(1);
  }
}

// Graceful shutdown
const errorTypes = ['unhandledRejection', 'uncaughtException'];
const signalTraps = ['SIGTERM', 'SIGINT', 'SIGUSR2'];

errorTypes.forEach(type => {
  process.on(type, async (e) => {
    try {
      console.log(`\n⚠️  ${type}: ${e}`);
      await consumer.disconnect();
      process.exit(0);
    } catch (_) {
      process.exit(1);
    }
  });
});

signalTraps.forEach(type => {
  process.once(type, async () => {
    try {
      console.log('\n👋 Disconnecting test consumer...');
      await consumer.disconnect();
      process.exit(0);
    } finally {
      process.kill(process.pid, type);
    }
  });
});

// Start the consumer
testConsumer();
