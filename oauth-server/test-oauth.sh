#!/bin/bash

# OAuth Server Testing Script
# Tests OAuth endpoints using curl commands

BASE_URL="http://localhost:9000"
CLIENT_ID="tide-dashboard"
CLIENT_SECRET="tide-dashboard-secret-2024"

echo "🧪 Testing OAuth Server Functionality"
echo "======================================"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Test results
PASSED=0
FAILED=0

# Function to run a test
run_test() {
    local test_name="$1"
    local command="$2"
    local expected_pattern="$3"
    
    echo -n "Testing $test_name... "
    
    # Run the command and capture output
    output=$(eval "$command" 2>/dev/null)
    exit_code=$?
    
    # Check if command succeeded and output matches expected pattern
    if [ $exit_code -eq 0 ] && echo "$output" | grep -q "$expected_pattern"; then
        echo -e "${GREEN}✅ PASS${NC}"
        ((PASSED++))
        echo "   Response: $(echo "$output" | head -c 100)..."
    else
        echo -e "${RED}❌ FAIL${NC}"
        ((FAILED++))
        echo "   Exit code: $exit_code"
        echo "   Output: $output"
    fi
    echo ""
}

# Test 1: Health Check
echo -e "${BLUE}🏥 Testing Health Endpoint${NC}"
run_test "Health Check" \
    "curl -s $BASE_URL/health" \
    "healthy"

# Test 2: Server Info
echo -e "${BLUE}📋 Testing Server Information${NC}"
run_test "Server Info" \
    "curl -s $BASE_URL/" \
    "will-fontaine-oauth-server"

# Test 3: OAuth Discovery
echo -e "${BLUE}🔍 Testing OAuth Discovery${NC}"
run_test "OAuth Discovery" \
    "curl -s $BASE_URL/.well-known/oauth-authorization-server" \
    "token_endpoint"

# Test 4: Management Interface
echo -e "${BLUE}🛠️  Testing Management Interface${NC}"
run_test "Management UI" \
    "curl -s $BASE_URL/manage/" \
    "OAuth Server Management"

# Test 5: Client Endpoints (should require auth)
echo -e "${BLUE}👥 Testing Client Endpoints${NC}"
run_test "Client Endpoint Security" \
    "curl -s $BASE_URL/clients" \
    "unauthorized\\|invalid_client\\|error"

echo "======================================"
echo -e "${BLUE}📊 Test Results Summary${NC}"
echo "======================================"

TOTAL=$((PASSED + FAILED))
SUCCESS_RATE=$((PASSED * 100 / TOTAL))

echo -e "✅ Passed: ${GREEN}$PASSED/$TOTAL${NC}"
echo -e "❌ Failed: ${RED}$FAILED/$TOTAL${NC}"
echo -e "📈 Success Rate: ${YELLOW}$SUCCESS_RATE%${NC}"
echo ""

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}🎉 All basic tests passed!${NC}"
    echo ""
    echo -e "${BLUE}🔗 Next Steps:${NC}"
    echo "   • Start your main application: npm run dev"
    echo "   • Test OAuth login at: http://localhost:8080"
    echo "   • Manage OAuth clients at: $BASE_URL/manage"
    echo "   • Review setup guide: OAUTH_SETUP_GUIDE.md"
    echo ""
    echo -e "${YELLOW}⚠️  Note: Full OAuth flow testing requires both applications running${NC}"
    echo ""
    echo -e "${BLUE}🧪 Manual Testing Steps:${NC}"
    echo "   1. Start main app: npm run dev (in root directory)"
    echo "   2. Go to: http://localhost:8080"
    echo "   3. Click 'OAuth' tab"
    echo "   4. Use credentials:"
    echo "      Client ID: $CLIENT_ID"
    echo "      Client Secret: $CLIENT_SECRET"
    echo "   5. Click 'Login with OAuth'"
    echo ""
else
    echo -e "${RED}⚠️  Some tests failed. Please check the OAuth server.${NC}"
    echo ""
    echo -e "${BLUE}🔧 Troubleshooting:${NC}"
    echo "   • Ensure OAuth server is running: npm run oauth-server:dev"
    echo "   • Check environment variables in oauth-server/.env"
    echo "   • Verify port 9000 is available"
    echo "   • Review server logs for errors"
    echo ""
fi

echo -e "${BLUE}📚 Resources:${NC}"
echo "   • OAuth Setup Guide: OAUTH_SETUP_GUIDE.md"
echo "   • Deployment Guide: oauth-server/DEPLOYMENT.md"
echo "   • Management Interface: $BASE_URL/manage"
echo "   • Server Status: $BASE_URL/health"
echo ""

exit $FAILED
