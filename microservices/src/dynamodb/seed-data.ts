/**
 * Seed Data Script
 * 
 * Populates the DynamoDB table with sample data for testing.
 * Creates 5 users with multiple roles and seats.
 * 
 * Run with: pnpm run seed-data
 */

import { createUser, createRole, createSeat, createSession } from './data-access-layer';

async function seedData() {
  console.log('\n🌱 Seeding DynamoDB with sample data...\n');

  try {
    // User 1: Admin with multiple roles and seats
    console.log('Creating User 1: Admin...');
    const user1 = await createUser('admin@test.com', 'password123', 'Admin User');
    await createRole(user1.userId, 'admin', 'Administrator with full access');
    await createRole(user1.userId, 'developer', 'Can develop and deploy');
    await createSeat(user1.userId, 'premium', 'active');
    await createSeat(user1.userId, 'standard', 'active');
    await createSession(user1.userId, 24);
    console.log('  ✅ Created admin@test.com\n');

    // User 2: Manager
    console.log('Creating User 2: Manager...');
    const user2 = await createUser('manager@test.com', 'password123', 'Manager User');
    await createRole(user2.userId, 'manager', 'Team manager');
    await createRole(user2.userId, 'user', 'Standard user access');
    await createSeat(user2.userId, 'standard', 'active');
    await createSession(user2.userId, 24);
    console.log('  ✅ Created manager@test.com\n');

    // User 3: Developer with trial seat
    console.log('Creating User 3: Developer...');
    const user3 = await createUser('developer@test.com', 'password123', 'Developer User');
    await createRole(user3.userId, 'developer', 'Software developer');
    await createSeat(user3.userId, 'trial', 'pending');
    await createSession(user3.userId, 24);
    console.log('  ✅ Created developer@test.com\n');

    // User 4: Regular user
    console.log('Creating User 4: Regular User...');
    const user4 = await createUser('user@test.com', 'password123', 'Regular User');
    await createRole(user4.userId, 'user', 'Standard user access');
    await createSeat(user4.userId, 'basic', 'active');
    await createSession(user4.userId, 24);
    console.log('  ✅ Created user@test.com\n');

    // User 5: Viewer with inactive seat
    console.log('Creating User 5: Viewer...');
    const user5 = await createUser('viewer@test.com', 'password123', 'Viewer User');
    await createRole(user5.userId, 'viewer', 'Read-only access');
    await createSeat(user5.userId, 'basic', 'inactive');
    await createSession(user5.userId, 24);
    console.log('  ✅ Created viewer@test.com\n');

    console.log('✅ Seeding completed successfully!\n');
    console.log('📋 Summary:');
    console.log('   - 5 users created');
    console.log('   - Multiple roles assigned');
    console.log('   - Multiple seats assigned');
    console.log('   - Active sessions created\n');
    console.log('🔐 Test Credentials:');
    console.log('   Email: admin@test.com');
    console.log('   Password: password123\n');
    console.log('Next steps:');
    console.log('   - Run "pnpm run test-queries" to test all access patterns\n');

  } catch (error: any) {
    console.error('❌ Error seeding data:', error.message);
    if (error.name === 'ConditionalCheckFailedException') {
      console.log('   Some users already exist. Delete and recreate table to reseed.\n');
    }
    throw error;
  }
}

// Run the script
seedData()
  .then(() => {
    console.log('✨ Script completed\n');
    process.exit(0);
  })
  .catch((error) => {
    console.error('💥 Script failed:', error);
    process.exit(1);
  });
