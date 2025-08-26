import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Copy, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

export default function OAuthDemo() {
  const { oauthLogin } = useAuth();
  const [step, setStep] = useState(1);
  const [tokenResponse, setTokenResponse] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  // Default OAuth credentials from your running server
  const defaultCredentials = {
    clientId: 'tide-dashboard',
    clientSecret: 'tide-dashboard-secret-2024',
    tokenEndpoint: 'http://localhost:8090/oauth/token'
  };

  const [credentials, setCredentials] = useState(defaultCredentials);

  const handleOAuthLogin = async () => {
    setError('');
    setIsLoading(true);
    setStep(2);

    try {
      const result = await oauthLogin({
        oauthProvider: 'custom',
        clientId: credentials.clientId,
        clientSecret: credentials.clientSecret
      });

      if (result.success) {
        setTokenResponse(result);
        setStep(3);
      } else {
        setError(result.error || 'OAuth login failed');
        setStep(1);
      }
    } catch (err) {
      setError('Network error occurred');
      setStep(1);
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const testDirectTokenRequest = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(credentials.tokenEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: credentials.clientId,
          client_secret: credentials.clientSecret,
          scope: 'read write admin'
        })
      });

      const data = await response.json();
      
      if (response.ok) {
        setTokenResponse({ ...data, directCall: true });
        setStep(3);
      } else {
        setError(data.error || 'Token request failed');
      }
    } catch (err) {
      setError('Direct token request failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">OAuth 2.0 Demonstration</h1>
        <p className="text-muted-foreground">
          Test your OAuth server integration with live credentials and see the complete flow in action.
        </p>
      </div>

      <Tabs defaultValue="demo" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="demo">Live Demo</TabsTrigger>
          <TabsTrigger value="test">Direct API Test</TabsTrigger>
          <TabsTrigger value="info">Server Info</TabsTrigger>
        </TabsList>

        <TabsContent value="demo" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                Step {step}: OAuth Flow Demonstration
                {step === 3 && <CheckCircle className="h-5 w-5 text-green-500" />}
              </CardTitle>
              <CardDescription>
                Follow along as we demonstrate the OAuth 2.0 Client Credentials flow
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {step === 1 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="clientId">Client ID</Label>
                      <Input
                        id="clientId"
                        value={credentials.clientId}
                        onChange={(e) => setCredentials(prev => ({ ...prev, clientId: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="clientSecret">Client Secret</Label>
                      <Input
                        id="clientSecret"
                        type="password"
                        value={credentials.clientSecret}
                        onChange={(e) => setCredentials(prev => ({ ...prev, clientSecret: e.target.value }))}
                      />
                    </div>
                  </div>
                  
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>
                      These are the default credentials from your OAuth server running on port 8090.
                      You can modify them if needed.
                    </AlertDescription>
                  </Alert>

                  <Button 
                    onClick={handleOAuthLogin} 
                    className="w-full" 
                    disabled={isLoading}
                  >
                    {isLoading ? <RefreshCw className="h-4 w-4 animate-spin mr-2" /> : null}
                    Start OAuth Demo
                  </Button>
                </div>
              )}

              {step === 2 && (
                <div className="text-center space-y-4">
                  <RefreshCw className="h-8 w-8 animate-spin mx-auto text-blue-500" />
                  <p>Authenticating with OAuth server...</p>
                  <p className="text-sm text-muted-foreground">
                    Making request to: {credentials.tokenEndpoint}
                  </p>
                </div>
              )}

              {step === 3 && tokenResponse && (
                <div className="space-y-4">
                  <Alert>
                    <CheckCircle className="h-4 w-4" />
                    <AlertDescription>
                      ✅ OAuth authentication successful! Here's your access token:
                    </AlertDescription>
                  </Alert>

                  <div className="space-y-3">
                    <div className="space-y-2">
                      <Label>Access Token</Label>
                      <div className="flex gap-2">
                        <Input
                          value={tokenResponse.token || tokenResponse.access_token || 'No token received'}
                          readOnly
                          className="font-mono text-sm"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copyToClipboard(tokenResponse.token || tokenResponse.access_token)}
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <Label className="text-xs">Token Type</Label>
                        <Badge variant="secondary">{tokenResponse.tokenType || tokenResponse.token_type || 'Bearer'}</Badge>
                      </div>
                      <div>
                        <Label className="text-xs">Expires In</Label>
                        <Badge variant="outline">{tokenResponse.expires_in || '3600'}s</Badge>
                      </div>
                      <div>
                        <Label className="text-xs">Scope</Label>
                        <Badge variant="outline">{tokenResponse.scope || 'read write admin'}</Badge>
                      </div>
                      <div>
                        <Label className="text-xs">Status</Label>
                        <Badge variant="default">Active</Badge>
                      </div>
                    </div>

                    {tokenResponse.user && (
                      <div className="space-y-2">
                        <Label>Authenticated User</Label>
                        <div className="p-3 bg-muted rounded-md">
                          <p className="font-medium">{tokenResponse.user.username}</p>
                          <p className="text-sm text-muted-foreground">ID: {tokenResponse.user.id}</p>
                        </div>
                      </div>
                    )}
                  </div>

                  <Button 
                    onClick={() => {
                      setStep(1);
                      setTokenResponse(null);
                    }} 
                    variant="outline" 
                    className="w-full"
                  >
                    Run Demo Again
                  </Button>
                </div>
              )}

              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="test" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Direct API Testing</CardTitle>
              <CardDescription>
                Test your OAuth server directly without the application wrapper
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>cURL Command</Label>
                <div className="p-3 bg-muted rounded-md font-mono text-sm">
                  {`curl -X POST ${credentials.tokenEndpoint} \\
  -H "Content-Type: application/x-www-form-urlencoded" \\
  -d "grant_type=client_credentials&client_id=${credentials.clientId}&client_secret=${credentials.clientSecret}&scope=read write admin"`}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => copyToClipboard(`curl -X POST ${credentials.tokenEndpoint} -H "Content-Type: application/x-www-form-urlencoded" -d "grant_type=client_credentials&client_id=${credentials.clientId}&client_secret=${credentials.clientSecret}&scope=read write admin"`)}
                >
                  <Copy className="h-4 w-4 mr-2" />
                  Copy cURL Command
                </Button>
              </div>

              <Button 
                onClick={testDirectTokenRequest} 
                disabled={isLoading}
                className="w-full"
              >
                {isLoading ? <RefreshCw className="h-4 w-4 animate-spin mr-2" /> : null}
                Test Direct Token Request
              </Button>

              {tokenResponse && tokenResponse.directCall && (
                <div className="space-y-3">
                  <Label>Raw Response</Label>
                  <pre className="p-3 bg-muted rounded-md text-sm overflow-auto">
                    {JSON.stringify(tokenResponse, null, 2)}
                  </pre>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="info" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>OAuth Server Information</CardTitle>
              <CardDescription>
                Your OAuth server configuration and available endpoints
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Server URL</Label>
                  <div className="p-2 bg-muted rounded text-sm font-mono">
                    http://localhost:8090
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Token Endpoint</Label>
                  <div className="p-2 bg-muted rounded text-sm font-mono">
                    /oauth/token
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Available Endpoints</Label>
                <div className="space-y-1">
                  {[
                    { path: '/oauth/token', desc: 'Get access token' },
                    { path: '/oauth/introspect', desc: 'Token introspection' },
                    { path: '/oauth/revoke', desc: 'Revoke token' },
                    { path: '/clients', desc: 'Client management' },
                    { path: '/health', desc: 'Health check' },
                    { path: '/', desc: 'Server info' }
                  ].map((endpoint) => (
                    <div key={endpoint.path} className="flex justify-between items-center p-2 bg-muted/50 rounded">
                      <code className="text-sm">{endpoint.path}</code>
                      <span className="text-sm text-muted-foreground">{endpoint.desc}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Default Clients</Label>
                <div className="space-y-2">
                  <div className="p-3 border rounded-md">
                    <div className="font-medium">TIDE Dashboard</div>
                    <div className="text-sm text-muted-foreground">Client ID: tide-dashboard</div>
                    <div className="text-xs">Scopes: read, write, admin</div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
