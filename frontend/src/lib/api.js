const TOKEN_KEY = "auth_token";
const API_BASE = import.meta.env.VITE_API_URL || "";

function getHeaders() {
  const headers = { "Content-Type": "application/json" };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...getHeaders(), ...options.headers },
    credentials: "include",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || res.statusText || "Request failed");
  }
  return data;
}

async function uploadRequest(path, file) {
  const token = localStorage.getItem(TOKEN_KEY);
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: "include",
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Upload failed");
  return data;
}

export const api = {
  sendOtp: (email) =>
    request("/api/auth/otp/send", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  verifyOtp: (email, code) =>
    request("/api/auth/otp/verify", {
      method: "POST",
      body: JSON.stringify({ email, code }),
    }),
  me: () => request("/api/auth/me"),
  logout: () => request("/api/auth/logout", { method: "POST" }),
  mcpOAuthConsent: (ticket) => request(`/api/mcp/oauth/consent/${encodeURIComponent(ticket)}`),
  mcpOAuthDecide: (ticket, allow) =>
    request(`/api/mcp/oauth/consent/${encodeURIComponent(ticket)}`, {
      method: "POST",
      body: JSON.stringify({ allow }),
    }),
  getStorageSummary: () => request("/api/memories/storage"),
  listBuckets: () => request("/api/memories/buckets"),
  createBucket: (body) =>
    request("/api/memories/buckets", { method: "POST", body: JSON.stringify(body) }),
  deleteBucket: (id) =>
    request(`/api/memories/buckets/${id}`, { method: "DELETE" }),
  listItems: (bucketId) => request(`/api/memories/buckets/${bucketId}/items`),
  createTextItem: (bucketId, body) =>
    request(`/api/memories/buckets/${bucketId}/items/text`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  uploadItem: (bucketId, file) =>
    uploadRequest(`/api/memories/buckets/${bucketId}/items/upload`, file),
  updateTextItem: (bucketId, itemId, body) =>
    request(`/api/memories/buckets/${bucketId}/items/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteItem: (bucketId, itemId) =>
    request(`/api/memories/buckets/${bucketId}/items/${itemId}`, {
      method: "DELETE",
    }),
};

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export function googleAuthUrl(returnPath) {
  const base = import.meta.env.VITE_API_URL || "http://localhost:4000";
  const url = new URL(`${base}/api/auth/google`);
  if (returnPath && returnPath.startsWith("/")) {
    url.searchParams.set("return_to", returnPath);
  }
  return url.toString();
}