import { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";
import { api } from "../lib/api";
import TextItemModal from "../components/memories/TextItemModal";
import EditTextModal from "../components/memories/EditTextModal";

export default function BucketPage() {
  const { bucketId } = useParams();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showText, setShowText] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [uploading, setUploading] = useState(false);
  const { refreshStorage } = useOutletContext();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { items: list } = await api.listItems(bucketId);
      setItems(list);
      await refreshStorage?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [bucketId, refreshStorage]);

  useEffect(() => {
    load();
  }, [load]);

  const onUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      await api.uploadItem(bucketId, file);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const onDelete = async (item) => {
    if (!window.confirm("Delete this memory?")) return;
    try {
      await api.deleteItem(bucketId, item.id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const bucketSize = items.reduce((s, i) => s + (i.sizeBytes || 0), 0);

  return (
    <div className="bucket-page">
      <Link to="/app/memories" className="back-link">
        ← All buckets
      </Link>

      <div className="page-toolbar">
        <p className="muted">
          {items.length} items · {formatBytes(bucketSize)} in this bucket
        </p>
        <div className="toolbar-actions">
          <button type="button" className="btn btn-outline btn-inline" onClick={() => setShowText(true)}>
            + Text note
          </button>
          <label className="btn btn-gradient btn-inline upload-label">
            {uploading ? "Uploading…" : "+ Upload file"}
            <input
              type="file"
              accept=".pdf,.doc,.docx,.txt,.rtf,.odt,.epub,.xls,.xlsx,.csv,.ppt,.pptx,.md,.json,.html,.htm"
              hidden
              disabled={uploading}
              onChange={onUpload}
            />
          </label>
        </div>
      </div>
      <p className="hint muted">
        Documents only: PDF, DOC, DOCX, TXT, RTF, ODT, EPUB, XLS, XLSX, CSV, PPT, PPTX, MD, JSON, HTML.
        No images, video, or audio.
      </p>

      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">Loading…</p>}

      <div className="item-list">
        {items.map((item) => (
          <article key={item.id} className="item-card">
            <div className="item-head">
              <div>
                <h4>{item.title || item.fileName || "Untitled"}</h4>
                <span className="badge">{item.kind}</span>
                {item.ingestionStatus && item.ingestionStatus !== "ready" && (
                  <span className="badge badge-warn">{item.ingestionStatus}</span>
                )}
                {item.chunkCount > 0 && (
                  <span className="muted item-size">{item.chunkCount} chunks</span>
                )}
                <span className="muted item-size">{item.sizeLabel}</span>
              </div>
              <div className="item-actions">
                {item.kind === "text" && (
                  <button type="button" className="link-btn" onClick={() => setEditItem(item)}>
                    Edit
                  </button>
                )}
                <button type="button" className="danger-link" onClick={() => onDelete(item)}>
                  Delete
                </button>
              </div>
            </div>
            {item.kind === "text" && (
              <pre className="text-preview">{item.textContent}</pre>
            )}
            {item.kind === "media" && item.viewUrl && (
              <a href={item.viewUrl} target="_blank" rel="noreferrer" className="file-link">
                Download original ({item.fileName})
              </a>
            )}
          </article>
        ))}
      </div>

      {showText && (
        <TextItemModal
          bucketId={bucketId}
          onClose={() => setShowText(false)}
          onSaved={async () => {
            setShowText(false);
            await load();
          }}
        />
      )}
      {editItem && (
        <EditTextModal
          bucketId={bucketId}
          item={editItem}
          onClose={() => setEditItem(null)}
          onSaved={async () => {
            setEditItem(null);
            await load();
          }}
        />
      )}
    </div>
  );
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}