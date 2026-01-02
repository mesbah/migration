/**
 * Validation Service for Phase 3
 * 
 * Compares responses from Legacy vs Microservice in real-time.
 * Logs differences and errors for monitoring and analysis.
 * 
 * This service runs independently and doesn't affect user responses.
 */

import express, { Request, Response } from 'express';
import cors from 'cors';
import * as fs from 'fs';
import * as path from 'path';

const app = express();
const PORT = 6000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Log file for validation results
const LOG_DIR = path.join(__dirname, '../../../validation-logs');
const LOG_FILE = path.join(LOG_DIR, `validation-${new Date().toISOString().split('T')[0]}.jsonl`);

// Ensure log directory exists
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

interface ValidationRequest {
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

// Statistics tracking
let stats = {
  totalValidations: 0,
  matches: 0,
  mismatches: 0,
  microErrors: 0,
  legacyErrors: 0,
  startTime: new Date()
};

/**
 * Main validation endpoint
 * Receives comparison data from GraphQL gateway
 */
app.post('/validate', async (req: Request, res: Response) => {
  const validation: ValidationRequest = req.body;
  
  // Respond immediately (non-blocking for gateway)
  res.status(202).json({ received: true });
  
  // Process validation asynchronously
  try {
    const result = await validateData(validation);
    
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
    
    // Log based on severity
    logValidationResult(result);
    
    // Store to file for analysis
    appendToLogFile(result);
    
  } catch (error) {
    console.error('❌ [VALIDATION] Processing error:', error);
  }
});

/**
 * Validate and compare data from both services
 */
async function validateData(validation: ValidationRequest): Promise<ValidationResult> {
  const result: ValidationResult = {
    endpoint: validation.endpoint,
    userId: validation.userId,
    timestamp: validation.timestamp,
    hasDifferences: false,
    differences: [],
    microserviceError: !!validation.microError,
    legacyError: !!validation.legacyError,
    legacyLatency: validation.legacyLatency,
    microLatency: validation.microLatency,
    severity: 'ok'
  };
  
  // If either service errored, that's an issue
  if (validation.microError) {
    result.hasDifferences = true;
    result.severity = 'error';
    result.differences.push(`Microservice error: ${JSON.stringify(validation.microError)}`);
  }
  
  if (validation.legacyError) {
    result.hasDifferences = true;
    result.severity = 'error';
    result.differences.push(`Legacy error: ${JSON.stringify(validation.legacyError)}`);
  }
  
  // If both services responded, compare data
  if (!validation.microError && !validation.legacyError && validation.legacyData && validation.microData) {
    const diffs = deepCompare(validation.legacyData, validation.microData);
    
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
      } else if (i >= legacy.length) {
        diffs.push(`${path}[${i}]: missing in legacy, exists in micro`);
      } else {
        diffs.push(`${path}[${i}]: exists in legacy, missing in micro`);
      }
    }
    return diffs;
  }
  
  // Handle objects
  const allKeys = new Set([...Object.keys(legacy), ...Object.keys(micro)]);
  
  for (const key of allKeys) {
    const legacyValue = legacy[key];
    const microValue = micro[key];
    
    if (!(key in micro)) {
      diffs.push(`${path}.${key}: exists in legacy, missing in micro`);
    } else if (!(key in legacy)) {
      diffs.push(`${path}.${key}: missing in legacy, exists in micro`);
    } else {
      const nestedDiffs = deepCompare(legacyValue, microValue, `${path}.${key}`);
      diffs.push(...nestedDiffs);
    }
  }
  
  return diffs;
}

/**
 * Log validation result to console
 */
function logValidationResult(result: ValidationResult): void {
  if (result.severity === 'ok') {
    // Silent for matches (can enable for debugging)
    // console.log(`✅ [VALIDATION] ${result.endpoint} - Match`);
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
 * Append validation result to log file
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
 * Statistics endpoint
 */
app.get('/stats', (req: Request, res: Response) => {
  const uptime = Date.now() - stats.startTime.getTime();
  const uptimeMinutes = Math.floor(uptime / 60000);
  
  const matchRate = stats.totalValidations > 0
    ? ((stats.matches / stats.totalValidations) * 100).toFixed(2)
    : '0.00';
  
  const microErrorRate = stats.totalValidations > 0
    ? ((stats.microErrors / stats.totalValidations) * 100).toFixed(2)
    : '0.00';
  
  res.json({
    uptime: `${uptimeMinutes} minutes`,
    totalValidations: stats.totalValidations,
    matches: stats.matches,
    mismatches: stats.mismatches,
    matchRate: `${matchRate}%`,
    microserviceErrors: stats.microErrors,
    microserviceErrorRate: `${microErrorRate}%`,
    legacyErrors: stats.legacyErrors,
    startTime: stats.startTime.toISOString()
  });
});

/**
 * Health check
 */
app.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'validation-service',
    timestamp: new Date().toISOString()
  });
});

/**
 * Reset statistics (for testing)
 */
app.post('/reset-stats', (req: Request, res: Response) => {
  stats = {
    totalValidations: 0,
    matches: 0,
    mismatches: 0,
    microErrors: 0,
    legacyErrors: 0,
    startTime: new Date()
  };
  res.json({ message: 'Statistics reset' });
});

// Start server
app.listen(PORT, () => {
  console.log('\n🔍 Validation Service Started');
  console.log('='.repeat(60));
  console.log(`   Port: ${PORT}`);
  console.log(`   Endpoints:`);
  console.log(`   - POST /validate - Receive validation requests`);
  console.log(`   - GET /stats - View statistics`);
  console.log(`   - GET /health - Health check`);
  console.log(`   Log file: ${LOG_FILE}`);
  console.log('='.repeat(60));
  console.log('\n📊 Waiting for validation requests...\n');
});
