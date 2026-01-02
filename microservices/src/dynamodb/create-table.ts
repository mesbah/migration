/**
 * DynamoDB Table Creation Script
 * 
 * This script creates the single-table design for the authentication system.
 * 
 * Table Structure:
 * - Base Table: AppData with PK and SK
 * - GSI-1 (EmailIndex): For email-based user lookup
 * - GSI-2 (TokenIndex): For token-based session lookup
 * - GSI-3 (RoleIndex): For role-based user queries
 * 
 * Run with: pnpm run create-table
 */

import { CreateTableCommand, DescribeTableCommand } from '@aws-sdk/client-dynamodb';
import { dynamoDBClient, TABLE_NAME } from '../shared/dynamodb-client';

async function createTable() {
  console.log('\n🚀 Creating DynamoDB Table...\n');

  const tableParams = {
    TableName: TABLE_NAME,
    
    // Primary Key Schema
    KeySchema: [
      { AttributeName: 'PK', KeyType: 'HASH' as const },  // Partition key
      { AttributeName: 'SK', KeyType: 'RANGE' as const }  // Sort key
    ],
    
    // Attribute Definitions (only for keys, not all attributes)
    AttributeDefinitions: [
      { AttributeName: 'PK', AttributeType: 'S' as const },
      { AttributeName: 'SK', AttributeType: 'S' as const },
      { AttributeName: 'GSI1PK', AttributeType: 'S' as const },
      { AttributeName: 'GSI1SK', AttributeType: 'S' as const },
      { AttributeName: 'GSI2PK', AttributeType: 'S' as const },
      { AttributeName: 'GSI2SK', AttributeType: 'S' as const },
      { AttributeName: 'GSI3PK', AttributeType: 'S' as const },
      { AttributeName: 'GSI3SK', AttributeType: 'S' as const }
    ],
    
    // Global Secondary Indexes
    GlobalSecondaryIndexes: [
      {
        IndexName: 'EmailIndex',
        KeySchema: [
          { AttributeName: 'GSI1PK', KeyType: 'HASH' as const },
          { AttributeName: 'GSI1SK', KeyType: 'RANGE' as const }
        ],
        Projection: {
          ProjectionType: 'ALL' as const // Project all attributes
        },
        ProvisionedThroughput: {
          ReadCapacityUnits: 5,
          WriteCapacityUnits: 5
        }
      },
      {
        IndexName: 'TokenIndex',
        KeySchema: [
          { AttributeName: 'GSI2PK', KeyType: 'HASH' as const },
          { AttributeName: 'GSI2SK', KeyType: 'RANGE' as const }
        ],
        Projection: {
          ProjectionType: 'ALL' as const
        },
        ProvisionedThroughput: {
          ReadCapacityUnits: 5,
          WriteCapacityUnits: 5
        }
      },
      {
        IndexName: 'RoleIndex',
        KeySchema: [
          { AttributeName: 'GSI3PK', KeyType: 'HASH' as const },
          { AttributeName: 'GSI3SK', KeyType: 'RANGE' as const }
        ],
        Projection: {
          ProjectionType: 'ALL' as const
        },
        ProvisionedThroughput: {
          ReadCapacityUnits: 5,
          WriteCapacityUnits: 5
        }
      }
    ],
    
    // Billing Mode - using PROVISIONED for local DynamoDB
    ProvisionedThroughput: {
      ReadCapacityUnits: 5,
      WriteCapacityUnits: 5
    }
  };

  try {
    // Check if table already exists
    try {
      const describeCommand = new DescribeTableCommand({ TableName: TABLE_NAME });
      await dynamoDBClient.send(describeCommand);
      console.log(`⚠️  Table "${TABLE_NAME}" already exists!`);
      console.log(`   To recreate, run: pnpm delete-table && pnpm create-table\n`);
      return;
    } catch (error: any) {
      if (error.name !== 'ResourceNotFoundException') {
        throw error;
      }
      // Table doesn't exist, proceed with creation
    }

    // Create the table
    const createCommand = new CreateTableCommand(tableParams);
    await dynamoDBClient.send(createCommand);

    console.log(`✅ Table "${TABLE_NAME}" created successfully!\n`);
    
    // Print table details
    console.log('📋 Table Details:');
    console.log('   ┌─────────────────────────────────────────────────┐');
    console.log('   │ Primary Key Structure                           │');
    console.log('   ├─────────────────────────────────────────────────┤');
    console.log('   │ PK (Partition Key) - String                     │');
    console.log('   │ SK (Sort Key) - String                          │');
    console.log('   └─────────────────────────────────────────────────┘\n');
    
    console.log('   ┌─────────────────────────────────────────────────┐');
    console.log('   │ Global Secondary Indexes                        │');
    console.log('   ├─────────────────────────────────────────────────┤');
    console.log('   │ 1. EmailIndex                                   │');
    console.log('   │    - GSI1PK: EMAIL#<email>                      │');
    console.log('   │    - GSI1SK: USER                               │');
    console.log('   │    - Purpose: Login by email                    │');
    console.log('   │                                                 │');
    console.log('   │ 2. TokenIndex                                   │');
    console.log('   │    - GSI2PK: TOKEN#<token>                      │');
    console.log('   │    - GSI2SK: SESSION                            │');
    console.log('   │    - Purpose: Validate auth token               │');
    console.log('   │                                                 │');
    console.log('   │ 3. RoleIndex                                    │');
    console.log('   │    - GSI3PK: ROLE_NAME#<roleName>               │');
    console.log('   │    - GSI3SK: USER#<userId>                      │');
    console.log('   │    - Purpose: Query users by role               │');
    console.log('   └─────────────────────────────────────────────────┘\n');
    
    console.log('   ┌─────────────────────────────────────────────────┐');
    console.log('   │ Entity Types Stored                             │');
    console.log('   ├─────────────────────────────────────────────────┤');
    console.log('   │ • Users     (PK: USER#<id>, SK: METADATA)       │');
    console.log('   │ • Roles     (PK: USER#<id>, SK: ROLE#<roleId>)  │');
    console.log('   │ • Seats     (PK: USER#<id>, SK: SEAT#<seatId>)  │');
    console.log('   │ • Sessions  (PK: USER#<id>, SK: SESSION#<id>)   │');
    console.log('   └─────────────────────────────────────────────────┘\n');
    
    console.log('🎉 Table is ready to use!\n');
    console.log('Next steps:');
    console.log('   1. Run "pnpm run seed-data" to populate with sample data');
    console.log('   2. Run "pnpm run test-queries" to test access patterns\n');

  } catch (error: any) {
    console.error('❌ Error creating table:', error.message);
    if (error.name === 'ResourceInUseException') {
      console.log('   The table already exists.\n');
    } else {
      throw error;
    }
  }
}

// Run the script
createTable()
  .then(() => {
    console.log('✨ Script completed\n');
    process.exit(0);
  })
  .catch((error) => {
    console.error('💥 Script failed:', error);
    process.exit(1);
  });
