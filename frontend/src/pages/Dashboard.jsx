import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [canvases, setCanvases] = useState([]);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/canvases');
      setCanvases(data.canvases);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load boards');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createCanvas = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setError('');
    try {
      await api.post('/canvases', { title });
      setTitle('');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create board');
    }
  };

  const deleteCanvas = async (id) => {
    if (!window.confirm('Delete this board? This cannot be undone.')) return;
    try {
      await api.delete(`/canvases/${id}`);
      setCanvases((prev) => prev.filter((c) => c._id !== id));
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete board');
    }
  };

  return (
    <div>
      <header className="app-header">
        <div className="brand">
          <span className="brand-dot" />
          Slate
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ fontSize: 14, color: 'var(--ink-soft)' }}>
            {user?.username}
          </span>
          <button className="btn btn-ghost" style={{ width: 'auto', padding: '7px 14px' }} onClick={logout}>
            Sign out
          </button>
        </div>
      </header>

      <div className="dashboard">
        <form className="dashboard-toolbar" onSubmit={createCanvas}>
          <input
            placeholder="New board title…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
          />
          <button className="btn btn-primary" style={{ width: 140 }} type="submit">
            + New board
          </button>
        </form>

        {error && <p className="error-text">{error}</p>}

        {loading ? (
          <p className="empty-state">Loading your boards…</p>
        ) : canvases.length === 0 ? (
          <p className="empty-state">
            No boards yet. Create one above to start drawing.
          </p>
        ) : (
          <div className="canvas-grid">
            {canvases.map((c) => (
              <div className="canvas-card" key={c._id}>
                <h3>{c.title}</h3>
                <span className="meta">
                  Updated {new Date(c.updatedAt).toLocaleDateString()}
                </span>
                <div className="row">
                  <Link className="btn-ghost" style={{ borderRadius: 6, padding: '7px 10px', border: '1.5px solid var(--line)' }} to={`/board/${c._id}`}>
                    Open
                  </Link>
                  {String(c.owner) === user?._id && (
                    <button className="btn-danger" style={{ border: 'none', borderRadius: 6 }} onClick={() => deleteCanvas(c._id)}>
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
