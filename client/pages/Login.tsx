import { OAuthLogin } from '../components/auth/OAuthLogin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';

export default function Login() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">TIDE Dashboard</CardTitle>
          <CardDescription>
            Authenticate using OAuth 2.0 to access the monitoring dashboard
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OAuthLogin />
        </CardContent>
      </Card>
    </div>
  );
}
