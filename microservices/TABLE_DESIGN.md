# DynamoDB Single-Table Design Documentation

## Overview

This document explains the single-table design pattern used for storing authentication data in DynamoDB. This design supports users, roles, seats, and sessions in a single table with optimal query performance.

---

## Table of Contents

1. [Why Single-Table Design?](#why-single-table-design)
2. [Access Patterns](#access-patterns)
3. [Table Schema](#table-schema)
4. [Entity Patterns](#entity-patterns)
5. [Global Secondary Indexes](#global-secondary-indexes)
6. [Data Examples](#data-examples)
7. [Query Examples](#query-examples)
8. [Design Decisions](#design-decisions)

---

## Why Single-Table Design?

### The Problem with Multiple Tables in DynamoDB

In traditional relational databases:
- You normalize data (separate tables for users, roles, seats)
- **JOIN operations** combine data at query time
- This is efficient for SQL databases

In DynamoDB:
- ❌ **No JOIN operations** - DynamoDB doesn't support joins
- ❌ **Multiple queries** - Each table requires a separate network call
- ❌ **Higher latency** - Multiple round trips increase response time
- ❌ **Higher cost** - You pay for each query operation

### The Solution: Single-Table Design

Store related data together using composite keys:

✅ **One query retrieves everything** - User + Roles + Seats in ONE query
✅ **Lower latency** - Single network round trip
✅ **Lower cost** - One query instead of many
✅ **Better performance** - Data locality in the same partition
✅ **Scalable** - Proven pattern used by Netflix, Amazon, etc.

**Key Principle:**
> "Store data the way you access it, not the way you think about it"

---

## Access Patterns

All query patterns this table supports:

| # | Access Pattern | Operation | Use Case |
|---|---|---|---|
| 1 | Get user by ID | GetItem/Query | Profile page, validation |
| 2 | Get user by email | Query GSI-1 | Login |
| 3 | Get all roles for user | Query | Authorization checks |
| 4 | Get specific role | GetItem | Role verification |
| 5 | Get all users with role X | Query GSI-3 | Admin dashboard |
| 6 | Get all seats for user | Query | License management |
| 7 | Get specific seat | GetItem | Seat verification |
| 8 | Get session by token | Query GSI-2 | Authentication |
| 9 | Get all sessions for user | Query | Security dashboard |
| 10 | Get complete user profile | Query | Dashboard (ONE query!) |

---

## Table Schema

### Base Table: AppData

```
Table Name: AppData
Primary Key: 
  - PK (Partition Key) - String
  - SK (Sort Key) - String
Billing Mode: Pay-per-request
TTL Attribute: ttl (for automatic session cleanup)
```

### Attribute Definitions

Only attributes used in keys need to be defined:

```javascript
{
  PK: String,        // Partition Key
  SK: String,        // Sort Key
  GSI1PK: String,    // Email Index PK
  GSI1SK: String,    // Email Index SK
  GSI2PK: String,    // Token Index PK
  GSI2SK: String,    // Token Index SK
  GSI3PK: String,    // Role Index PK
  GSI3SK: String     // Role Index SK
}
```

---

## Entity Patterns

### 1. User Entity

```
PK: USER#<userId>
SK: METADATA
GSI1PK: EMAIL#<email>
GSI1SK: USER

Attributes:
- entity_type: "user"
- email: string
- password: string (hashed)
- name: string
- created_at: ISO timestamp
```

**Example:**
```json
{
  "PK": "USER#user-123",
  "SK": "METADATA",
  "GSI1PK": "EMAIL#john@example.com",
  "GSI1SK": "USER",
  "entity_type": "user",
  "email": "john@example.com",
  "password": "$2b$10$hashed...",
  "name": "John Doe",
  "created_at": "2026-01-01T12:00:00Z"
}
```

### 2. Role Entity (Multiple per User)

```
PK: USER#<userId>
SK: ROLE#<roleId>
GSI3PK: ROLE_NAME#<roleName>
GSI3SK: USER#<userId>

Attributes:
- entity_type: "role"
- role_name: string (admin, manager, developer, user, viewer)
- description: string
- created_at: ISO timestamp
```

**Why ROLE#<roleId> instead of just ROLE?**
- Allows **multiple roles** per user
- Each role gets a unique SK: ROLE#role-001, ROLE#role-002, etc.
- Can add/remove individual roles without conflicts

**Example:**
```json
{
  "PK": "USER#user-123",
  "SK": "ROLE#role-456",
  "GSI3PK": "ROLE_NAME#admin",
  "GSI3SK": "USER#user-123",
  "entity_type": "role",
  "role_name": "admin",
  "description": "Administrator with full access",
  "created_at": "2026-01-01T12:00:00Z"
}
```

### 3. Seat Entity (Multiple per User)

```
PK: USER#<userId>
SK: SEAT#<seatId>

Attributes:
- entity_type: "seat"
- seat_type: string (premium, standard, basic, trial)
- status: string (active, inactive, pending)
- created_at: ISO timestamp
```

**Note:** No GSI for seats in Option C (cost optimization)

**Example:**
```json
{
  "PK": "USER#user-123",
  "SK": "SEAT#seat-789",
  "entity_type": "seat",
  "seat_type": "premium",
  "status": "active",
  "created_at": "2026-01-01T12:00:00Z"
}
```

### 4. Session Entity

```
PK: USER#<userId>
SK: SESSION#<sessionId>
GSI2PK: TOKEN#<token>
GSI2SK: SESSION

Attributes:
- entity_type: "session"
- token: string
- expires_at: ISO timestamp
- ttl: Unix timestamp (for DynamoDB TTL)
- created_at: ISO timestamp
```

**TTL (Time To Live):**
- DynamoDB automatically deletes expired sessions
- No manual cleanup needed
- Must be Unix timestamp (seconds since epoch)

**Example:**
```json
{
  "PK": "USER#user-123",
  "SK": "SESSION#session-999",
  "GSI2PK": "TOKEN#abc123token",
  "GSI2SK": "SESSION",
  "entity_type": "session",
  "token": "abc123token",
  "expires_at": "2026-01-02T12:00:00Z",
  "ttl": 1735833600,
  "created_at": "2026-01-01T12:00:00Z"
}
```

---

## Global Secondary Indexes

### GSI-1: EmailIndex

**Purpose:** Find user by email (login)

```
GSI1PK: EMAIL#<email> (Partition Key)
GSI1SK: USER (Sort Key)
Projection: ALL
```

**Query:**
```javascript
Query({
  IndexName: 'EmailIndex',
  KeyConditionExpression: 'GSI1PK = :email',
  ExpressionAttributeValues: {
    ':email': 'EMAIL#john@example.com'
  }
})
```

**Returns:** User profile

### GSI-2: TokenIndex

**Purpose:** Validate authentication token

```
GSI2PK: TOKEN#<token> (Partition Key)
GSI2SK: SESSION (Sort Key)
Projection: ALL
```

**Query:**
```javascript
Query({
  IndexName: 'TokenIndex',
  KeyConditionExpression: 'GSI2PK = :token',
  ExpressionAttributeValues: {
    ':token': 'TOKEN#abc123token'
  }
})
```

**Returns:** Session details (check expiration in code)

### GSI-3: RoleIndex

**Purpose:** Find all users with a specific role (admin dashboard)

```
GSI3PK: ROLE_NAME#<roleName> (Partition Key)
GSI3SK: USER#<userId> (Sort Key)
Projection: ALL
```

**Query:**
```javascript
Query({
  IndexName: 'RoleIndex',
  KeyConditionExpression: 'GSI3PK = :roleName',
  ExpressionAttributeValues: {
    ':roleName': 'ROLE_NAME#admin'
  }
})
```

**Returns:** All admin users

---

## Data Examples

### Complete User Data in Table

```
┌─────────────────────┬──────────────────────┬─────────────────────┐
│ PK                  │ SK                   │ Other Attributes    │
├─────────────────────┼──────────────────────┼─────────────────────┤
│ USER#user-123       │ METADATA             │ User profile data   │
│ USER#user-123       │ ROLE#role-001        │ admin role          │
│ USER#user-123       │ ROLE#role-002        │ developer role      │
│ USER#user-123       │ SEAT#seat-001        │ premium seat        │
│ USER#user-123       │ SEAT#seat-002        │ standard seat       │
│ USER#user-123       │ SESSION#session-001  │ Active session      │
└─────────────────────┴──────────────────────┴─────────────────────┘
```

**Key Insight:** All items share the same PK = `USER#user-123`
- Query with just PK returns ALL items (one query!)
- Items are stored together (same partition = fast)
- Sort key (SK) distinguishes entity types

---

## Query Examples

### 1. Login User (Get by Email)

```typescript
// Query GSI-1
const user = await getUserByEmail('john@example.com');
```

**DynamoDB Operation:**
```javascript
Query({
  TableName: 'AppData',
  IndexName: 'EmailIndex',
  KeyConditionExpression: 'GSI1PK = :email',
  ExpressionAttributeValues: {
    ':email': 'EMAIL#john@example.com'
  }
})
```

### 2. Get All Roles for User

```typescript
const roles = await getRolesByUserId('user-123');
```

**DynamoDB Operation:**
```javascript
Query({
  TableName: 'AppData',
  KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
  ExpressionAttributeValues: {
    ':pk': 'USER#user-123',
    ':sk': 'ROLE#'
  }
})
```

### 3. Get Complete User Profile (ONE QUERY!)

```typescript
const profile = await getUserProfile('user-123');
// Returns: { user, roles, seats, sessions }
```

**DynamoDB Operation:**
```javascript
Query({
  TableName: 'AppData',
  KeyConditionExpression: 'PK = :pk',
  ExpressionAttributeValues: {
    ':pk': 'USER#user-123'
  }
})
```

**This is the "killer feature" of single-table design!**
- One query returns user + all roles + all seats + all sessions
- In a multi-table design, this would require 4+ separate queries
- 4x faster, 4x cheaper

### 4. Find All Admin Users

```typescript
const admins = await getUsersByRole('admin');
```

**DynamoDB Operation:**
```javascript
Query({
  TableName: 'AppData',
  IndexName: 'RoleIndex',
  KeyConditionExpression: 'GSI3PK = :roleName',
  ExpressionAttributeValues: {
    ':roleName': 'ROLE_NAME#admin'
  }
})
```

---

## Design Decisions

### Decision 1: Why Option C (Partial GSIs)?

**Options Considered:**
- **Option A:** Only Email + Token GSIs
- **Option B:** Email + Token + Role + Seat GSIs
- **Option C:** Email + Token + Role GSIs ✅ **Selected**

**Rationale:**
- Need to query "all admins" frequently (admin dashboard)
- Don't need to query "all premium seats" (less common)
- Balance between functionality and cost
- Each GSI adds ~50% storage overhead

**Cost Comparison:**
```
Option A: ~2x storage (base + 2 GSIs)
Option B: ~4x storage (base + 4 GSIs)  💰💰💰💰
Option C: ~3x storage (base + 3 GSIs)  💰💰💰 ✅
```

### Decision 2: Multiple Roles/Seats per User

**Original Schema:** One role, one seat per user
**Updated Schema:** Multiple roles/seats ✅

**Implementation:**
```
Before: SK: ROLE              (only one allowed)
After:  SK: ROLE#<roleId>     (unlimited roles)
```

**Benefits:**
- Flexible: Users can have multiple roles (admin + developer)
- Scalable: No schema changes needed for new requirements
- Simple: Add/remove roles independently

### Decision 3: TTL for Sessions

**Feature:** DynamoDB Time To Live (TTL)

**Implementation:**
```json
{
  "ttl": 1735833600  // Unix timestamp
}
```

**Benefits:**
- ✅ Automatic cleanup of expired sessions
- ✅ No manual deletion logic needed
- ✅ No cost for TTL deletions
- ✅ Runs in background (doesn't affect performance)

**Caveat:** TTL deletion may take up to 48 hours (eventual)

### Decision 4: Composite Keys (PK + SK)

**Why not just PK?**

Simple key (PK only):
```
PK: USER#user-123
```
❌ Can only store ONE item per user
❌ Can't have user + roles + seats

Composite key (PK + SK):
```
PK: USER#user-123, SK: METADATA
PK: USER#user-123, SK: ROLE#role-001
PK: USER#user-123, SK: ROLE#role-002
```
✅ Can store UNLIMITED items per user
✅ All related data in same partition (fast queries)
✅ Can query by PK alone (returns all items)

---

## Performance Characteristics

### Query Complexity

| Operation | Time Complexity | Network Calls |
|---|---|---|
| Get user by email | O(log n) | 1 |
| Get user by ID | O(1) | 1 |
| Get all roles for user | O(log n) | 1 |
| Get all users with role X | O(log n) | 1 |
| Get complete profile | O(log n) | **1** ✨ |

**Multi-table equivalent:**
- Get complete profile: O(log n) but **4+ network calls** 🐌

### Cost Comparison

**Scenario:** Load user profile (user + roles + seats)

**Multi-table design:**
```
- Query Users table: 1 RCU
- Query Roles table: 1 RCU
- Query Seats table: 1 RCU
Total: 3 RCUs, 3 network calls
```

**Single-table design:**
```
- Query AppData: 1 RCU
Total: 1 RCU, 1 network call
```

**Savings:** 66% fewer RCUs, 66% faster ✅

---

## Best Practices

### 1. Always Use Prefixes

✅ Good: `USER#123`, `ROLE#456`, `EMAIL#john@example.com`
❌ Bad: `123`, `456`, `john@example.com`

**Why?**
- Prevents ID collisions
- Makes entity type obvious in logs
- Enables `begins_with` queries

### 2. Use Consistent Timestamps

✅ ISO 8601: `2026-01-01T12:00:00Z`
❌ Unix: `1735833600` (except for TTL)

**Why?**
- Human readable
- Sortable lexicographically
- Standard format

### 3. Add entity_type Attribute

```json
{
  "entity_type": "user"
}
```

**Why?**
- Easy filtering in composite queries
- Self-documenting data
- Useful for debugging

### 4. Use Conditional Writes

```javascript
PutCommand({
  Item: user,
  ConditionExpression: 'attribute_not_exists(PK)'
})
```

**Why?**
- Prevents duplicate users
- Atomic operations
- Data integrity

---

## Migration from Relational DB

### Legacy Schema (SQLite)

```sql
users: id, email, password, name
roles: id, user_id, role_name, description
seats: id, user_id, seat_type, status
sessions: id, user_id, token, expires_at
```

### Mapping to DynamoDB

| Legacy | DynamoDB |
|---|---|
| users.id | Extract from PK: USER#<id> |
| Separate tables | Same table, different SK patterns |
| Foreign keys | Embedded in PK (denormalization) |
| JOINs | Query with PK (data co-located) |

### Migration Strategy

1. **Dual Write:** Write to both legacy and DynamoDB
2. **Backfill:** Copy existing data to DynamoDB
3. **Validate:** Compare results from both sources
4. **Switch Reads:** Route reads to DynamoDB
5. **Deprecate:** Remove legacy DB

---

## Next Steps

1. **Install Dependencies:**
   ```bash
   cd microservices
   pnpm install
   ```

2. **Create .env file:**
   ```bash
   cp .env.example .env
   ```

3. **Start DynamoDB Local:**
   ```bash
   docker-compose up dynamodb-local
   ```

4. **Create Table:**
   ```bash
   npm run create-table
   ```

5. **Seed Data:**
   ```bash
   npm run seed-data
   ```

6. **Test Queries:**
   ```bash
   npm run test-queries
   ```

---

## Resources

- [AWS DynamoDB Best Practices](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/best-practices.html)
- [The DynamoDB Book by Alex DeBrie](https://www.dynamodbbook.com/)
- [Rick Houlihan's re:Invent Talks](https://www.youtube.com/watch?v=HaEPXoXVf2k)
- [Single-Table Design Blog Post](https://www.alexdebrie.com/posts/dynamodb-single-table/)

---

## Support

For questions or issues:
1. Review this documentation
2. Check the code examples in `src/dynamodb/`
3. Examine the data access layer functions
4. Test with the provided scripts

Happy querying! 🚀
