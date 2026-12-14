'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Box, Button, Heading, Text } from 'ui/base';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  error: Error | null;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[AppErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <Box as="main" className="app-error-boundary" role="alert">
          <Box as="section" className="app-error-boundary__panel">
            <Heading as="h1">页面渲染失败</Heading>
            <Text>当前模板或组件发生异常，请刷新页面后重试。</Text>
            <Button type="button" onClick={() => window.location.reload()}>
              刷新
            </Button>
          </Box>
        </Box>
      );
    }

    return this.props.children;
  }
}
