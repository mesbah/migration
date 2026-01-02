#!/bin/bash

echo "🔍 Verifying Docker Infrastructure..."
echo ""

# Check if Docker is running
if ! docker ps &> /dev/null; then
    echo "❌ Docker is not running. Please start Docker Desktop."
    exit 1
fi

echo "✅ Docker is running"
echo ""

# Check containers
echo "📦 Checking containers..."
docker ps --filter "name=auth-migration" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" | grep -v "^$"
echo ""

# Test DynamoDB Local
echo "🗄️  Testing DynamoDB Local (port 8000)..."
DYNAMODB_RESPONSE=$(curl -s http://localhost:8000 2>&1)
if echo "$DYNAMODB_RESPONSE" | grep -q "MissingAuthenticationToken\|dynamodb"; then
    echo "✅ DynamoDB Local is accessible at http://localhost:8000"
    echo "   (The auth error is expected - it means DynamoDB is working!)"
else
    echo "❌ DynamoDB Local is not responding"
    echo "   Response: $DYNAMODB_RESPONSE"
fi
echo ""

# Test Kafka
echo "📨 Testing Kafka (port 9092)..."
if docker exec auth-migration-kafka kafka-topics --bootstrap-server localhost:9092 --list &> /dev/null; then
    echo "✅ Kafka is accessible at localhost:9092"
    echo "   Topics:"
    docker exec auth-migration-kafka kafka-topics --bootstrap-server localhost:9092 --list | head -10
else
    echo "❌ Kafka is not responding"
fi
echo ""

echo "🎉 Infrastructure verification complete!"
echo ""
echo "Note: These are backend services, not web interfaces:"
echo "  • DynamoDB Local: Use AWS SDK to connect"
echo "  • Kafka: Use Kafka client libraries to connect"
