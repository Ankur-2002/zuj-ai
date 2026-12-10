import { Routes, Route, Navigate } from "react-router-dom";
import LandingPage from "./pages/LandingPage";
import OAuthConsentPage from "./pages/OAuthConsentPage";
import DashboardLayout from "./layouts/DashboardLayout";
import MemoriesPage from "./pages/MemoriesPage";
import BucketPage from "./pages/BucketPage";
import { useAuth } from "./context/AuthContext";

function PrivateRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="page-loading">Loading…</div>;
  return user ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/oauth/consent" element={<OAuthConsentPage />} />
      <Route
        path="/app"
        element={
          <PrivateRoute>
            <DashboardLayout />
          </PrivateRoute>
        }
      >
        <Route index element={<Navigate to="memories" replace />} />
        <Route path="memories" element={<MemoriesPage />} />
        <Route path="memories/:bucketId" element={<BucketPage />} />
      </Route>
    </Routes>
  );
}