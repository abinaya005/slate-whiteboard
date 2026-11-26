import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:4000';

// One socket per whiteboard session. Created fresh each time a board mounts
// so a stale/disconnected socket from a previous board can't leak events in.
export function createCanvasSocket() {
  const token = localStorage.getItem('token');
  return io(SOCKET_URL, {
    auth: { token },
    autoConnect: true,
  });
}
