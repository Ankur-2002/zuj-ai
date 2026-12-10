import { useState } from "react";
import { api } from "../../lib/api";

export default function EditTextModal({ bucketId, item, onClose, onSaved }) {
  const [title, setTitle] = useState(item.title || "");
  const [textContent, setTextContent] = useState(item.textContent || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await api.updateTextItem(bucketId, item.id, { title, textContent });
      await onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h3>Edit text memory</h3>
        <input
          className="input"
          placeholder="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <textarea
          className="input textarea"
          value={textContent}
          rows={8}
          required
          onChange={(e) => setTextContent(e.target.value)}
        />
        {error && <p className="error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn btn-outline btn-inline" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-gradient btn-inline" disabled={loading}>
            {loading ? "Saving…" : "Update"}
          </button>
        </div>
      </form>
    </div>
  );
}