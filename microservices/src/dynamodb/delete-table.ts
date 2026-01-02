/**
 * Delete Table Script
 * 
 * Deletes the DynamoDB table. Use with caution!
 * 
 * Run with: pnpm run delete-table
 */

import { DeleteTableCommand } from '@aws-sdk/client-dynamodb';
import { dynamoDBClient, TABLE_NAME } from '../shared/dynamodb-client';

async function deleteTable() {
  console.log('\n⚠️  WARNING: About to delete table...\n');
  console.log(`   Table Name: ${TABLE_NAME}`);
  console.log('   This action cannot be undone!\n');

  try {
    const command = new DeleteTableCommand({ TableName: TABLE_NAME });
    await dynamoDBClient.send(command);

    console.log(`✅ Table "${TABLE_NAME}" deleted successfully!\n`);
    console.log('To recreate the table:');
    console.log('   pnpm run create-table\n');

  } catch (error: any) {
    if (error.name === 'ResourceNotFoundException') {
      console.log(`⚠️  Table "${TABLE_NAME}" does not exist.\n`);
    } else {
      console.error('❌ Error deleting table:', error.message);
      throw error;
    }
  }
}

// Run the script
deleteTable()
  .then(() => {
    console.log('✨ Script completed\n');
    process.exit(0);
  })
  .catch((error) => {
    console.error('💥 Script failed:', error);
    process.exit(1);
  });
