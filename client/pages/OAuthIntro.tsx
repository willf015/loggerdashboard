import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, ExternalLink, Play, Settings } from 'lucide-react';

export function OAuthIntro() {
  return (
    <Card className="mb-6 border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950 dark:to-indigo-950">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-blue-900 dark:text-blue-100">
          <Settings className="h-5 w-5" />
          OAuth 2.0 Integration Active
          <Badge variant="secondary" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100">
            <CheckCircle className="h-3 w-3 mr-1" />
            Live
          </Badge>
        </CardTitle>
        <CardDescription className="text-blue-700 dark:text-blue-300">
          Your OAuth server is running on port 9000 with client credentials configured.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <h4 className="font-medium text-blue-900 dark:text-blue-100">Quick Access</h4>
            <div className="space-y-2">
              <div className="flex items-center justify-between p-2 bg-white/60 dark:bg-gray-800/60 rounded">
                <span className="text-sm">OAuth Server</span>
                <a 
                  href="http://localhost:9000" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
              <div className="flex items-center justify-between p-2 bg-white/60 dark:bg-gray-800/60 rounded">
                <span className="text-sm">Health Check</span>
                <a 
                  href="http://localhost:9000/health" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
              <div className="flex items-center justify-between p-2 bg-white/60 dark:bg-gray-800/60 rounded">
                <span className="text-sm">Client Management</span>
                <a 
                  href="http://localhost:9000/clients" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
          
          <div className="space-y-2">
            <h4 className="font-medium text-blue-900 dark:text-blue-100">Default Credentials</h4>
            <div className="p-3 bg-white/60 dark:bg-gray-800/60 rounded text-sm">
              <div className="space-y-1">
                <div><strong>Client ID:</strong> tide-dashboard</div>
                <div><strong>Token Endpoint:</strong> /oauth/token</div>
                <div><strong>Scopes:</strong> read, write, admin</div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          <Button asChild variant="default" size="sm">
            <Link to="/oauth-demo">
              <Play className="h-4 w-4 mr-2" />
              Try OAuth Demo
            </Link>
          </Button>
          
          <Button asChild variant="outline" size="sm">
            <Link to="/login">
              <Settings className="h-4 w-4 mr-2" />
              OAuth Login Tab
            </Link>
          </Button>
        </div>

        <div className="text-xs text-blue-600 dark:text-blue-400">
          💡 <strong>Tip:</strong> The OAuth demo page shows both the application flow and direct API testing.
          You can also test OAuth login on the login page under the "OAuth" tab.
        </div>
      </CardContent>
    </Card>
  );
}
