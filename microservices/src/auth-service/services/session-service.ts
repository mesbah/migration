/**
 * Session Service
 * 
 * Handles session-related operations in DynamoDB
 */

import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { docClient, TABLE_NAME } from '../../shared/dynamodb-client';
import { Keys } from '../../shared/types';
import { getUserById } from '../../dynamodb/data-access-layer';

export interface CreateSessionData {
  sessionId: string;
  userId: string;
  token: string;
  expiresAt: string;
  createdAt: string;
}

/**
 * Create a session in DynamoDB with TTL
 * Sessions for non-existent users are skipped (they'll expire anyway)
 */
export async function createSession(data: CreateSessionData): Promise<void> {
  const { sessionId, userId, token, expiresAt, createdAt } = data;
  
  try {
    // Check if user exists
    const user = await getUserById(userId);
    if (!user) {
      console.warn(`⚠️  [SESSION_SERVICE] User ${userId} not found, skipping session`);
      // Sessions for non-existent users can be ignored (they'll expire anyway)
      return;
    }

    // Calculate TTL (Unix timestamp in seconds)
    const ttl = Math.floor(new Date(expiresAt).getTime() / 1000);

    // Create session in DynamoDB
    const sessionItem = {
      ...Keys.session(userId, sessionId),
      ...Keys.tokenGSI(token),
      entity_type: 'session',
      token,
      expires_at: expiresAt,
      ttl, // DynamoDB will auto-delete when TTL expires
      created_at: createdAt
    };

    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: sessionItem
    }));

    console.log(`✅ [SESSION_SERVICE] Session created for user ${userId}`);
  } catch (error) {
    console.error(`❌ [SESSION_SERVICE] Failed to create session ${sessionId}:`, error);
    throw error;
  }
}
