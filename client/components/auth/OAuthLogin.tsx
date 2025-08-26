import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Alert, AlertDescription } from '../ui/alert';

export function OAuthLogin() {
  const { oauthLogin } = useAuth();
  const [formData, setFormData] = useState({
    oauthProvider: 'custom', // Always use custom OAuth server
    clientId: '',
    clientSecret: ''
  });
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    if (!formData.clientId || !formData.clientSecret) {
      setError('Please provide both Client ID and Client Secret');
      setIsLoading(false);
      return;
    }

    try {
      const result = await oauthLogin(formData);
      if (!result.success) {
        setError(result.error || 'OAuth login failed');
      }
    } catch (err) {
      setError('Network error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>TIDE OAuth Login</CardTitle>
        <CardDescription>
          Authenticate using your TIDE OAuth server
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="client-id">Client ID</Label>
            <Input
              id="client-id"
              type="text"
              value={formData.clientId}
              onChange={(e) => handleInputChange('clientId', e.target.value)}
              placeholder="Enter your OAuth Client ID"
              disabled={isLoading}
              autoComplete="off"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="client-secret">Client Secret</Label>
            <Input
              id="client-secret"
              type="password"
              value={formData.clientSecret}
              onChange={(e) => handleInputChange('clientSecret', e.target.value)}
              placeholder="Enter your OAuth Client Secret"
              disabled={isLoading}
              autoComplete="new-password"
            />
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <Button
            type="submit"
            className="w-full"
            disabled={isLoading}
          >
            {isLoading ? 'Authenticating...' : 'Login with TIDE OAuth'}
          </Button>
        </form>

        <div className="mt-4 p-3 bg-blue-50 rounded-md text-sm text-blue-700 dark:bg-blue-900/20 dark:text-blue-300">
          <strong>OAuth Server Info:</strong> TIDE OAuth server on port 8090
          <div className="mt-1 text-xs opacity-75">
            Server: http://localhost:8090/oauth/token
          </div>
          <div className="mt-2 text-xs">
            <strong>Default Client ID:</strong> tide-dashboard<br/>
            <strong>Default Client Secret:</strong> tide-dashboard-secret-2024
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
