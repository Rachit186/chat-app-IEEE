import jwt from 'jsonwebtoken';
import Room from './models/Room.js';
import Message from './models/Message.js';
import User from './models/User.js';

/**
 * Socket rooms used:
 *   room:<roomId>  – every socket of every member of that chat room
 *   user:<userId>  – every socket (tab/device) of one user
 *
 * Client -> server events: message:send, typing, messages:read
 * Server -> client events: message:new, typing, messages:read, room:updated,
 *                          presence:list, presence:update
 */
export function initSocket(io) {
  const online = new Map(); // userId -> Set<socketId>

  io.use((socket, next) => {
    try {
      socket.user = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET);
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', async (socket) => {
    const uid = socket.user.id;
    const inRoom = (roomId) => socket.rooms.has(`room:${roomId}`);

    // ---- presence ----
    const sockets = online.get(uid) ?? new Set();
    sockets.add(socket.id);
    online.set(uid, sockets);
    if (sockets.size === 1) socket.broadcast.emit('presence:update', { userId: uid, online: true });
    socket.emit('presence:list', [...online.keys()]);

    // ---- send a message ----
    socket.on('message:send', async ({ roomId, text = '', image = '' } = {}, ack) => {
      try {
        text = String(text).trim().slice(0, 2000);
        if (image && !/^\/uploads\/[\w.-]+$/.test(image)) throw new Error('Invalid image.');
        if (!text && !image) throw new Error('Type a message or attach an image.');
        if (!(await Room.exists({ _id: roomId, members: uid }))) throw new Error('You are not in this room.');

        const message = await Message.create({ room: roomId, sender: uid, text, image });
        await message.populate('sender', 'username');
        io.to(`room:${roomId}`).emit('message:new', message.toJSON());
        ack?.({ ok: true });
      } catch (e) {
        ack?.({ ok: false, error: e.message });
      }
    });

    // ---- typing indicator ----
    socket.on('typing', ({ roomId, isTyping } = {}) => {
      if (!inRoom(roomId)) return;
      socket.to(`room:${roomId}`).emit('typing', {
        roomId,
        userId: uid,
        username: socket.user.username,
        isTyping: !!isTyping,
      });
    });

    // ---- read receipts ----
    socket.on('messages:read', async ({ roomId } = {}) => {
      try {
        if (!inRoom(roomId)) return;
        const unread = await Message.find({
          room: roomId,
          sender: { $ne: uid },
          'readBy.user': { $ne: uid },
        })
          .select('_id')
          .lean();
        const messageIds = unread.map((m) => m._id);
        const at = new Date();
        if (messageIds.length) {
          await Message.updateMany({ _id: { $in: messageIds } }, { $push: { readBy: { user: uid, at } } });
        }
        // Also fires with an empty list so the reader's other tabs clear their unread badge
        io.to(`room:${roomId}`).emit('messages:read', { roomId, userId: uid, messageIds, at });
      } catch (e) {
        console.error('messages:read failed', e);
      }
    });

    socket.on('disconnect', async () => {
      const set = online.get(uid);
      set?.delete(socket.id);
      if (set && set.size === 0) {
        online.delete(uid);
        io.emit('presence:update', { userId: uid, online: false });
        User.findByIdAndUpdate(uid, { lastSeen: new Date() }).catch(() => {});
      }
    });

    // Join every room I'm a member of (handlers above are already registered)
    const rooms = await Room.find({ members: uid }).select('_id').lean();
    socket.join([`user:${uid}`, ...rooms.map((r) => `room:${r._id}`)]);
  });
}
