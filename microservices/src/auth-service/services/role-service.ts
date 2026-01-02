/**
 * Role Service
 * 
 * Handles role-related operations in DynamoDB
 */

import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { docClient, TABLE_NAME } from '../../shared/dynamodb-client';
import { Keys } from '../../shared/types';
import { getUserById } from '../../dynamodb/data-access-layer';

export interface AssignRoleData {
  roleId: string;
  userId: string;
  roleName: string;
  description: string;
  createdAt: string;
}

/**
 * Assign a role to a user in DynamoDB
 * Waits for user if needed (throws error to trigger retry)
 */
export async function assignRole(data: AssignRoleData): Promise<void> {
  const { roleId, userId, roleName, description, createdAt } = data;
  
  try {
    // Check if user exists first
    const user = await getUserById(userId);
    if (!user) {
      console.warn(`⚠️  [ROLE_SERVICE] User ${userId} not found, will retry`);
      throw new Error(`User ${userId} not found`); // Trigger retry
    }

    // Create role in DynamoDB
    const roleItem = {
      ...Keys.role(userId, roleId),
      ...Keys.roleNameGSI(roleName, userId),
      entity_type: 'role',
      role_name: roleName,
      description,
      created_at: createdAt
    };

    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: roleItem
    }));

    console.log(`✅ [ROLE_SERVICE] Role assigned: ${roleName} to user ${userId}`);
  } catch (error: any) {
    if (error.message?.includes('not found')) {
      throw error; // Trigger retry for missing user
    }
    console.error(`❌ [ROLE_SERVICE] Failed to assign role ${roleId}:`, error);
    throw error;
  }
}
