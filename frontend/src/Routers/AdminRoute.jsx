import { jwtDecode } from "jwt-decode";
import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";

const AdminRoute = ({ children }) => {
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

  if (!token) {
    return <Navigate to="/adminlogin" replace />;
  }

  try {
    const decoded = jwtDecode(token);
    // Expired tokens must not grant access.
    if (decoded.exp && decoded.exp * 1000 <= Date.now()) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      return <Navigate to="/adminlogin" replace />;
    }
    if (decoded.role !== "ADMIN") {
      return <Navigate to="/" replace />;
    }
    return children;
  } catch {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    return <Navigate to="/adminlogin" replace />;
  }
};

export default AdminRoute;
