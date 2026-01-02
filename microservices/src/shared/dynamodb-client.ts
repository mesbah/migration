/**
 * DynamoDB Client Configuration
 * Supports both local DynamoDB (for development) and AWS DynamoDB (for production)
 */

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

// Configuration
const isLocal = process.env.NODE_ENV === 'development' || process.env.DYNAMODB_ENDPOINT;

const config: any = {
  region: process.env.AWS_REGION || 'us-east-1',
};

// For local DynamoDB, use custom endpoint
if (isLocal) {
  config.endpoint = process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000';
  config.credentials = {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'local',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'local',
  };
}

// Create base DynamoDB client
const client = new DynamoDBClient(config);

// Create Document Client (easier to work with, handles marshalling/unmarshalling)
export const docClient = DynamoDBDocumentClient.from(client, {
  marshallOptions: {
    // Whether to automatically convert empty strings, blobs, and sets to null
    convertEmptyValues: false,
    // Whether to remove undefined values while marshalling
    removeUndefinedValues: true,
    // Whether to convert typeof object to map attribute
    convertClassInstanceToMap: false,
  },
  unmarshallOptions: {
    // Whether to return numbers as a string instead of converting them to native JavaScript numbers
    wrapNumbers: false,
  },
});

// Export raw client for table operations (create, delete, etc.)
export const dynamoDBClient = client;

// Table name
export const TABLE_NAME = process.env.TABLE_NAME || 'AppData';

// Log configuration
console.log('🔧 DynamoDB Configuration:');
console.log(`   Region: ${config.region}`);
console.log(`   Endpoint: ${isLocal ? config.endpoint : 'AWS Default'}`);
console.log(`   Table Name: ${TABLE_NAME}`);
console.log(`   Environment: ${process.env.NODE_ENV || 'not set'}`);
