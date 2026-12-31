'use client';
import { Component, type ReactNode } from 'react';

/** Keeps a failing part of the editor to itself: the rest goes on, and a new `resetKey` tries the part again. */
export class Boundary extends Component<
  { children: ReactNode; message: string; retry: string; resetKey?: string },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('[builder]', error);
  }

  componentDidUpdate(before: { resetKey?: string }) {
    if (this.state.failed && before.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" data-part-failed className="grid h-full place-content-center gap-3 p-6 text-center text-sm">
        <p>{this.props.message}</p>
        <button type="button" className="btn mx-auto !py-1.5 text-sm" onClick={() => this.setState({ failed: false })}>
          {this.props.retry}
        </button>
      </div>
    );
  }
}
