# DynamoDB Microservices Project

This project implements a single-table design for DynamoDB to support authentication microservices.

## 📁 Project Structure

```
microservices/
├── src/
│   ├── shared/              # Shared utilities
│   │   ├── types.ts         # TypeScript type definitions
│   │   └── dynamodb-client.ts  # DynamoDB client configuration
│   └── dynamodb/            # DynamoDB scripts
│       ├── create-table.ts  # Table creation script
│       ├── delete-table.ts  # Table deletion script
│       ├── seed-data.ts     # Data seeding script
│       ├── test-queries.ts  # Query testing script
│       └── data-access-layer.ts  # CRUD operations
├── package.json
├── tsconfig.json
├── .env.example
└── TABLE_DESIGN.md          # Comprehensive design documentation
```

## 🚀 Quick Start

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` if needed (defaults work for local development).

### 3. Start DynamoDB Local

Make sure DynamoDB Local is running via Docker:

```bash
# From project root
docker-compose up dynamodb-local
```

### 4. Create the Table

```bash
pnpm run create-table
```

This creates the `AppData` table with:
- Primary Key: PK (partition key) + SK (sort key)
- 3 Global Secondary Indexes (EmailIndex, TokenIndex, RoleIndex)
- TTL enabled for automatic session cleanup

### 5. Seed Sample Data

```bash
pnpm run seed-data
```

Creates 5 test users with:
- Multiple roles per user
- Multiple seats per user
- Active sessions

**Test Credentials:**
- Email: `admin@test.com`
- Password: `password123`

### 6. Test Access Patterns

```bash
pnpm run test-queries
```

Runs queries demonstrating all access patterns.

## 📜 Available Scripts

| Command | Description |
|---|---|
| `pnpm run create-table` | Create DynamoDB table |
| `pnpm run delete-table` | Delete DynamoDB table (⚠️ destructive) |
| `pnpm run seed-data` | Populate table with sample data |
| `pnpm run test-queries` | Run test queries for all access patterns |

## 🗂️ Table Design

### Single-Table Pattern

All entities (users, roles, seats, sessions) are stored in one table: **AppData**

**Primary Key Structure:**
- **PK** (Partition Key): Groups related items together
- **SK** (Sort Key): Distinguishes item types within a partition

### Entity Patterns

| Entity | PK | SK | GSI |
|---|---|---|---|
| User | `USER#<userId>` | `METADATA` | GSI1 (Email) |
| Role | `USER#<userId>` | `ROLE#<roleId>` | GSI3 (Role Name) |
| Seat | `USER#<userId>` | `SEAT#<seatId>` | None |
| Session | `USER#<userId>` | `SESSION#<sessionId>` | GSI2 (Token) |

### Global Secondary Indexes

1. **EmailIndex (GSI-1)**: Find user by email (login)
2. **TokenIndex (GSI-2)**: Validate authentication token
3. **RoleIndex (GSI-3)**: Find all users with a specific role

### Why Single-Table?

✅ **One query retrieves everything** - Get user + roles + seats in ONE query
✅ **Lower latency** - Single network round trip
✅ **Lower cost** - One query instead of many
✅ **Better performance** - Data co-located in same partition

See [TABLE_DESIGN.md](./TABLE_DESIGN.md) for complete documentation.

## 📊 Access Patterns Supported

| # | Pattern | Operation | Example |
|---|---|---|---|
| 1 | Get user by ID | GetItem | `getUserById('user-123')` |
| 2 | Get user by email | Query GSI-1 | `getUserByEmail('admin@test.com')` |
| 3 | Get all roles for user | Query | `getRolesByUserId('user-123')` |
| 4 | Get users by role | Query GSI-3 | `getUsersByRole('admin')` |
| 5 | Get all seats for user | Query | `getSeatsByUserId('user-123')` |
| 6 | Get session by token | Query GSI-2 | `getSessionByToken('token123')` |
| 7 | Get complete profile | Query | `getUserProfile('user-123')` |

## 💾 Data Access Layer

All CRUD operations are in `src/dynamodb/data-access-layer.ts`:

```typescript
import { 
  createUser,
  getUserByEmail,
  createRole,
  getRolesByUserId,
  getUserProfile 
} from './dynamodb/data-access-layer';

// Create user
const user = await createUser('john@example.com', 'password', 'John Doe');

// Login
const existingUser = await getUserByEmail('john@example.com');

// Add role
await createRole(user.userId, 'admin', 'Administrator');

// Get complete profile (ONE query!)
const profile = await getUserProfile(user.userId);
// Returns: { user, roles, seats, sessions }
```

## 🔧 Configuration

### Environment Variables

Create `.env` file:

```bash
# DynamoDB Configuration
DYNAMODB_ENDPOINT=http://localhost:8000
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=local
AWS_SECRET_ACCESS_KEY=local

# Table Configuration
TABLE_NAME=AppData

# Environment
NODE_ENV=development
```

### Local vs. AWS

**Local DynamoDB:**
- Uses `DYNAMODB_ENDPOINT=http://localhost:8000`
- Fake credentials work
- Free for development

**AWS DynamoDB:**
- Remove `DYNAMODB_ENDPOINT` from `.env`
- Use real AWS credentials
- Set `NODE_ENV=production`

## 🔑 Key Design Decisions

### 1. Multiple Roles/Seats Per User

Users can have unlimited roles and seats:

```
USER#user-123 | METADATA       → User profile
USER#user-123 | ROLE#role-001  → Admin role
USER#user-123 | ROLE#role-002  → Developer role
USER#user-123 | SEAT#seat-001  → Premium seat
USER#user-123 | SEAT#seat-002  → Standard seat
```

### 2. Three GSIs (Option C)

- ✅ EmailIndex: Required for login
- ✅ TokenIndex: Required for auth
- ✅ RoleIndex: Needed for admin queries
- ❌ SeatIndex: Omitted for cost optimization

### 3. TTL for Sessions

Sessions automatically expire via DynamoDB TTL:

```typescript
{
  expires_at: "2026-01-02T12:00:00Z",  // Human readable
  ttl: 1735833600                       // Unix timestamp for TTL
}
```

## 📚 Resources

- **Design Documentation**: [TABLE_DESIGN.md](./TABLE_DESIGN.md)
- **Type Definitions**: [src/shared/types.ts](./src/shared/types.ts)
- **Data Access Layer**: [src/dynamodb/data-access-layer.ts](./src/dynamodb/data-access-layer.ts)

### External Resources

- [AWS DynamoDB Best Practices](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/best-practices.html)
- [The DynamoDB Book](https://www.dynamodbbook.com/)
- [Single-Table Design Explained](https://www.alexdebrie.com/posts/dynamodb-single-table/)

## 🧪 Testing

After seeding data, test these operations:

```bash
# 1. Create table
pnpm run create-table

# 2. Seed data
pnpm run seed-data

# 3. Test queries (demonstrates all patterns)
pnpm run test-queries

# 4. To reset:
pnpm run delete-table
pnpm run create-table
pnpm run seed-data
```

## 🚨 Troubleshooting

### "Cannot connect to DynamoDB"

✅ **Solution:** Make sure DynamoDB Local is running:
```bash
docker-compose up dynamodb-local
```

### "Table already exists"

✅ **Solution:** Delete and recreate:
```bash
pnpm run delete-table
pnpm run create-table
```

### TypeScript errors about missing modules

✅ **Solution:** Install dependencies:
```bash
pnpm install
```

### "ResourceNotFoundException"

✅ **Solution:** Table doesn't exist, create it:
```bash
pnpm run create-table
```

## 📝 Next Steps

1. ✅ Review [TABLE_DESIGN.md](./TABLE_DESIGN.md) for design rationale
2. ✅ Explore data access layer functions
3. ✅ Test with sample data
4. 🚧 Build microservices that use this table
5. 🚧 Integrate with GraphQL gateway
6. 🚧 Add Kafka event streaming

## 🤝 Contributing

This is part of the auth migration project. See main [README.md](../README.md) for project overview.

---

Built with ❤️ using DynamoDB single-table design best practices.
