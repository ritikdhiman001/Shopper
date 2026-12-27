import { Component } from "react";

/**
 * Catches a failure inside the 3D viewer.
 *
 * A model can fail in many ways — an unreadable file, a network hiccup, a
 * file that is far too heavy for the device. React re-throws those errors
 * while it renders, so this boundary is what turns them into a readable
 * message instead of a blank canvas.
 *
 * The boundary is used both around the canvas and inside it, because a
 * failure can happen while the scene is being built.
 */
export default class ViewerErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // The message is kept in the log for the developer; the shopper only
    // sees the friendly text from `fallback`.
    console.error("[3d] The viewer failed:", error, info?.componentStack);
    this.props.onError?.(error);
  }

  render() {
    if (this.state.error) {
      return this.props.fallback ? (
        this.props.fallback(this.state.error)
      ) : (
        <p className="p-6 text-center text-sm text-muted">
          The 3D model could not be shown.
        </p>
      );
    }
    return this.props.children;
  }
}
