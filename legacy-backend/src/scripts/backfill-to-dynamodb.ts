/**
 * Phase 2.5: Backfill Historical Data to DynamoDB
 * 
 * This script reads all existing users from SQLite and publishes events
 * to Kafka so they get replicated to DynamoDB via the microservice.
 * 
 * Usage: pnpm backfill
 */

import * as fs from 'fs';
import * as path from 'path';
import { initKafka, publishEvent, createEvent, disconnectKafka } from '../events/publisher';
import { UserCreatedEvent, RoleAssignedEvent, SeatAssignedEvent, SessionCreatedEvent } from '../events/schemas';

const DB_PATH = path.join(__dirname, '../../data.json');

interface User {
  id: string;
  email: string;
  password: string;
  name: string;
  created_at: string;
}

interface Role {
  id: string;
  user_id: string;
  role_name: string;
  description: string;
}

interface Seat {
  id: string;
  user_id: string;
  seat_type: string;
  status: string;
}

interface Session {
  id: string;
  user_id: string;
  token: string;
  expires_at: string;
  created_at: string;
}

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function backfillData() {
  console.log('\n🔄 Phase 2.5: Backfill Historical Data to DynamoDB\n');
  console.log('='.repeat(60));
  
  try {
    // Initialize Kafka connection
    console.log('\n📡 Connecting to Kafka...');
    await initKafka();
    console.log('✅ Connected to Kafka\n');

    // Load JSON database
    console.log('📂 Reading JSON database...');
    if (!fs.existsSync(DB_PATH)) {
      throw new Error(`Database file not found at ${DB_PATH}`);
    }
    
    const dbContent = fs.readFileSync(DB_PATH, 'utf-8');
    const db = JSON.parse(dbContent);
    console.log('✅ Database loaded\n');

    // Get all users
    console.log('👥 Reading users from database...');
    const users = db.users as User[];
    console.log(`✅ Found ${users.length} users\n`);

    // Get all roles
    console.log('🎭 Reading roles from database...');
    const roles = db.roles as Role[];
    console.log(`✅ Found ${roles.length} roles\n`);

    // Get all seats
    console.log('💺 Reading seats from database...');
    const seats = db.seats as Seat[];
    console.log(`✅ Found ${seats.length} seats\n`);

    // Get all sessions
    console.log('🔑 Reading sessions from database...');
    const sessions = db.sessions as Session[];
    console.log(`✅ Found ${sessions.length} sessions\n`);

    console.log('='.repeat(60));
    console.log('\n📤 Publishing events to Kafka...\n');

    let userCount = 0;
    let roleCount = 0;
    let seatCount = 0;
    let sessionCount = 0;

    // Process each user
    for (const user of users) {
      console.log(`\n👤 Processing user: ${user.email} (${user.id})`);

      // 1. Publish USER_CREATED event
      try {
        await publishEvent('auth.users', createEvent<UserCreatedEvent>('USER_CREATED', {
          userId: user.id,
          email: user.email,
          name: user.name,
          password: user.password, // Already hashed
          createdAt: user.created_at
        }));
        userCount++;
        console.log('   ✅ USER_CREATED event published');
      } catch (error) {
        console.error('   ❌ Failed to publish USER_CREATED:', error);
      }

      // Small delay to avoid overwhelming Kafka
      await sleep(50);

      // 2. Publish ROLE_ASSIGNED events for this user
      const userRoles = roles.filter(r => r.user_id === user.id);
      for (const role of userRoles) {
        try {
          await publishEvent('auth.roles', createEvent<RoleAssignedEvent>('ROLE_ASSIGNED', {
            roleId: role.id,
            userId: user.id,
            roleName: role.role_name,
            description: role.description,
            createdAt: user.created_at
          }));
          roleCount++;
          console.log(`   ✅ ROLE_ASSIGNED event published: ${role.role_name}`);
        } catch (error) {
          console.error(`   ❌ Failed to publish ROLE_ASSIGNED for ${role.role_name}:`, error);
        }
        await sleep(50);
      }

      // 3. Publish SEAT_ASSIGNED events for this user
      const userSeats = seats.filter(s => s.user_id === user.id);
      for (const seat of userSeats) {
        try {
          await publishEvent('auth.seats', createEvent<SeatAssignedEvent>('SEAT_ASSIGNED', {
            seatId: seat.id,
            userId: user.id,
            seatType: seat.seat_type,
            status: seat.status,
            createdAt: user.created_at
          }));
          seatCount++;
          console.log(`   ✅ SEAT_ASSIGNED event published: ${seat.seat_type}`);
        } catch (error) {
          console.error(`   ❌ Failed to publish SEAT_ASSIGNED for ${seat.seat_type}:`, error);
        }
        await sleep(50);
      }

      // 4. Publish SESSION_CREATED events for this user
      const userSessions = sessions.filter(s => s.user_id === user.id);
      for (const session of userSessions) {
        try {
          await publishEvent('auth.sessions', createEvent<SessionCreatedEvent>('SESSION_CREATED', {
            sessionId: session.id,
            userId: user.id,
            token: session.token,
            expiresAt: session.expires_at,
            createdAt: session.created_at
          }));
          sessionCount++;
          console.log(`   ✅ SESSION_CREATED event published`);
        } catch (error) {
          console.error(`   ❌ Failed to publish SESSION_CREATED:`, error);
        }
        await sleep(50);
      }
    }

    console.log('\n' + '='.repeat(60));
    console.log('\n✅ Backfill Complete!\n');
    console.log('📊 Summary:');
    console.log(`   - Users published: ${userCount} / ${users.length}`);
    console.log(`   - Roles published: ${roleCount} / ${roles.length}`);
    console.log(`   - Seats published: ${seatCount} / ${seats.length}`);
    console.log(`   - Sessions published: ${sessionCount} / ${sessions.length}`);
    console.log('\n⏳ Events are now being processed by the microservice...');
    console.log('   Monitor the microservice logs to see progress.');
    console.log('\n💡 Next Steps:');
    console.log('   1. Wait for microservice to process all events (check logs)');
    console.log('   2. Run validation script: pnpm validate-migration');
    console.log('   3. Once validated, proceed to Phase 3 (traffic routing)');
    console.log('\n' + '='.repeat(60) + '\n');

  } catch (error) {
    console.error('\n❌ Backfill failed:', error);
    process.exit(1);
  } finally {
    // Disconnect from Kafka
    await disconnectKafka();
    process.exit(0);
  }
}

// Run the backfill
backfillData();
