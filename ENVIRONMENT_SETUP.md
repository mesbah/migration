# Environment Setup Guide

## Overview

This project uses environment variables to configure different services. Each service has an `.env.template` or `.env.example` file that serves as a template for creating your local `.env` file.

**Important:** `.env` files contain sensitive configuration and are **excluded from git** via `.gitignore`. Never commit `.env` files to version control.

---

## Quick Start

### 1. GraphQL Gateway

```bash
cd graphql-gateway
cp .env.template .env
# Edit .env with your configuration
```

**Key Variables:**
- `SHADOW_READ_MODE` - Enable shadow testing (Phase 3)
- `USE_NEW_SERVICE` - Route traffic to microservice (Phase 4)

### 2. Legacy Backend

```bash
cd legacy-backend
cp .env.template .env
# Edit .env with your configuration
```

**Key Variables:**
- `KAFKA_BROKER` - Kafka connection URL
- `DATABASE_PATH` - SQLite database location
- `PORT` - Server port (default: 4000)

### 3. Microservices

```bash
cd microservices
cp .env.example .env
# Edit .env with your configuration
```

**Key Variables:**
- `AWS_REGION` - AWS region for DynamoDB
- `DYNAMODB_ENDPOINT` - DynamoDB URL (local or AWS)
- `TABLE_NAME` - DynamoDB table name
- `KAFKA_BROKER` - Kafka connection URL

---

## Environment Files Reference

| Service | Template File | Purpose |
|---------|--------------|---------|
| GraphQL Gateway | `.env.template` | Feature flags for migration phases |
| Legacy Backend | `.env.template` | Database, Kafka, backfill config |
| Microservices | `.env.example` | DynamoDB, Kafka, auth service config |

---

## Configuration by Migration Phase

### Phase 1: Event Infrastructure

**Legacy Backend `.env`:**
```env
ENABLE_KAFKA_EVENTS=true
KAFKA_BROKER=localhost:9092
```

**Microservices `.env`:**
```env
KAFKA_BROKER=localhost:9092
DYNAMODB_ENDPOINT=http://localhost:8000
```

**GraphQL Gateway `.env`:**
```env
SHADOW_READ_MODE=false
USE_NEW_SERVICE=false
```

**Result:** Legacy publishes events, microservice consumes them.

---

### Phase 2: Build Microservice

**Same as Phase 1** - microservice running in background, consuming events and writing to DynamoDB.

---

### Phase 3: Shadow Testing

**GraphQL Gateway `.env`:**
```env
SHADOW_READ_MODE=true      # ← Enable shadow reads
USE_NEW_SERVICE=false       # Still return legacy data
```

**Result:** Both systems queried in parallel, validation events published.

---

### Phase 4: Traffic Switch

**GraphQL Gateway `.env`:**
```env
SHADOW_READ_MODE=false      # Disable shadow reads
USE_NEW_SERVICE=true        # ← Route to microservice
```

**Result:** Microservice handles traffic with automatic fallback to legacy.

---

## Service Endpoints

### Default URLs

| Service | URL | Environment Variable |
|---------|-----|---------------------|
| Frontend | http://localhost:3000 | - |
| Legacy Backend | http://localhost:4000 | `PORT` |
| GraphQL Gateway | http://localhost:4001 | - |
| Auth Microservice | http://localhost:5001 | - |
| DynamoDB Local | http://localhost:8000 | `DYNAMODB_ENDPOINT` |
| Kafka | localhost:9092 | `KAFKA_BROKER` |

### Customizing URLs

If you need to change default URLs, update the appropriate `.env` file:

```env
# In graphql-gateway/.env
LEGACY_SERVICE_URL=http://localhost:4000
AUTH_SERVICE_URL=http://localhost:5001
KAFKA_BROKER=localhost:9092

# In microservices/.env
DYNAMODB_ENDPOINT=http://localhost:8000
KAFKA_BROKER=localhost:9092

# In legacy-backend/.env
PORT=4000
KAFKA_BROKER=localhost:9092
```

---

## Security Best Practices

### 1. Never Commit .env Files

✅ **Good:** Use `.env.template` or `.env.example`  
❌ **Bad:** Commit `.env` files to git

The `.gitignore` file is configured to exclude:
- `.env`
- `.env.local`
- `.env.*.local`

### 2. Use Different Values per Environment

```env
# Development (.env.local)
DYNAMODB_ENDPOINT=http://localhost:8000
DEBUG=true

# Staging (.env.staging)
DYNAMODB_ENDPOINT=https://dynamodb.us-east-1.amazonaws.com
DEBUG=false

# Production (.env.production)
DYNAMODB_ENDPOINT=https://dynamodb.us-east-1.amazonaws.com
DEBUG=false
USE_NEW_SERVICE=true
```

### 3. Sensitive Data

For production, use secret management tools:
- **AWS Secrets Manager**
- **HashiCorp Vault**
- **AWS Parameter Store**
- **Environment variables in CI/CD**

Never hardcode:
- API keys
- Database passwords
- JWT secrets
- Private keys

---

## Troubleshooting

### Issue: Service Can't Find .env File

**Error:** `Cannot find module '.env'` or `process.env.VARIABLE is undefined`

**Solution:**
```bash
# Make sure .env file exists
ls -la | grep .env

# If not, copy from template
cp .env.template .env
```

### Issue: Environment Variables Not Loading

**Solution:**
```bash
# Check if dotenv is installed
npm list dotenv

# Verify .env is in the correct directory
pwd
ls -la .env

# Check file permissions
chmod 644 .env
```

### Issue: Wrong Configuration Values

**Solution:**
```bash
# Print current environment (without sensitive values)
node -e "console.log(process.env)" | grep -v PASSWORD

# Or use a safer script
node -e "console.log({ KAFKA_BROKER: process.env.KAFKA_BROKER })"
```

---

## Starting Services

### Prerequisites

**1. Ensure Docker Infrastructure is Running:**
```bash
# Start Kafka, Zookeeper, and DynamoDB Local
docker-compose up -d

# Verify containers are running
docker ps

# Expected output:
# - dynamodb-local (port 8000)
# - kafka (port 9092)
# - zookeeper (port 2181)
```

**2. Create DynamoDB Table (First Time Only):**
```bash
cd microservices
pnpm run create-table
cd ..
```

---

### Service Startup Order

Start each service in a separate terminal window/tab in this order:

#### Terminal 1 - Legacy Backend (Port 4000)

```bash
cd legacy-backend
pnpm install  # First time only
pnpm dev
```

**Expected Output:**
```
🚀 Legacy Backend running on http://localhost:4000
📡 Connected to Kafka broker
✅ Event publishing enabled
```

#### Terminal 2 - Auth Microservice (Port 5001)

```bash
cd microservices
pnpm install  # First time only
pnpm run dev
```

**Expected Output:**
```
🚀 Auth Microservice running on http://localhost:5001
   Endpoints:
   - GET /users/:userId
   - GET /users/email/:email
   - GET /users/:userId/profile
   - POST /auth/signup
   - POST /auth/login
   - POST /auth/logout
   - GET /health

📥 Starting event consumer...
✅ Event consumer started
🎧 Listening for events from Kafka...
```

#### Terminal 3 - GraphQL Gateway (Port 4001)

```bash
cd graphql-gateway
pnpm install  # First time only
pnpm dev
```

**Expected Output:**
```
🚀 Server ready at http://localhost:4001/
📊 GraphQL Playground: http://localhost:4001/graphql
🔧 Feature Flags:
   - USE_NEW_SERVICE: false
   - SHADOW_READ_MODE: false
```

#### Terminal 4 - Frontend (Port 3000)

```bash
cd frontend
pnpm install  # First time only
pnpm run dev
```

**Expected Output:**
```
  VITE v5.0.0  ready in 500 ms

  ➜  Local:   http://localhost:3000/
  ➜  Network: use --host to expose
```

---

### Verify All Services Running

**Quick Check:**
```bash
# Check all ports are listening
lsof -i -P | grep LISTEN | grep -E ":(3000|4000|4001|5001|8000|9092)"
```

**Expected Output:**
- Port 3000: Frontend (node)
- Port 4000: Legacy Backend (node)
- Port 4001: GraphQL Gateway (node)
- Port 5001: Auth Microservice (node)
- Port 8000: DynamoDB Local (java)
- Port 9092: Kafka (java)

**Test Each Service:**

```bash
# 1. Legacy Backend
curl http://localhost:4000/health
# Expected: {"status":"ok","service":"legacy-backend"}

# 2. Auth Microservice
curl http://localhost:5001/health
# Expected: {"status":"ok","service":"auth-microservice"}

# 3. GraphQL Gateway
curl http://localhost:4001/graphql
# Expected: GraphQL Playground HTML

# 4. Frontend
curl http://localhost:3000
# Expected: HTML page

# 5. DynamoDB Local
aws dynamodb list-tables --endpoint-url http://localhost:8000
# Expected: {"TableNames":["AppData"]}
```

---

### Complete Service URLs

| Service | URL | Purpose |
|---------|-----|---------|
| Frontend | http://localhost:3000 | React UI |
| Legacy Backend | http://localhost:4000 | SQLite + Event Publishing |
| GraphQL Gateway | http://localhost:4001 | API Gateway + Feature Flags |
| GraphQL Playground | http://localhost:4001/graphql | Interactive API testing |
| Auth Microservice | http://localhost:5001 | DynamoDB + REST API |
| DynamoDB Local | http://localhost:8000 | Local DynamoDB |
| Kafka | localhost:9092 | Event streaming |

---

### Testing the Complete Flow

**1. Create a User (via GraphQL):**

Open http://localhost:4001/graphql and run:

```graphql
mutation {
  signup(email: "test@example.com", password: "password123", name: "Test User") {
    success
    user {
      id
      email
      name
    }
    error
  }
}
```

**2. Login:**

```graphql
mutation {
  login(email: "test@example.com", password: "password123") {
    success
    token
    user {
      id
      email
      name
    }
    role {
      role_name
    }
    error
  }
}
```

**3. Get Profile:**

```graphql
query {
  getProfile(userId: "user-id-from-signup") {
    id
    email
    name
  }
}
```

---

### Common Startup Issues

#### Issue: Port Already in Use

**Error:** `EADDRINUSE: address already in use`

**Solution:**
```bash
# Find process using the port (e.g., 5001)
lsof -i :5001

# Kill the process
kill -9 <PID>

# Or kill all node processes (caution!)
pkill -f node
```

#### Issue: Docker Containers Not Running

**Error:** `Connection refused` to Kafka or DynamoDB

**Solution:**
```bash
# Check container status
docker ps

# Restart containers
docker-compose down
docker-compose up -d

# Check logs
docker-compose logs kafka
docker-compose logs dynamodb-local
```

#### Issue: DynamoDB Table Doesn't Exist

**Error:** `ResourceNotFoundException: Cannot do operations on a non-existent table`

**Solution:**
```bash
cd microservices
pnpm run create-table

# Verify table exists
aws dynamodb list-tables --endpoint-url http://localhost:8000
```

#### Issue: Kafka Connection Error

**Error:** `KafkaJSConnectionError`

**Solution:**
```bash
# Check Kafka is running
docker ps | grep kafka

# Restart Kafka
docker-compose restart kafka

# Wait 30 seconds for Kafka to fully start
sleep 30
```

#### Issue: Service Won't Start

**Error:** Various errors during startup

**Solution:**
```bash
# Clean install dependencies
cd <service-directory>
rm -rf node_modules pnpm-lock.yaml
pnpm install

# Clear any cached data
rm -rf dist/ build/ .cache/

# Restart the service
pnpm dev
```

---

## Development Workflow

### Initial Setup

```bash
# 1. Clone repository
git clone <repo-url>
cd auth_migration

# 2. Create .env files from templates
cp graphql-gateway/.env.template graphql-gateway/.env
cp legacy-backend/.env.template legacy-backend/.env
cp microservices/.env.example microservices/.env

# 3. Install dependencies
cd graphql-gateway && pnpm install && cd ..
cd legacy-backend && pnpm install && cd ..
cd microservices && pnpm install && cd ..
cd frontend && pnpm install && cd ..

# 4. Start infrastructure
docker-compose up -d

# 5. Create DynamoDB table
cd microservices && pnpm run create-table && cd ..

# 6. Start services (see "Starting Services" section above)
```

### Switching Between Phases

```bash
# Phase 3: Enable shadow testing
echo "SHADOW_READ_MODE=true" >> graphql-gateway/.env
echo "USE_NEW_SERVICE=false" >> graphql-gateway/.env

# Phase 4: Switch to microservice
echo "SHADOW_READ_MODE=false" >> graphql-gateway/.env
echo "USE_NEW_SERVICE=true" >> graphql-gateway/.env

# Restart gateway
cd graphql-gateway && pnpm dev
```

---

## CI/CD Configuration

### GitHub Actions Example

```yaml
name: Deploy

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Create .env files
        run: |
          echo "KAFKA_BROKER=${{ secrets.KAFKA_BROKER }}" > microservices/.env
          echo "AWS_REGION=${{ secrets.AWS_REGION }}" >> microservices/.env
          echo "USE_NEW_SERVICE=${{ secrets.USE_NEW_SERVICE }}" > graphql-gateway/.env
      
      - name: Deploy services
        run: |
          # Your deployment commands
```

### Required Secrets

Set these in your CI/CD platform:
- `KAFKA_BROKER`
- `AWS_REGION`
- `DYNAMODB_ENDPOINT`
- `USE_NEW_SERVICE`
- `SHADOW_READ_MODE`

---

## Template File Maintenance

### When Adding New Variables

1. Update the `.env.template` or `.env.example` file
2. Add documentation in this file
3. Notify team members to update their local `.env`
4. Update CI/CD configuration if needed

### Template File Format

```env
# Category Header
# ===========================================
# Description of what these variables do
# ===========================================

# Variable description
# Valid values: true, false
# Default: false
VARIABLE_NAME=default_value

# Another variable
# Optional - only needed for feature X
# OPTIONAL_VARIABLE=value
```

---

## Quick Reference

### Check Current Configuration

```bash
# GraphQL Gateway
cd graphql-gateway && cat .env

# Legacy Backend  
cd legacy-backend && cat .env

# Microservices
cd microservices && cat .env
```

### Reset to Defaults

```bash
# Backup current config
cp .env .env.backup

# Reset from template
cp .env.template .env
```

### Validate Configuration

```bash
# Run each service with --check flag (if implemented)
cd microservices && pnpm dev --check
cd legacy-backend && pnpm dev --check
cd graphql-gateway && pnpm dev --check
```

---

## Summary

✅ **Use templates** - Never commit actual `.env` files  
✅ **Document variables** - Keep templates and docs in sync  
✅ **Separate environments** - Different configs for dev/staging/prod  
✅ **Secure secrets** - Use secret management in production  
✅ **Version templates** - Commit `.env.template` to git  

For questions or issues, refer to the main [README.md](./README.md) or contact the team.
