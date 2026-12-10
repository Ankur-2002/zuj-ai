import { NavLink, Outlet, useNavigate } from "react-router-dom";
import ThemeToggle from "../components/ThemeToggle";
import { useAuth } from "../context/AuthContext";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [storage, setStorage] = useState(null);

  const refreshStorage = useCallback(
    () => api.getStorageSummary().then(setStorage).catch(() => {}),
    []
  );

  useEffect(() => {
    refreshStorage();
  }, [refreshStorage]);

  const outletContext = useMemo(() => ({ refreshStorage }), [refreshStorage]);

  const onLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <div className="dashboard">
      <aside className="dash-sidebar">
        <div className="dash-brand">
          <span className="brand-title">AI Context Flow</span>
          <span className="brand-by">Memories</span>
        </div>
        <nav className="dash-nav">
          <NavLink to="/app/memories" className={({ isActive }) => (isActive ? "active" : "")}>
            Memories
          </NavLink>
        </nav>
        <div className="dash-storage">
          <p className="section-label">Storage</p>
          <p className="storage-total">{storage?.totalLabel ?? "—"}</p>
          <p className="muted storage-meta">
            {storage
              ? `${storage.bucketCount} buckets · ${storage.itemCount} items`
              : "Loading…"}
          </p>
        </div>
        <div className="dash-user">
          <p className="user-email">{user?.email}</p>
          <button type="button" className="link-btn" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </aside>
      <div className="dash-main">
        <header className="dash-top">
          <h1>Memories</h1>
          <ThemeToggle />
        </header>
        <Outlet context={outletContext} />
      </div>
    </div>
  );
}