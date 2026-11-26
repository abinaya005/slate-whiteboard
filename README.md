# Slate — Real-Time Collaborative Whiteboard

A full-stack whiteboard app: multiple users draw on the same canvas and see
each other's strokes live. Built with React, Node/Express, Socket.io, MongoDB,
and JWT auth.

## Stack

- **Frontend:** React (Vite), React Router, Socket.io-client, Axios
- **Backend:** Node.js, Express, Socket.io, Mongoose (MongoDB), JWT, bcrypt
- **Real-time:** Socket.io rooms (one room per canvas), throttled draw events, debounced persistence

## Project structure

```
whiteboard-app/
├── backend/
│   ├── src/
│   │   ├── config/db.js          # Mongo connection
│   │   ├── middleware/auth.js    # JWT verification (server-side gate)
│   │   ├── middleware/validate.js
│   │   ├── models/User.js        # bcrypt password hashing
│   │   ├── models/Canvas.js      # owner/collaborators/strokes + authz helpers
│   │   ├── routes/authRoutes.js  # register/login
│   │   ├── routes/canvasRoutes.js # CRUD + share, all authz-checked
│   │   ├── sockets/canvasSocket.js # rooms, throttled broadcast, debounced save
│   │   └── server.js
│   └── package.json
└── frontend/
    ├── src/
    │   ├── api.js                # axios + JWT header + 401 handling
    │   ├── socket.js             # authenticated socket factory
    │   ├── context/AuthContext.jsx
    │   ├── pages/{Login,Register,Dashboard,Whiteboard}.jsx
    │   └── components/{Toolbar,ProtectedRoute}.jsx
    └── package.json
```

## Running it locally

**Prerequisites:** Node 18+, a MongoDB instance (local or Atlas).

```bash
# Backend
cd backend
cp .env.example .env      # then fill in MONGO_URI and JWT_SECRET
npm install
npm run dev                # http://localhost:4000

# Frontend, in a second terminal
cd frontend
npm install
npm run dev                # http://localhost:5173
```

Open two browser windows (or one normal + one incognito, since they need
different logins) at `http://localhost:5173`, register two accounts, have one
user create a board and share it with the other's username, then open the
same board in both windows and draw.

## How the real-time layer works

1. Each canvas is a **Socket.io room**, named by its Mongo `_id`.
2. On opening a board, the client fetches saved state via `GET /api/canvases/:id`
   **first**, renders it, and only then joins the socket room — so it can't
   miss the base state or double-render an event that arrived mid-fetch.
3. Draw events are **throttled client-side** (batched every 50ms) instead of
   emitted per mouse-move, then broadcast via `socket.to(room)` to everyone
   *except* the sender.
4. The server **debounces persistence** — it buffers incoming strokes per
   canvas and writes them to MongoDB ~2s after the last stroke, rather than
   hitting the DB on every event.
5. On reconnect, the client treats it exactly like a fresh join: re-fetch
   state, then rejoin the room.

Deliberately **not** implemented, since it's out of scope for this project's
size (see the `realtime-collaboration` skill for the reasoning): operational
transforms / CRDTs for conflict resolution (last-write-wins per stroke is
used instead), and multi-server scaling via a Redis adapter.

## Security notes (per the three-perspective checklist)

- **Auth is enforced server-side** on every protected REST route (`requireAuth`
  middleware) and again at the Socket.io handshake (`io.use`) — a client
  header/token is never trusted without verification.
- **Authorization** is checked per-resource: `Canvas.isAccessibleBy` /
  `isOwnedBy` gate REST routes *and* the socket `join-canvas` handler, so
  knowing a canvas ID isn't enough to view or edit it.
- Passwords are hashed with bcrypt (never stored or returned in plaintext);
  `toJSON` on the User model strips the hash from every API response.
- Auth endpoints are rate-limited to slow down brute-force/credential-stuffing.
- Login/register return the same generic error for "no such user" and "wrong
  password" to avoid account enumeration.
- Input is validated server-side on every write route — client-side checks
  exist only for fast UX feedback, never as the actual gate.

## Known limitations (fresher-scope, called out on purpose)

- Presence list only reflects join/leave events after you're connected — it
  doesn't fetch the full list of already-connected users on join. Fine for a
  portfolio project; would need small server-side room bookkeeping to fix.
- No undo/redo.
- No image export.
- Single-server only (no Redis adapter for horizontal scaling).

These are good, honest answers if an interviewer asks "what would you add
with more time" — they show you know the tradeoffs you made.
