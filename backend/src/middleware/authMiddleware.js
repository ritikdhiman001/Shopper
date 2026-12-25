import jwt from "jsonwebtoken";

export const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      message: "No Token Provided",
    });
  }

  const token = authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ message: "No Token Provided" });
  }

  try {
    const decoded = jwt.verify(token, process.env.USERSECRETKEY);
    req.user = decoded;
    next();
  } catch (error) {
    const expired = error.name === "TokenExpiredError";
    return res.status(401).json({
      message: expired ? "Token expired" : "Invalid token",
    });
  }
};

export const adminMiddleware = (req, res, next) => {
  // Defensive: never trust that authMiddleware ran.
  if (!req.user || req.user.role !== "ADMIN") {
    return res.status(403).json({ message: "Access Denied" });
  }
  next();
};

/**
 * Attaches `req.user` when a valid token is present but never blocks the
 * request. Used for endpoints that work for both guests and logged in users.
 */
export const optionalAuthMiddleware = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header) return next();

  const token = header.split(" ")[1];
  if (!token) return next();

  try {
    req.user = jwt.verify(token, process.env.USERSECRETKEY);
  } catch {
    req.user = undefined;
  }
  return next();
};
