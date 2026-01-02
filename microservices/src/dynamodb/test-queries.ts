/**
 * Test Queries Script
 * 
 * Demonstrates all access patterns supported by the single-table design.
 * Run after seeding data.
 * 
 * Run with: pnpm run test-queries
 */

import {
  getUserByEmail,
  getUserById,
  getRolesByUserId,
  getUsersByRole,
  getSeatsByUserId,
  getSessionByToken,
  getUserProfile,
  verifyPassword
} from './data-access-layer';

async function testQueries() {
  console.log('\n🧪 Testing DynamoDB Access Patterns...\n');
  console.log('=' .repeat(60));

  try {
    // Test 1: Get user by email (login flow)
    console.log('\n📧 Test 1: Get User by Email (Login)');
    console.log('-'.repeat(60));
    const user = await getUserByEmail('admin@test.com');
    if (user) {
      console.log('✅ Found user:', {
        id: user.id,
        email: user.email,
        name: user.name
      });
      
      // Verify password
      const isValid = await verifyPassword('password123', user.password);
      console.log(`🔐 Password verification: ${isValid ? '✅ Valid' : '❌ Invalid'}`);
    } else {
      console.log('❌ User not found');
    }

    // Test 2: Get user by ID
    console.log('\n👤 Test 2: Get User by ID');
    console.log('-'.repeat(60));
    if (user) {
      const userById = await getUserById(user.id);
      if (userById) {
        console.log('✅ Found user:', {
          id: userById.id,
          name: userById.name
        });
      }
    }

    // Test 3: Get all roles for user
    console.log('\n🎭 Test 3: Get All Roles for User');
    console.log('-'.repeat(60));
    if (user) {
      const roles = await getRolesByUserId(user.id);
      console.log(`✅ Found ${roles.length} role(s):`);
      roles.forEach((role, index) => {
        console.log(`   ${index + 1}. ${role.role_name} - ${role.description}`);
      });
    }

    // Test 4: Get all users with specific role (admin)
    console.log('\n👥 Test 4: Get All Users with "admin" Role');
    console.log('-'.repeat(60));
    const admins = await getUsersByRole('admin');
    console.log(`✅ Found ${admins.length} admin(s):`);
    admins.forEach((admin, index) => {
      console.log(`   ${index + 1}. User ID: ${admin.userId}, Role ID: ${admin.roleId}`);
    });

    // Test 5: Get all users with specific role (developer)
    console.log('\n💻 Test 5: Get All Users with "developer" Role');
    console.log('-'.repeat(60));
    const developers = await getUsersByRole('developer');
    console.log(`✅ Found ${developers.length} developer(s):`);
    developers.forEach((dev, index) => {
      console.log(`   ${index + 1}. User ID: ${dev.userId}`);
    });

    // Test 6: Get all seats for user
    console.log('\n💺 Test 6: Get All Seats for User');
    console.log('-'.repeat(60));
    if (user) {
      const seats = await getSeatsByUserId(user.id);
      console.log(`✅ Found ${seats.length} seat(s):`);
      seats.forEach((seat, index) => {
        console.log(`   ${index + 1}. ${seat.seat_type} - ${seat.status}`);
      });
    }

    // Test 7: Get complete user profile (THE KILLER FEATURE!)
    console.log('\n🌟 Test 7: Get Complete User Profile (ONE QUERY!)');
    console.log('-'.repeat(60));
    console.log('This is the "killer feature" of single-table design!');
    console.log('ONE query returns user + roles + seats + sessions.\n');
    
    if (user) {
      const profile = await getUserProfile(user.id);
      if (profile) {
        console.log('✅ Complete Profile Retrieved:');
        console.log('\n   User:');
        console.log(`     - Name: ${profile.user?.name}`);
        console.log(`     - Email: ${profile.user?.email}`);
        
        console.log(`\n   Roles (${profile.roles.length}):`);
        profile.roles.forEach((role, index) => {
          console.log(`     ${index + 1}. ${role.role_name}`);
        });
        
        console.log(`\n   Seats (${profile.seats.length}):`);
        profile.seats.forEach((seat, index) => {
          console.log(`     ${index + 1}. ${seat.seat_type} (${seat.status})`);
        });
        
        console.log(`\n   Active Sessions (${profile.sessions.length}):`);
        profile.sessions.forEach((session, index) => {
          console.log(`     ${index + 1}. Token: ${session.token.substring(0, 20)}...`);
        });
        
        console.log('\n   💡 In a multi-table design, this would require 4+ queries!');
        console.log('   💡 With single-table design: Just ONE query!');
      }
    }

    // Test 8: Test with different user
    console.log('\n👨‍💼 Test 8: Get Manager User Profile');
    console.log('-'.repeat(60));
    const manager = await getUserByEmail('manager@test.com');
    if (manager) {
      const managerProfile = await getUserProfile(manager.id);
      if (managerProfile) {
        console.log('✅ Manager Profile:');
        console.log(`   Name: ${managerProfile.user?.name}`);
        console.log(`   Roles: ${managerProfile.roles.map(r => r.role_name).join(', ')}`);
        console.log(`   Seats: ${managerProfile.seats.map(s => s.seat_type).join(', ')}`);
      }
    }

    // Summary
    console.log('\n' + '='.repeat(60));
    console.log('✅ All Tests Completed Successfully!');
    console.log('='.repeat(60));
    
    console.log('\n📊 Access Patterns Demonstrated:');
    console.log('   1. ✅ Query by email (GSI-1: EmailIndex)');
    console.log('   2. ✅ Get by ID (Primary Key)');
    console.log('   3. ✅ Get all roles for user (PK + SK prefix)');
    console.log('   4. ✅ Get users by role (GSI-3: RoleIndex)');
    console.log('   5. ✅ Get all seats for user (PK + SK prefix)');
    console.log('   6. ✅ Get complete profile (PK query - ONE query!)');
    
    console.log('\n💡 Key Insights:');
    console.log('   - Single query retrieves user + roles + seats + sessions');
    console.log('   - All data co-located in same partition (fast!)');
    console.log('   - GSIs enable efficient lookups by email and role');
    console.log('   - Supports multiple roles and seats per user');
    
    console.log('\n📚 Next Steps:');
    console.log('   - Review TABLE_DESIGN.md for design rationale');
    console.log('   - Examine data-access-layer.ts for implementation');
    console.log('   - Build microservices using these functions\n');

  } catch (error: any) {
    console.error('\n❌ Error during testing:', error.message);
    console.log('\n💡 Troubleshooting:');
    console.log('   1. Make sure DynamoDB Local is running:');
    console.log('      docker-compose up dynamodb-local');
    console.log('   2. Make sure table is created:');
    console.log('      pnpm run create-table');
    console.log('   3. Make sure data is seeded:');
    console.log('      pnpm run seed-data\n');
    throw error;
  }
}

// Run the tests
testQueries()
  .then(() => {
    console.log('✨ Test script completed\n');
    process.exit(0);
  })
  .catch((error) => {
    console.error('💥 Test script failed:', error);
    process.exit(1);
  });
