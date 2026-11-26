import React, { useState } from 'react';

const COLORS = ['#1f2430', '#2f5fdb', '#d64545', '#2f9e63', '#d99a2b'];

export default function Toolbar({
  title,
  color,
  setColor,
  size,
  setSize,
  presence,
  saveStatus,
  isOwner,
  onShare,
}) {
  const [shareUsername, setShareUsername] = useState('');
  const [shareMsg, setShareMsg] = useState('');

  const handleShare = async (e) => {
    e.preventDefault();
    if (!shareUsername.trim()) return;
    const result = await onShare(shareUsername.trim());
    setShareMsg(result.ok ? `Shared with ${shareUsername}` : result.error);
    if (result.ok) setShareUsername('');
    setTimeout(() => setShareMsg(''), 3000);
  };

  return (
    <div className="board-toolbar">
      <span className="board-title">{title}</span>

      <div className="color-swatches">
        {COLORS.map((c) => (
          <button
            key={c}
            className={`swatch ${color === c ? 'active' : ''}`}
            style={{ background: c }}
            onClick={() => setColor(c)}
            aria-label={`Select color ${c}`}
          />
        ))}
      </div>

      <div className="size-slider">
        <span>Brush</span>
        <input
          type="range"
          min="1"
          max="12"
          value={size}
          onChange={(e) => setSize(Number(e.target.value))}
        />
      </div>

      <div className="presence-list">
        {presence.length === 0 ? (
          <span>You're alone on this board</span>
        ) : (
          presence.map((name, i) => (
            <span className="presence-pill" key={`${name}-${i}`}>{name}</span>
          ))
        )}
      </div>

      {isOwner && (
        <form className="share-row" onSubmit={handleShare}>
          <input
            placeholder="Share with username…"
            value={shareUsername}
            onChange={(e) => setShareUsername(e.target.value)}
          />
          <button className="btn-ghost" style={{ border: '1.5px solid var(--line)', borderRadius: 6, padding: '7px 12px', fontSize: 13 }} type="submit">
            Share
          </button>
        </form>
      )}
      {shareMsg && <span style={{ fontSize: 12, color: 'var(--ink-soft)' }}>{shareMsg}</span>}

      <span className={`save-indicator ${saveStatus}`}>
        {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'saved' ? 'Saved' : ''}
      </span>
    </div>
  );
}
