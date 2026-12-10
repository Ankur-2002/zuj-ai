import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";
import MarketingPanel from "../components/MarketingPanel";
import AuthPanel from "../components/auth/AuthPanel";
import ThemeToggle from "../components/ThemeToggle";
import { useAuth } from "../context/AuthContext";

export default function LandingPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) navigate("/app", { replace: true });
  }, [user, loading, navigate]);

  return (
    <Layout>
      <ThemeToggle className="theme-toggle-floating" />
      <div className="split">
        <MarketingPanel />
        <AuthPanel />
      </div>
    </Layout>
  );
}