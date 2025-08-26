#!/usr/bin/env node

/**
 * OAuth Server Testing Script
 * Tests all OAuth endpoints and functionality
 */

import fetch from 'node-fetch';
import { performance } from 'perf_hooks';

const BASE_URL = 'http://localhost:8090';
const TEST_CLIENT_ID = 'tide-dashboard';
const TEST_CLIENT_SECRET = 'tide-dashboard-secret-2024';

class OAuthTester {
  constructor() {
    this.results = [];
    this.accessToken = null;
  }

  async log(test, status, message, details = null) {
    const result = {
      test,
      status,
      message,
      details,
      timestamp: new Date().toISOString()
    };
    this.results.push(result);
    
    const emoji = status === 'PASS' ? '✅' : status === 'FAIL' ? '❌' : '⏳';
    console.log(`${emoji} ${test}: ${message}`);
    
    if (details && status === 'FAIL') {
      console.log(`   Details: ${JSON.stringify(details, null, 2)}`);
    }
  }

  async testHealthEndpoint() {
    try {
      const start = performance.now();
      const response = await fetch(`${BASE_URL}/health`);
      const end = performance.now();
      
      if (response.ok) {
        const data = await response.json();
        await this.log(
          'Health Check',
          'PASS',
          `Server healthy (${Math.round(end - start)}ms)`,
          data
        );
        return true;
      } else {
        await this.log('Health Check', 'FAIL', `HTTP ${response.status}`);
        return false;
      }
    } catch (error) {
      await this.log('Health Check', 'FAIL', 'Server not responding', { error: error.message });
      return false;
    }
  }

  async testDiscoveryEndpoint() {
    try {
      const response = await fetch(`${BASE_URL}/.well-known/oauth-authorization-server`);
      
      if (response.ok) {
        const data = await response.json();
        const required = ['issuer', 'token_endpoint', 'introspection_endpoint'];
        const missing = required.filter(field => !data[field]);
        
        if (missing.length === 0) {
          await this.log(
            'OAuth Discovery',
            'PASS',
            'All required fields present',
            { issuer: data.issuer, endpoints: Object.keys(data).filter(k => k.includes('endpoint')) }
          );
          return true;
        } else {
          await this.log('OAuth Discovery', 'FAIL', `Missing fields: ${missing.join(', ')}`);
          return false;
        }
      } else {
        await this.log('OAuth Discovery', 'FAIL', `HTTP ${response.status}`);
        return false;
      }
    } catch (error) {
      await this.log('OAuth Discovery', 'FAIL', 'Request failed', { error: error.message });
      return false;
    }
  }

  async testTokenGeneration() {
    try {
      const body = new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: TEST_CLIENT_ID,
        client_secret: TEST_CLIENT_SECRET,
        scope: 'read write admin'
      });

      const response = await fetch(`${BASE_URL}/oauth/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString()
      });

      if (response.ok) {
        const data = await response.json();
        
        if (data.access_token && data.token_type && data.expires_in) {
          this.accessToken = data.access_token;
          await this.log(
            'Token Generation',
            'PASS',
            `Token generated successfully`,
            { 
              token_type: data.token_type, 
              expires_in: data.expires_in,
              scope: data.scope,
              token_length: data.access_token.length 
            }
          );
          return true;
        } else {
          await this.log('Token Generation', 'FAIL', 'Invalid token response', data);
          return false;
        }
      } else {
        const error = await response.json();
        await this.log('Token Generation', 'FAIL', `HTTP ${response.status}`, error);
        return false;
      }
    } catch (error) {
      await this.log('Token Generation', 'FAIL', 'Request failed', { error: error.message });
      return false;
    }
  }

  async testTokenValidation() {
    if (!this.accessToken) {
      await this.log('Token Validation', 'FAIL', 'No access token available');
      return false;
    }

    try {
      const body = new URLSearchParams({
        token: this.accessToken,
        client_id: TEST_CLIENT_ID,
        client_secret: TEST_CLIENT_SECRET
      });

      const response = await fetch(`${BASE_URL}/oauth/introspect`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString()
      });

      if (response.ok) {
        const data = await response.json();
        
        if (data.active === true) {
          await this.log(
            'Token Validation',
            'PASS',
            'Token is valid and active',
            { 
              client_id: data.client_id, 
              scope: data.scope,
              exp: data.exp 
            }
          );
          return true;
        } else {
          await this.log('Token Validation', 'FAIL', 'Token is not active', data);
          return false;
        }
      } else {
        const error = await response.json();
        await this.log('Token Validation', 'FAIL', `HTTP ${response.status}`, error);
        return false;
      }
    } catch (error) {
      await this.log('Token Validation', 'FAIL', 'Request failed', { error: error.message });
      return false;
    }
  }

  async testClientManagement() {
    if (!this.accessToken) {
      await this.log('Client Management', 'FAIL', 'No access token for admin operations');
      return false;
    }

    try {
      // Test listing clients
      const response = await fetch(`${BASE_URL}/clients`, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        
        if (Array.isArray(data.clients)) {
          const clientCount = data.clients.length;
          const hasDefaultClient = data.clients.some(c => c.clientId === TEST_CLIENT_ID);
          
          await this.log(
            'Client Management',
            'PASS',
            `Found ${clientCount} clients, default client present: ${hasDefaultClient}`,
            { total: data.total, defaultClientFound: hasDefaultClient }
          );
          return true;
        } else {
          await this.log('Client Management', 'FAIL', 'Invalid response format', data);
          return false;
        }
      } else {
        const error = await response.json();
        await this.log('Client Management', 'FAIL', `HTTP ${response.status}`, error);
        return false;
      }
    } catch (error) {
      await this.log('Client Management', 'FAIL', 'Request failed', { error: error.message });
      return false;
    }
  }

  async testManagementInterface() {
    try {
      const response = await fetch(`${BASE_URL}/manage/`);
      
      if (response.ok) {
        const html = await response.text();
        
        if (html.includes('OAuth Server Management') && html.includes('Create New OAuth Client')) {
          await this.log(
            'Management Interface',
            'PASS',
            'Management UI accessible and contains expected content'
          );
          return true;
        } else {
          await this.log('Management Interface', 'FAIL', 'UI content missing or incorrect');
          return false;
        }
      } else {
        await this.log('Management Interface', 'FAIL', `HTTP ${response.status}`);
        return false;
      }
    } catch (error) {
      await this.log('Management Interface', 'FAIL', 'Request failed', { error: error.message });
      return false;
    }
  }

  async testCORSHeaders() {
    try {
      const response = await fetch(`${BASE_URL}/`, {
        method: 'OPTIONS',
        headers: {
          'Origin': 'http://localhost:8080',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Content-Type'
        }
      });

      const corsHeader = response.headers.get('Access-Control-Allow-Origin');
      
      if (corsHeader) {
        await this.log(
          'CORS Configuration',
          'PASS',
          `CORS properly configured: ${corsHeader}`
        );
        return true;
      } else {
        await this.log('CORS Configuration', 'FAIL', 'No CORS headers found');
        return false;
      }
    } catch (error) {
      await this.log('CORS Configuration', 'FAIL', 'Request failed', { error: error.message });
      return false;
    }
  }

  generateReport() {
    const passed = this.results.filter(r => r.status === 'PASS').length;
    const failed = this.results.filter(r => r.status === 'FAIL').length;
    const total = passed + failed;
    
    console.log('\n📊 Test Results Summary:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`✅ Passed: ${passed}/${total}`);
    console.log(`❌ Failed: ${failed}/${total}`);
    console.log(`📈 Success Rate: ${Math.round((passed/total) * 100)}%`);
    
    if (failed === 0) {
      console.log('\n🎉 All tests passed! Your OAuth server is working correctly.');
      console.log('\n🔗 Next steps:');
      console.log('   • Test OAuth login at: http://localhost:8080');
      console.log('   • Manage clients at: http://localhost:8090/manage');
      console.log('   • Review deployment guide: oauth-server/DEPLOYMENT.md');
    } else {
      console.log('\n⚠️  Some tests failed. Please review the errors above.');
      console.log('\n🔧 Troubleshooting:');
      console.log('   • Ensure OAuth server is running: npm run oauth-server:dev');
      console.log('   • Check environment variables in oauth-server/.env');
      console.log('   • Verify network connectivity');
    }

    return { passed, failed, total, success: failed === 0 };
  }

  async runAllTests() {
    console.log('🧪 Starting OAuth Server Tests...\n');
    
    const tests = [
      () => this.testHealthEndpoint(),
      () => this.testDiscoveryEndpoint(),
      () => this.testTokenGeneration(),
      () => this.testTokenValidation(),
      () => this.testClientManagement(),
      () => this.testManagementInterface(),
      () => this.testCORSHeaders()
    ];

    for (const test of tests) {
      await test();
    }

    return this.generateReport();
  }
}

// Run tests if this script is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const tester = new OAuthTester();
  tester.runAllTests()
    .then(result => {
      process.exit(result.success ? 0 : 1);
    })
    .catch(error => {
      console.error('❌ Test execution failed:', error);
      process.exit(1);
    });
}

export default OAuthTester;
