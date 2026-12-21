
import { useEffect, useState } from "react";
import api from "./services/api";

function App() {
  const [backendStatus, setBackendStatus] = useState("Checking...");

  useEffect(() => {
    api.get("/health")
      .then((response) => {
        setBackendStatus(response.data.status);
      })
     .catch((error) => {
  console.error("Backend connection error:", error);
  setBackendStatus("Disconnected");
});
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center">
      <h1 className="text-5xl font-bold text-blue-400">
        NeuroClass
      </h1>

      <p className="mt-4 text-slate-300">
        EEG-Based ADHD Classification Platform
      </p>

      <div className="mt-8 p-6 bg-slate-900 rounded-xl">
        <h2 className="text-xl font-semibold">System Status</h2>

        <p className="mt-3">
          Frontend: <span className="text-green-400">Running</span>
        </p>

        <p className="mt-2">
          Backend: <span className="text-green-400">{backendStatus}</span>
        </p>
      </div>
    </div>
  );
}

export default App;