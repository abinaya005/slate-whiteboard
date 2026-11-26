import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api.js';
import { createCanvasSocket } from '../socket.js';
import { useAuth } from '../context/AuthContext.jsx';
import Toolbar from '../components/Toolbar.jsx';

const FLUSH_INTERVAL_MS = 50; // throttle: batch points instead of emitting per pixel

export default function Whiteboard() {
  const { id: canvasId } = useParams();
  const { user } = useAuth();
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const socketRef = useRef(null);

  const [title, setTitle] = useState('');
  const [ownerId, setOwnerId] = useState(null);
  const [color, setColor] = useState('#1f2430');
  const [size, setSize] = useState(3);
  const [presence, setPresence] = useState([]);
  const [saveStatus, setSaveStatus] = useState('');
  const [loadError, setLoadError] = useState('');

  // Drawing state kept in refs so it doesn't trigger re-renders on every point.
  const drawingRef = useRef(false);
  const bufferRef = useRef([]); // points accumulated since the last flush
  const lastPointRef = useRef(null);
  const colorRef = useRef(color);
  const sizeRef = useRef(size);
  colorRef.current = color;
  sizeRef.current = size;

  const drawSegment = useCallback((points, strokeColor, strokeSize) => {
    const ctx = ctxRef.current;
    if (!ctx || points.length === 0) return;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i][0], points[i][1]);
    }
    ctx.stroke();
  }, []);

  // ---- Initial load: fetch persisted state via REST BEFORE opening the socket
  // (see realtime-collaboration skill: fetch state, THEN subscribe to live events). ----
  const loadCanvasState = useCallback(async () => {
    const { data } = await api.get(`/canvases/${canvasId}`);
    setTitle(data.canvas.title);
    setOwnerId(data.canvas.owner);

    const ctx = ctxRef.current;
    if (ctx) {
      ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      for (const stroke of data.canvas.strokes) {
        drawSegment(stroke.points, stroke.color, stroke.size);
      }
    }
  }, [canvasId, drawSegment]);

  // ---- Canvas + socket setup ----
  useEffect(() => {
    const canvas = canvasRef.current;
    const resize = () => {
      const wrap = canvas.parentElement;
      // Preserve drawing on resize by redrawing from server state rather than
      // trying to scale the raster buffer.
      canvas.width = wrap.clientWidth;
      canvas.height = wrap.clientHeight;
      ctxRef.current = canvas.getContext('2d');
      loadCanvasState().catch((err) =>
        setLoadError(err.response?.data?.error || 'Failed to load board')
      );
    };
    resize();
    window.addEventListener('resize', resize);

    const socket = createCanvasSocket();
    socketRef.current = socket;

    const joinRoom = () => {
      socket.emit('join-canvas', canvasId, (res) => {
        if (!res?.ok) {
          setLoadError(res?.error || 'Could not join this board');
        }
      });
    };

    socket.on('connect', joinRoom);

    // Reconnection: treat exactly like a fresh join -- resync state, then rejoin.
    socket.io.on('reconnect', () => {
      loadCanvasState().catch(() => {});
      joinRoom();
    });

    socket.on('draw-event', (stroke) => {
      drawSegment(stroke.points, stroke.color, stroke.size);
    });

    socket.on('presence', ({ type, username }) => {
      setPresence((prev) =>
        type === 'joined'
          ? [...prev.filter((n) => n !== username), username]
          : prev.filter((n) => n !== username)
      );
    });

    socket.on('connect_error', (err) => {
      setLoadError(err.message === 'Invalid or expired token' ? 'Session expired — please sign in again' : 'Connection error');
    });

    return () => {
      window.removeEventListener('resize', resize);
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasId]);

  // ---- Flush buffered points on an interval (throttling) ----
  useEffect(() => {
    const interval = setInterval(() => {
      if (bufferRef.current.length >= 2) {
        const points = bufferRef.current;
        socketRef.current?.emit('draw-event', {
          canvasId,
          points,
          color: colorRef.current,
          size: sizeRef.current,
        });
        // Keep the last point as the seed for the next batch so lines stay connected.
        bufferRef.current = [points[points.length - 1]];
        setSaveStatus('saving');
        clearTimeout(window.__saveTimer);
        window.__saveTimer = setTimeout(() => setSaveStatus('saved'), 2200);
      }
    }, FLUSH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [canvasId]);

  const getPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };

  const handlePointerDown = (e) => {
    drawingRef.current = true;
    const point = getPoint(e);
    lastPointRef.current = point;
    bufferRef.current = [point];
  };

  const handlePointerMove = (e) => {
    if (!drawingRef.current) return;
    const point = getPoint(e);
    drawSegment([lastPointRef.current, point], colorRef.current, sizeRef.current);
    lastPointRef.current = point;
    bufferRef.current.push(point);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    // Flush whatever's left immediately rather than waiting for the interval.
    if (bufferRef.current.length >= 2) {
      socketRef.current?.emit('draw-event', {
        canvasId,
        points: bufferRef.current,
        color: colorRef.current,
        size: sizeRef.current,
      });
    }
    bufferRef.current = [];
  };

  const handleShare = async (username) => {
    try {
      await api.post(`/canvases/${canvasId}/share`, { username });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.response?.data?.error || 'Failed to share' };
    }
  };

  return (
    <div className="board-shell">
      <div style={{ padding: '8px 18px 0', display: 'flex', alignItems: 'center', gap: 10 }}>
        <Link to="/" style={{ fontSize: 13 }}>← Back to boards</Link>
      </div>

      <Toolbar
        title={title}
        color={color}
        setColor={setColor}
        size={size}
        setSize={setSize}
        presence={presence}
        saveStatus={saveStatus}
        isOwner={ownerId === user?._id}
        onShare={handleShare}
      />

      {loadError && <p className="error-text" style={{ padding: '8px 18px' }}>{loadError}</p>}

      <div className="canvas-wrap">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        />
      </div>
    </div>
  );
}
