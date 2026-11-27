import { useEffect } from "react";
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import AuthGuard from "./components/AuthGuard";
import Login from "./pages/Login";
import NewSale from "./pages/NewSale";
import Sales from "./pages/Sales";
import Customers from "./pages/Customers";
import Vehicles from "./pages/Vehicles";
import Dashboard from "./pages/Dashboard";
import Settings from "./pages/Settings";
import Help from "./pages/Help";
import { useAuthStore } from "./store/authStore";

export default function App() {
  const initialize = useAuthStore((s) => s.initialize);
  // The packaged desktop app loads index.html from disk (file://), where
  // only hash-based URLs work.
  const Router = typeof window !== "undefined" && window.location.protocol === "file:" ? HashRouter : BrowserRouter;

  useEffect(() => {
    initialize();
  }, [initialize]);

  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          element={
            <AuthGuard>
              <Layout />
            </AuthGuard>
          }
        >
          <Route path="/sale" element={<NewSale />} />
          <Route path="/sales" element={<Sales />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/vehicles" element={<Vehicles />} />
          <Route
            path="/dashboard"
            element={
              <AuthGuard minRole="MANAGER">
                <Dashboard />
              </AuthGuard>
            }
          />
          <Route path="/settings" element={<Settings />} />
          <Route path="/help" element={<Help />} />
          <Route path="*" element={<Navigate to="/sale" replace />} />
        </Route>
      </Routes>
    </Router>
  );
}
