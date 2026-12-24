import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: "",
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || "Unexpected application error.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("ShelfPulse ErrorBoundary:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="grid min-h-dvh place-items-center bg-[#f3f1ed] px-6 text-[#111111]">
          <div className="w-full max-w-md rounded-2xl border border-[#d9d4cd] bg-white p-6">
            <h1 className="font-display text-[20px] font-bold tracking-[-0.02em]">
              Something went wrong
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[#6f6a64]">
              ShelfPulse encountered an unexpected error. Your local inventory cache is still safe.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex h-11 items-center justify-center rounded-xl bg-[#111111] px-5 text-[14px] font-medium text-white"
            >
              Reload ShelfPulse
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
