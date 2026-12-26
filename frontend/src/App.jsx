import { Toaster } from "react-hot-toast";
import Navigations from "./Routers/Navigations";
import ErrorBoundary from "./Components/UI/ErrorBoundary";
import TawkToWidget from "./Components/TawkTo/TawkToWidget";
import { useTheme } from "./Context/themeStore";

function App() {
  const { theme } = useTheme();
  const dark = theme === "dark";

  return (
    <>
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 2600,
          style: {
            borderRadius: "14px",
            fontSize: "13px",
            fontWeight: 600,
            padding: "10px 16px",
            background: dark ? "#17171d" : "#ffffff",
            color: dark ? "#f4f4f6" : "#0b0b0f",
            border: `1px solid ${dark ? "#292932" : "#e7e7ec"}`,
            boxShadow: dark
              ? "0 18px 40px -24px rgba(0,0,0,0.9)"
              : "0 18px 40px -24px rgba(11,11,15,0.45)",
          },
        }}
      />
      <ErrorBoundary>
        <Navigations />
      </ErrorBoundary>
      <TawkToWidget />
    </>
  );
}

export default App;
