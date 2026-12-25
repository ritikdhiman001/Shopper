import { jwtDecode } from "jwt-decode";
import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { clearSession } from "../lib/api";

/**
 * Guards customer-only routes such as checkout. Guests are sent to the login
 * page with the intended destination in router state, so signing in (or
 * creating an account) returns them to the flow they were in.
 */
const ProtectedRoute = ({ children }) => {
  const location = useLocation();
  const [token, setToken] = useState(() => localStorage.getItem("token"));

  useEffect(() => {
    const sync = () => setToken(localStorage.getItem("token"));
    window.addEventListener("storage", sync);
    window.addEventListener("auth-change", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("auth-change", sync);
    };
  }, []);

  const from = `${location.pathname}${location.search}`;

  if (!token) {
    return <Navigate to="/login" replace state={{ from }} />;
  }

  try {
    const decoded = jwtDecode(token);
    if (decoded.exp && decoded.exp * 1000 <= Date.now()) {
      clearSession();
      return <Navigate to="/login" replace state={{ from }} />;
    }
    return children;
  } catch {
    clearSession();
    return <Navigate to="/login" replace state={{ from }} />;
  }
};

export default ProtectedRoute;
