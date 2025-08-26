import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, ExternalLink, Play, Settings, Shield, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function OAuthStatusCard() {
  const navigate = useNavigate();

  return (
    <Card className="border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/50 dark:to-indigo-950/50 dark:border-blue-800">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-blue-900 dark:text-blue-100 text-base">
          <Shield className="h-5 w-5" />
          OAuth 2.0 Server
          <Badge variant="secondary" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100">
            <CheckCircle className="h-3 w-3 mr-1" />
            Active
          </Badge>
        </CardTitle>
        <CardDescription className="text-blue-700 dark:text-blue-300 text-sm">
          Your OAuth authentication server is running on port 9000
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="space-y-1">
            <div className="font-medium text-blue-900 dark:text-blue-100">Client ID</div>
            <div className="font-mono text-xs bg-white/60 dark:bg-gray-800/60 px-2 py-1 rounded">
              tide-dashboard
            </div>
          </div>
          <div className="space-y-1">
            <div className="font-medium text-blue-900 dark:text-blue-100">Scopes</div>
            <div className="flex gap-1">
              {['read', 'write', 'admin'].map(scope => (
                <Badge key={scope} variant="outline" className="text-xs">
                  {scope}
                </Badge>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2">
          <Button 
            onClick={() => navigate('/oauth-demo')}
            size="sm" 
            className="flex-1"
          >
            <Play className="h-3 w-3 mr-1" />
            Demo OAuth
          </Button>
          
          <Button
            onClick={() => navigate('/login')}
            variant="outline"
            size="sm"
            className="flex-1"
          >
            <Settings className="h-3 w-3 mr-1" />
            Login Page
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => window.open('http://localhost:9000', '_blank')}
          >
            <ExternalLink className="h-3 w-3" />
          </Button>
        </div>

        <div className="text-xs text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-900/30 p-2 rounded">
          <AlertCircle className="h-3 w-3 inline mr-1" />
          Test the OAuth flow using the demo page or try logging in with OAuth credentials on the login page.
        </div>
      </CardContent>
    </Card>
  );
}
