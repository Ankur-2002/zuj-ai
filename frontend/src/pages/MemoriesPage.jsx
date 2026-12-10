import { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { api } from "../lib/api";
import CreateBucketModal from "../components/memories/CreateBucketModal";

export default function MemoriesPage() {
  const [buckets, setBuckets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState("");
  const { refreshStorage } = useOutletContext();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { buckets: list } = await api.listBuckets();
      setBuckets(list);
      await refreshStorage?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [refreshStorage]);

  useEffect(() => {
    load();
  }, [load]);

  const onCreated = async () => {
    setShowCreate(false);
    await load();
  };

  const onDelete = async (id, name) => {
    if (!window.confirm(`Delete bucket "${name}" and all its memories?`)) return;
    try {
      await api.deleteBucket(id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="memories-page">
      <div className="page-toolbar">
        <p className="muted">Organize notes and files into buckets.</p>
        <button type="button" className="btn btn-gradient btn-inline" onClick={() => setShowCreate(true)}>
          + New bucket
        </button>
      </div>

      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">Loading buckets…</p>}

      {!loading && buckets.length === 0 && (
        <div className="empty-state">
          <p>No buckets yet.</p>
          <button type="button" className="btn btn-outline btn-inline" onClick={() => setShowCreate(true)}>
            Create your first bucket
          </button>
        </div>
      )}

      <div className="bucket-grid">
        {buckets.map((b) => (
          <article key={b.id} className="bucket-card">
            <Link to={`/app/memories/${b.id}`} className="bucket-card-link">
              <h3>{b.name}</h3>
              {b.description && <p className="muted">{b.description}</p>}
              <div className="bucket-meta">
                <span>{b.itemCount} items</span>
                <span>{b.sizeLabel}</span>
              </div>
            </Link>
            <button
              type="button"
              className="danger-link"
              onClick={() => onDelete(b.id, b.name)}
            >
              Delete
            </button>
          </article>
        ))}
      </div>

      {showCreate && (
        <CreateBucketModal onClose={() => setShowCreate(false)} onCreated={onCreated} />
      )}
    </div>
  );
}