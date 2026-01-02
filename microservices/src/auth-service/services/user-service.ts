/**
 * User Service
 * 
 * Handles user-related operations in DynamoDB
 */

import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { docClient, TABLE_NAME } from '../../shared/dynamodb-client';
import { Keys } from '../../shared/types';
import { getUserById } from '../../dynamodb/data-access-layer';

export interface CreateUserData {
  userId: string;
  email: string;
  name: string;
  password: string;
  createdAt: string;
}

/**
 * Create a new user in DynamoDB
 * Implements idempotency - same user created twice = same result
 */
export async function createUser(data: CreateUserData): Promise<void> {
  const { userId, email, name, password, createdAt } = data;
  
  try {
    // Check if user already exists (idempotency)
    const existing = await getUserById(userId);
    if (existing) {
      console.log(`⏭️  [USER_SERVICE] User ${userId} already exists, skipping`);
      return;
    }

    // Create user in DynamoDB
    const userItem = {
      ...Keys.user(userId),
      ...Keys.emailGSI(email),
      entity_type: 'user',
      email,
      password, // Already hashed from legacy
      name,
      created_at: createdAt
    };

    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: userItem,
      ConditionExpression: 'attribute_not_exists(PK)' // Prevent duplicates
    }));

    console.log(`✅ [USER_SERVICE] User created: ${email} (${userId})`);
  } catch (error: any) {
    if (error.name === 'ConditionalCheckFailedException') {
      console.log(`⏭️  [USER_SERVICE] User ${userId} already exists (conditional check), skipping`);
      return;
    }
    console.error(`❌ [USER_SERVICE] Failed to create user ${userId}:`, error);
    throw error;
  }
}
