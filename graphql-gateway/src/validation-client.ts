/**
 * Validation Client for GraphQL Gateway
 * 
 * Publishes validation events to Kafka for async processing.
 * This is non-blocking and doesn't affect user responses.
 */

import { publishValidationEvent } from './kafka-publisher';

interface ValidationData {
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

/**
 * Send validation data via Kafka event
 * This is fire-and-forget - errors are logged but don't affect the response
 */
export async function sendValidation(data: ValidationData): Promise<void> {
  try {
    // Publish to Kafka (non-blocking)
    await publishValidationEvent(data);
  } catch (error) {
    // Catch any errors - don't let validation affect user experience
    console.error('[VALIDATION CLIENT] Error publishing validation event:', error);
  }
}

/**
 * Helper to query both services and send to validation
 */
export async function queryBothServices<T>(
  endpoint: string,
  legacyUrl: string,
  microUrl: string,
  userId?: string,
  requestParams?: any
): Promise<T> {
  const startLegacy = Date.now();
  const startMicro = Date.now();
  
  // Query both services in parallel
  const [legacyResult, microResult] = await Promise.allSettled([
    fetch(legacyUrl).then(r => r.json()),
    fetch(microUrl).then(r => r.json())
  ]);
  
  const legacyLatency = Date.now() - startLegacy;
  const microLatency = Date.now() - startMicro;
  
  // Extract data and errors
  const legacyData = legacyResult.status === 'fulfilled' ? legacyResult.value : null;
  const legacyError = legacyResult.status === 'rejected' ? legacyResult.reason : null;
  
  const microData = microResult.status === 'fulfilled' ? microResult.value : null;
  const microError = microResult.status === 'rejected' ? microResult.reason : null;
  
  // Send to validation service (non-blocking)
  sendValidation({
    endpoint,
    userId,
    requestParams,
    legacyData,
    microData,
    legacyError: legacyError ? String(legacyError) : null,
    microError: microError ? String(microError) : null,
    legacyLatency,
    microLatency,
    timestamp: new Date().toISOString()
  });
  
  // Always return legacy data (safe!)
  if (legacyResult.status === 'rejected') {
    throw new Error('Legacy service failed');
  }
  
  return legacyData as T;
}
