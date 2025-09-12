import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Alert, AlertDescription } from '../ui/alert';
import AccountRequestForm from './AccountRequestForm';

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
        <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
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
              autoComplete="off"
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

        <div className="mt-4 border-t pt-4">
          <h4 className="text-sm font-medium">Request an account</h4>
          <p className="text-xs text-gray-600 mb-2">If you don't have credentials, request an account and an administrator will review it.</p>
          <AccountRequestForm />
        </div>

      </CardContent>
    </Card>
  );
}
