import { useState } from 'react';
import { OAuthLogin } from '../components/auth/OAuthLogin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Label } from '../components/ui/label';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { useAuth } from '../hooks/useAuth';

export default function Login() {
  const [mode, setMode] = useState<'oauth'|'credentials'>('oauth');
  const { login } = useAuth();
  const [creds, setCreds] = useState({ username: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleCredentialLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await login({ username: creds.username, password: creds.password });
      if (!res.success) {
        setError(res.error || 'Login failed');
      }
    } catch (err) {
      setError('Network error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">TIDE Dashboard</CardTitle>
          <CardDescription>
            Authenticate to access the monitoring dashboard
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2 mb-4">
            <Button variant={mode === 'oauth' ? 'default' : 'ghost'} onClick={() => setMode('oauth')}>OAuth Login</Button>
            <Button variant={mode === 'credentials' ? 'default' : 'ghost'} onClick={() => setMode('credentials')}>Username / Password</Button>
          </div>

          {mode === 'oauth' ? (
            <OAuthLogin />
          ) : (
            <form onSubmit={handleCredentialLogin} className="space-y-4" autoComplete="off">
              <div>
                <Label>Username</Label>
                <Input value={creds.username} onChange={e => setCreds(prev => ({ ...prev, username: e.target.value }))} required />
              </div>
              <div>
                <Label>Password</Label>
                <Input type="password" value={creds.password} onChange={e => setCreds(prev => ({ ...prev, password: e.target.value }))} required />
              </div>

              {error && <div className="text-sm text-red-600">{error}</div>}

              <div className="flex items-center justify-between">
                <Button type="submit" disabled={loading}>{loading ? 'Signing in...' : 'Sign in'}</Button>
                <div className="text-xs text-gray-500">Created accounts use username/password here</div>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
