import React, { Component, ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface Props {
  children: ReactNode;
  fallback?: (error: Error, retry: () => void) => ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
  }

  retry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError && this.state.error) {
      if (this.props.fallback) {
        return this.props.fallback(this.state.error, this.retry);
      }

      return (
        <div className="p-6 bg-white dark:bg-slate-800 rounded-lg">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <div className="space-y-3">
                <div className="font-medium text-base">Something went wrong</div>
                <div className="text-sm">{this.state.error.message}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 max-h-32 overflow-auto bg-slate-100 dark:bg-slate-900 p-2 rounded font-mono">
                  {this.state.error.stack}
                </div>
                <div className="flex gap-2 pt-2">
                  <Button onClick={this.retry} variant="outline" size="sm">
                    <RefreshCw className="w-3 h-3 mr-2" />
                    Try Again
                  </Button>
                  <Button
                    onClick={() => window.location.reload()}
                    variant="outline"
                    size="sm"
                  >
                    <RefreshCw className="w-3 h-3 mr-2" />
                    Reload Page
                  </Button>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-2">
                  If the problem persists, check that the REST API container is running: <code className="bg-slate-200 dark:bg-slate-700 px-1 rounded">docker-compose up restapi</code>
                </div>
              </div>
            </AlertDescription>
          </Alert>
        </div>
      );
    }

    return this.props.children;
  }
}
