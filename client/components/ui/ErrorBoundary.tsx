import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error | null;
}

export default class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: any) {
    // You can log the error to an error reporting service here
    // console.error('ErrorBoundary caught', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-full w-full flex items-center justify-center p-6">
          <div className="text-center">
            <div className="text-lg font-semibold">Failed to load 3D map</div>
            <div className="text-sm text-muted-foreground mt-2">{this.state.error?.message || 'An unexpected error occurred while loading the 3D map.'}</div>
          </div>
        </div>
      );
    }

    return this.props.children as React.ReactElement;
  }
}
