# Harbor – Real-Time Chat App (MERN + Socket.io)

Rooms, live messages, typing + online indicators, unread counts, image sharing and read receipts.

## Run it

Prerequisites: Node 18+ and MongoDB running locally (or a MongoDB Atlas URI).

```bash
# 1. API + WebSocket server  (http://localhost:5000)
cd server
cp .env.example .env        # set MONGO_URI and a long random JWT_SECRET
npm install
npm run dev

# 2. React client             (http://localhost:5173)
cd ../client
npm install
npm run dev
```

Open the client in two different browsers (or one normal + one private window), register two users, and chat.
Every new account is added to `#general` automatically.

## Feature → where it lives

| Feature | Server | Client |
|---|---|---|
| Login / register (JWT, bcrypt) | `routes/auth.js`, `middleware.js` | `Login.jsx`, `App.jsx` |
| Rooms (create, find, join) | `routes/rooms.js`, `models/Room.js` | `Sidebar.jsx` |
| Message history (paginated, stored in MongoDB) | `GET /api/rooms/:id/messages`, `models/Message.js` | `Chat.jsx` → `loadOlder` |
| Live messaging | `socket.js` → `message:send` / `message:new` | `Chat.jsx` |
| Typing indicator | `socket.js` → `typing` | `ChatWindow.jsx` (debounced 1.5 s) |
| Online indicator | `socket.js` → `presence:list` / `presence:update` (multi-tab aware) | `Avatar.jsx` dots |
| Unread counts | counted per room on load; `+1` live when the room isn't open | `Sidebar.jsx` badge |
| Read receipts | `readBy[]` on each message; `messages:read` event | ✓ sent, ✓✓ seen, blue when everyone has seen it |
| Image sharing | `routes/upload.js` (multer, 5 MB, jpg/png/gif/webp) | 📎 button in `ChatWindow.jsx` |

## Socket events

| Event | Direction | Payload |
|---|---|---|
| `message:send` | client → server | `{ roomId, text, image }` (+ ack `{ ok, error }`) |
| `message:new` | server → room | populated message |
| `typing` | both | `{ roomId, isTyping }` / `{ roomId, userId, username, isTyping }` |
| `messages:read` | both | `{ roomId }` / `{ roomId, userId, messageIds, at }` |
| `presence:list`, `presence:update` | server → client | online user ids |
| `room:updated` | server → room | `{ _id, members }` when someone joins |

## Ideas for next steps

Private/direct-message rooms, message delete/edit, emoji reactions, S3/Cloudinary instead of local `uploads/`, rate limiting, and tests with `supertest` + `socket.io-client`.
