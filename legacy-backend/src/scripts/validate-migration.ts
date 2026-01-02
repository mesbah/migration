/**
 * Validation Script for Phase 2.5
 * 
 * Compares data between Legacy (JSON) and DynamoDB to ensure
 * backfill was successful and all data is consistent.
 * 
 * Usage: pnpm validate
 */

import * as fs from 'fs';
import * as path from 'path';

const DB_PATH = path.join(__dirname, '../../data.json');
const DYNAMODB_ENDPOINT = 'http://localhost:5000';

interface User {
  id: string;
  email: string;
  name: string;
  created_at: string;
}

interface ValidationResult {
  passed: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    totalUsers: number;
    usersInDynamoDB: number;
    usersMissing: number;
    rolesMatched: number;
    rolesMismatched: number;
    seatsMatched: number;
    seatsMismatched: number;
  };
}

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function validateMigration(): Promise<ValidationResult> {
  const result: ValidationResult = {
    passed: true,
    errors: [],
    warnings: [],
    stats: {
      totalUsers: 0,
      usersInDynamoDB: 0,
      usersMissing: 0,
      rolesMatched: 0,
      rolesMismatched: 0,
      seatsMatched: 0,
      seatsMismatched: 0
    }
  };

  console.log('\n🔍 Phase 2.5: Validation - Comparing Legacy vs DynamoDB\n');
  console.log('='.repeat(60));

  try {
    // Load legacy database
    console.log('\n📂 Loading legacy database...');
    if (!fs.existsSync(DB_PATH)) {
      result.errors.push(`Database file not found at ${DB_PATH}`);
      result.passed = false;
      return result;
    }

    const dbContent = fs.readFileSync(DB_PATH, 'utf-8');
    const db = JSON.parse(dbContent);
    const users = db.users as User[];
    const roles = db.roles;
    const seats = db.seats;

    console.log(`✅ Found ${users.length} users in legacy database\n`);
    result.stats.totalUsers = users.length;

    // Check microservice health
    console.log('🏥 Checking microservice health...');
    try {
      const healthResponse = await fetch(`${DYNAMODB_ENDPOINT}/health`);
      if (!healthResponse.ok) {
        result.errors.push('Microservice is not responding');
        result.passed = false;
        return result;
      }
      console.log('✅ Microservice is healthy\n');
    } catch (error) {
      result.errors.push('Cannot connect to microservice. Is it running on port 5000?');
      result.passed = false;
      return result;
    }

    console.log('='.repeat(60));
    console.log('\n🔍 Validating users...\n');

    // Validate each user
    for (const user of users) {
      console.log(`Checking user: ${user.email}`);
      
      // Check if user exists in DynamoDB
      try {
        const response = await fetch(`${DYNAMODB_ENDPOINT}/users/${user.id}`);
        
        if (!response.ok) {
          result.errors.push(`❌ User ${user.email} (${user.id}) not found in DynamoDB`);
          result.stats.usersMissing++;
          result.passed = false;
          console.log(`   ❌ NOT FOUND in DynamoDB`);
          continue;
        }

        const data = await response.json() as any;
        const dynamoUser = data.user;

        // Validate user data matches
        if (dynamoUser.email !== user.email) {
          result.errors.push(`❌ Email mismatch for user ${user.id}: ${user.email} vs ${dynamoUser.email}`);
          result.passed = false;
        }

        if (dynamoUser.name !== user.name) {
          result.errors.push(`❌ Name mismatch for user ${user.id}: ${user.name} vs ${dynamoUser.name}`);
          result.passed = false;
        }

        result.stats.usersInDynamoDB++;
        console.log(`   ✅ Found in DynamoDB`);

        // Validate roles
        const userRoles = roles.filter((r: any) => r.user_id === user.id);
        const rolesResponse = await fetch(`${DYNAMODB_ENDPOINT}/users/${user.id}/roles`);
        
        if (rolesResponse.ok) {
          const rolesData = await rolesResponse.json() as any;
          const dynamoRoles = rolesData.roles;

          if (userRoles.length !== dynamoRoles.length) {
            result.warnings.push(`⚠️  Role count mismatch for ${user.email}: ${userRoles.length} in legacy, ${dynamoRoles.length} in DynamoDB`);
            result.stats.rolesMismatched++;
          } else {
            result.stats.rolesMatched++;
            console.log(`   ✅ Roles matched (${userRoles.length})`);
          }
        }

        // Validate seats
        const userSeats = seats.filter((s: any) => s.user_id === user.id);
        const seatsResponse = await fetch(`${DYNAMODB_ENDPOINT}/users/${user.id}/seats`);
        
        if (seatsResponse.ok) {
          const seatsData = await seatsResponse.json() as any;
          const dynamoSeats = seatsData.seats;

          if (userSeats.length !== dynamoSeats.length) {
            result.warnings.push(`⚠️  Seat count mismatch for ${user.email}: ${userSeats.length} in legacy, ${dynamoSeats.length} in DynamoDB`);
            result.stats.seatsMismatched++;
          } else {
            result.stats.seatsMatched++;
            console.log(`   ✅ Seats matched (${userSeats.length})`);
          }
        }

        // Small delay to avoid overwhelming the API
        await sleep(100);

      } catch (error) {
        result.errors.push(`❌ Error checking user ${user.email}: ${error}`);
        result.passed = false;
      }
    }

    console.log('\n' + '='.repeat(60));
    console.log('\n📊 Validation Results\n');
    console.log('='.repeat(60));
    console.log('\nStatistics:');
    console.log(`   Total users in legacy: ${result.stats.totalUsers}`);
    console.log(`   Users found in DynamoDB: ${result.stats.usersInDynamoDB}`);
    console.log(`   Users missing: ${result.stats.usersMissing}`);
    console.log(`   Roles matched: ${result.stats.rolesMatched}`);
    console.log(`   Roles mismatched: ${result.stats.rolesMismatched}`);
    console.log(`   Seats matched: ${result.stats.seatsMatched}`);
    console.log(`   Seats mismatched: ${result.stats.seatsMismatched}`);

    if (result.errors.length > 0) {
      console.log('\n❌ Errors:');
      result.errors.forEach(error => console.log(`   ${error}`));
    }

    if (result.warnings.length > 0) {
      console.log('\n⚠️  Warnings:');
      result.warnings.forEach(warning => console.log(`   ${warning}`));
    }

    console.log('\n' + '='.repeat(60));
    
    if (result.passed && result.stats.usersMissing === 0) {
      console.log('\n✅ VALIDATION PASSED!\n');
      console.log('All users successfully migrated to DynamoDB.');
      console.log('\n💡 Next Steps:');
      console.log('   - You can now proceed to Phase 3 (traffic routing)');
      console.log('   - See MIGRATION_STRATEGY.md for details\n');
    } else {
      console.log('\n❌ VALIDATION FAILED!\n');
      console.log('Some users are missing or data is inconsistent.');
      console.log('\n💡 Troubleshooting:');
      console.log('   1. Check if microservice is running and processing events');
      console.log('   2. Check microservice logs for errors');
      console.log('   3. Try running backfill again: pnpm backfill');
      console.log('   4. Wait a few minutes for events to process');
      console.log('   5. Run validation again: pnpm validate\n');
    }

    console.log('='.repeat(60) + '\n');

  } catch (error) {
    console.error('\n❌ Validation error:', error);
    result.errors.push(`Validation failed: ${error}`);
    result.passed = false;
  }

  return result;
}

// Run validation
validateMigration().then(result => {
  process.exit(result.passed ? 0 : 1);
});
