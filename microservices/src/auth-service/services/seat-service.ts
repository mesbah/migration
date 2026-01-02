/**
 * Seat Service
 * 
 * Handles seat-related operations in DynamoDB
 */

import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { docClient, TABLE_NAME } from '../../shared/dynamodb-client';
import { Keys } from '../../shared/types';
import { getUserById } from '../../dynamodb/data-access-layer';

export interface AssignSeatData {
  seatId: string;
  userId: string;
  seatType: string;
  status: string;
  createdAt: string;
}

/**
 * Assign a seat to a user in DynamoDB
 * Waits for user if needed (throws error to trigger retry)
 */
export async function assignSeat(data: AssignSeatData): Promise<void> {
  const { seatId, userId, seatType, status, createdAt } = data;
  
  try {
    // Check if user exists first
    const user = await getUserById(userId);
    if (!user) {
      console.warn(`⚠️  [SEAT_SERVICE] User ${userId} not found, will retry`);
      throw new Error(`User ${userId} not found`);
    }

    // Create seat in DynamoDB
    const seatItem = {
      ...Keys.seat(userId, seatId),
      entity_type: 'seat',
      seat_type: seatType,
      status,
      created_at: createdAt
    };

    await docClient.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: seatItem
    }));

    console.log(`✅ [SEAT_SERVICE] Seat assigned: ${seatType} (${status}) to user ${userId}`);
  } catch (error: any) {
    if (error.message?.includes('not found')) {
      throw error; // Trigger retry for missing user
    }
    console.error(`❌ [SEAT_SERVICE] Failed to assign seat ${seatId}:`, error);
    throw error;
  }
}
