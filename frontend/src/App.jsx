import { Toaster } from "react-hot-toast";
import Navigations from "./Routers/Navigations";

function App() {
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
          },
        }}
      />
      <Navigations />
    </>
  );
}

export default App;
