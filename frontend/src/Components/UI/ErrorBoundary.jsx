import { Component } from "react";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || "Something went wrong",
    };
  }

  componentDidCatch(error, info) {
    console.error("Unhandled UI error:", error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-mist px-6 text-center">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-ink text-white">
          !
        </span>
        <h1 className="font-display text-2xl font-bold text-ink">
          This page hit a snag
        </h1>
        <p className="max-w-md text-sm text-neutral-500">
          {this.state.message} — try reloading the page, or head back to the
          store.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-11 rounded-full bg-ink px-6 text-sm font-semibold text-white transition-transform active:scale-95"
          >
            Reload
          </button>
          <a
            href="/"
            className="inline-flex h-11 items-center rounded-full border border-line bg-white px-6 text-sm font-semibold text-ink transition-colors hover:border-ink"
          >
            Back to home
          </a>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
