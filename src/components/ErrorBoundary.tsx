import React from 'react';
import { UnicornMark } from './UnicornMark';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#141414] px-6 text-center text-white">
          <UnicornMark className="h-14 w-14 mb-4" />
          <h1 className="font-display-wrapped text-[22px] font-extrabold">
            Đã có sự cố hiển thị
          </h1>
          <p className="mt-2 max-w-sm text-[14px] text-white/70">
            Vui lòng tải lại trang để tiếp tục trải nghiệm Unicorn Wrapped 2026.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 h-11 rounded-xl bg-[#FCA5A5] px-5 text-[14px] font-extrabold text-[#141414] cursor-pointer"
          >
            Tải lại trang
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
