import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * Catches render errors so one bad element or page cannot blank the whole app.
 *
 * A saved document is replayed on every visit, so an uncaught throw here is not
 * a transient glitch — the user can never reopen the project. Always prefer a
 * degraded placeholder over an unmounted tree.
 *
 * Author: Mike
 */

type ErrorBoundaryProps = {
  children: ReactNode;
  /** Shown once a render throws. `reset` clears the error and retries. */
  fallback: (error: Error, reset: () => void) => ReactNode;
  /** Identifies the failing subtree in logs. */
  label: string;
  /** Any change clears a caught error, e.g. when the underlying data is edited. */
  resetKey?: unknown;
};

type ErrorBoundaryState = {
  error: Error | null;
};

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidUpdate(previous: ErrorBoundaryProps): void {
    if (this.state.error && previous.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[ErrorBoundary] ${this.props.label} failed to render`, {
      error,
      componentStack: info.componentStack,
    });
  }

  private readonly reset = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    const { error } = this.state;
    if (error) {
      return this.props.fallback(error, this.reset);
    }
    return this.props.children;
  }
}
