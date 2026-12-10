import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Layout from "../components/Layout";
import AuthPanel from "../components/auth/AuthPanel";
import ThemeToggle from "../components/ThemeToggle";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";

export default function OAuthConsentPage() {
  const [searchParams] = useSearchParams();
  const ticket = searchParams.get("ticket");
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [consent, setConsent] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadConsent = useCallback(async () => {
    if (!ticket || !user) return;
    setError("");
    try {
      const data = await api.mcpOAuthConsent(ticket);
      setConsent(data);
    } catch (err) {
      setError(err.message);
    }
  }, [ticket, user]);

  useEffect(() => {
    loadConsent();
  }, [loadConsent]);

  const decide = async (allow) => {
    if (!ticket) return;
    setSubmitting(true);
    setError("");
    try {
      const { redirectUrl } = await api.mcpOAuthDecide(ticket, allow);
      window.location.href = redirectUrl;
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  if (!ticket) {
    return (
      <Layout>
        <p className="error page-loading">Missing authorization request.</p>
      </Layout>
    );
  }

  const returnPath = `/oauth/consent?ticket=${encodeURIComponent(ticket)}`;

  return (
    <Layout>
      <ThemeToggle className="theme-toggle-floating" />
      <div className="oauth-consent-wrap">
        {authLoading ? (
          <p className="page-loading">Loading…</p>
        ) : !user ? (
          <AuthPanel oauthReturnPath={returnPath} onAuthenticated={loadConsent} />
        ) : consent ? (
          <section className="auth-card consent-card">
            <h2>Allow access?</h2>
            <p className="auth-sub">
              <strong>{consent.clientName}</strong> is requesting access to your Zuj account.
            </p>
            <ul className="consent-scopes">
              {consent.scopes.map((s) => (
                <li key={s.id}>{s.label}</li>
              ))}
            </ul>
            {error && <p className="error">{error}</p>}
            <div className="consent-actions">
              <button
                type="button"
                className="btn btn-outline"
                disabled={submitting}
                onClick={() => decide(false)}
              >
                Deny
              </button>
              <button
                type="button"
                className="btn btn-gradient"
                disabled={submitting}
                onClick={() => decide(true)}
              >
                {submitting ? "Continuing…" : "Allow"}
              </button>
            </div>
            <button type="button" className="link-btn" onClick={() => navigate("/app")}>
              Back to Zuj
            </button>
          </section>
        ) : error ? (
          <p className="error page-loading">{error}</p>
        ) : (
          <p className="page-loading">Loading request…</p>
        )}
      </div>
    </Layout>
  );
}