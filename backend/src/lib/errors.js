/**
 * Helpers for sending error responses without leaking internals.
 *
 * The raw error message is only useful while developing. In production the
 * client gets a generic message and the detail goes to the server log.
 */

const isProduction = () => process.env.NODE_ENV === "production";

/**
 * Sends a 500 response with a safe message.
 *
 * @param {import("express").Response} res
 * @param {Error} error
 * @param {string} [message] the client-safe message
 */
export const sendServerError = (res, error, message = "Something went wrong") => {
  if (isProduction()) {
    console.error("Unhandled error:", error);
    return res.status(500).json({ success: false, message });
  }

  // Development: include the reason so the bug is diagnosable.
  return res.status(500).json({
    success: false,
    message,
    error: error?.message,
  });
};
