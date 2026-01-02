/**
 * Event-Driven Validation Consumer
 * 
 * Consumes validation events from Kafka and compares responses.
 * This is a microservice that validates data consistency.
 */

import { Kafka, Consumer } from 'kafkajs';
import * as fs from 'fs';
import * as path from 'path';

const kafka = new Kafka({
  clientId: 'validation-service',
  brokers: ['localhost:9092'],
  retry: {
    retries: 5,
    initialRetryTime: 300
  }
});

// Log directory
const LOG_DIR = path.join(__dirname, '../../../validation-logs');
const LOG_FILE = path.join(LOG_DIR, `validation-${new Date().toISOString().split('T')[0]}.jsonl`);

// Ensure log directory exists
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

// Statistics
let stats = {
  totalValidations: 0,
  matches: 0,
  mismatches: 0,
  microErrors: 0,
  legacyErrors: 0,
  startTime: new Date()
};

let consumer: Consumer | null = null;

interface ValidationEvent {
  endpoint: string;
  userId?: string;
  requestParams?: any;
  legacyData: any;
  microData: any;
  legacyError: any;
  microError: any;
  legacyLatency?: number;
  microLatency?: number;
  timestamp: string;
}

interface ValidationResult {
  endpoint: string;
  userId?: string;
  timestamp: string;
  hasDifferences: boolean;
  differences: string[];
  microserviceError: boolean;
  legacyError: boolean;
  legacyLatency?: number;
  microLatency?: number;
  severity: 'ok' | 'warning' | 'error';
}

/**
 * Start validation consumer
 */
export async function startValidationConsumer(): Promise<void> {
  consumer = kafka.consumer({
    groupId: 'validation-service-group',
    sessionTimeout: 30000,
    heartbeatInterval: 3000
  });

  try {
    await consumer.connect();
    console.log('✅ [CONSUMER] Connected to Kafka');

    await consumer.subscribe({
      topic: 'validation.requests',
      fromBeginning: false // Only process new validations
    });

    console.log('📥 [CONSUMER] Subscribed to validation.requests topic');

    await consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        const eventValue = message.value?.toString();
        if (!eventValue) {
          console.warn('⚠️  [CONSUMER] Received empty message');
          return;
        }

        let event: ValidationEvent;
        try {
          event = JSON.parse(eventValue);
        } catch (error) {
          console.error('❌ [CONSUMER] Failed to parse event:', error);
          return;
        }

        // Process validation
        try {
          const result = await validateData(event);
          
          // Update statistics
          stats.totalValidations++;
          if (result.hasDifferences) {
            stats.mismatches++;
          } else {
            stats.matches++;
          }
          if (result.microserviceError) {
            stats.microErrors++;
          }
          if (result.legacyError) {
            stats.legacyErrors++;
          }

          // Log result
          logValidationResult(result);
          
          // Save to file
          appendToLogFile(result);
          
        } catch (error) {
          console.error('❌ [CONSUMER] Error processing validation:', error);
        }
      }
    });

  } catch (error) {
    console.error('❌ [CONSUMER] Failed to start consumer:', error);
    throw error;
  }
}

/**
 * Validate data from event
 */
async function validateData(event: ValidationEvent): Promise<ValidationResult> {
  const result: ValidationResult = {
    endpoint: event.endpoint,
    userId: event.userId,
    timestamp: event.timestamp,
    hasDifferences: false,
    differences: [],
    microserviceError: !!event.microError,
    legacyError: !!event.legacyError,
    legacyLatency: event.legacyLatency,
    microLatency: event.microLatency,
    severity: 'ok'
  };

  // Check for errors
  if (event.microError) {
    result.hasDifferences = true;
    result.severity = 'error';
    result.differences.push(`Microservice error: ${event.microError}`);
  }

  if (event.legacyError) {
    result.hasDifferences = true;
    result.severity = 'error';
    result.differences.push(`Legacy error: ${event.legacyError}`);
  }

  // Compare data if both succeeded
  if (!event.microError && !event.legacyError && event.legacyData && event.microData) {
    const diffs = deepCompare(event.legacyData, event.microData);
    
    if (diffs.length > 0) {
      result.hasDifferences = true;
      result.severity = 'warning';
      result.differences = diffs;
    }
  }

  return result;
}

/**
 * Deep comparison of two objects
 */
function deepCompare(legacy: any, micro: any, path = ''): string[] {
  const diffs: string[] = [];

  // Handle null/undefined
  if (legacy === null || legacy === undefined || micro === null || micro === undefined) {
    if (legacy !== micro) {
      diffs.push(`${path}: legacy=${JSON.stringify(legacy)} micro=${JSON.stringify(micro)}`);
    }
    return diffs;
  }

  // Handle primitives
  if (typeof legacy !== 'object' || typeof micro !== 'object') {
    if (legacy !== micro) {
      diffs.push(`${path}: legacy=${JSON.stringify(legacy)} micro=${JSON.stringify(micro)}`);
    }
    return diffs;
  }

  // Handle arrays
  if (Array.isArray(legacy) && Array.isArray(micro)) {
    if (legacy.length !== micro.length) {
      diffs.push(`${path}.length: legacy=${legacy.length} micro=${micro.length}`);
    }
    
    const maxLen = Math.max(legacy.length, micro.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < legacy.length && i < micro.length) {
        const itemDiffs = deepCompare(legacy[i], micro[i], `${path}[${i}]`);
        diffs.push(...itemDiffs);
      }
    }
    return diffs;
  }

  // Handle objects
  const allKeys = new Set([...Object.keys(legacy), ...Object.keys(micro)]);
  
  for (const key of allKeys) {
    if (!(key in micro)) {
      diffs.push(`${path}.${key}: exists in legacy, missing in micro`);
    } else if (!(key in legacy)) {
      diffs.push(`${path}.${key}: missing in legacy, exists in micro`);
    } else {
      const nestedDiffs = deepCompare(legacy[key], micro[key], `${path}.${key}`);
      diffs.push(...nestedDiffs);
    }
  }

  return diffs;
}

/**
 * Log validation result
 */
function logValidationResult(result: ValidationResult): void {
  if (result.severity === 'ok') {
    // Silent for matches
    return;
  }

  console.log('\n' + '='.repeat(60));
  
  if (result.severity === 'warning') {
    console.log('⚠️  [VALIDATION] Data Mismatch Detected');
  } else {
    console.log('❌ [VALIDATION] Error Detected');
  }

  console.log(`   Endpoint: ${result.endpoint}`);
  if (result.userId) {
    console.log(`   User: ${result.userId}`);
  }
  console.log(`   Timestamp: ${result.timestamp}`);

  if (result.legacyLatency && result.microLatency) {
    console.log(`   Latency: Legacy ${result.legacyLatency}ms, Micro ${result.microLatency}ms`);
  }

  console.log('\n   Differences:');
  result.differences.forEach(diff => {
    console.log(`   - ${diff}`);
  });

  console.log('='.repeat(60) + '\n');
}

/**
 * Append to log file
 */
function appendToLogFile(result: ValidationResult): void {
  try {
    const logLine = JSON.stringify(result) + '\n';
    fs.appendFileSync(LOG_FILE, logLine);
  } catch (error) {
    console.error('Failed to write to log file:', error);
  }
}

/**
 * Stop consumer
 */
export async function stopValidationConsumer(): Promise<void> {
  if (consumer) {
    try {
      await consumer.disconnect();
      console.log('✅ [CONSUMER] Disconnected from Kafka');
      
      // Print final statistics
      console.log('\n📊 Final Statistics:');
      console.log(`   Total Validations: ${stats.totalValidations}`);
      console.log(`   Matches: ${stats.matches}`);
      console.log(`   Mismatches: ${stats.mismatches}`);
      console.log(`   Microservice Errors: ${stats.microErrors}`);
      console.log(`   Legacy Errors: ${stats.legacyErrors}`);
      if (stats.totalValidations > 0) {
        const matchRate = ((stats.matches / stats.totalValidations) * 100).toFixed(2);
        console.log(`   Match Rate: ${matchRate}%`);
      }
    } catch (error) {
      console.error('❌ [CONSUMER] Error disconnecting:', error);
    }
  }
}

/**
 * Get statistics
 */
export function getStatistics() {
  const uptime = Date.now() - stats.startTime.getTime();
  const matchRate = stats.totalValidations > 0
    ? ((stats.matches / stats.totalValidations) * 100).toFixed(2)
    : '0.00';

  return {
    uptime: Math.floor(uptime / 60000) + ' minutes',
    totalValidations: stats.totalValidations,
    matches: stats.matches,
    mismatches: stats.mismatches,
    matchRate: `${matchRate}%`,
    microserviceErrors: stats.microErrors,
    legacyErrors: stats.legacyErrors
  };
}

// Start consumer
console.log('\n🔍 Validation Consumer (Event-Driven)');
console.log('='.repeat(60));
console.log('   Consuming from: validation.requests topic');
console.log(`   Log file: ${LOG_FILE}`);
console.log('='.repeat(60) + '\n');

startValidationConsumer()
  .then(() => {
    console.log('📊 Validation consumer started successfully\n');
    console.log('Waiting for validation events...\n');
  })
  .catch((error) => {
    console.error('Failed to start validation consumer:', error);
    process.exit(1);
  });

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('\n⏸️  SIGTERM received. Shutting down gracefully...');
  await stopValidationConsumer();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('\n⏸️  SIGINT received. Shutting down gracefully...');
  await stopValidationConsumer();
  process.exit(0);
});
