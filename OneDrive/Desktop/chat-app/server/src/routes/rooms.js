import { Router } from 'express';
import Room from '../models/Room.js';
import Message from '../models/Message.js';
import { requireAuth } from '../middleware.js';

const router = Router();
router.use(requireAuth);

const PAGE_SIZE = 40;

// Rooms I belong to, with unread count + last message
router.get('/', async (req, res) => {
  const me = req.user.id;
  const rooms = await Room.find({ members: me }).populate('members', 'username').lean();
  const result = await Promise.all(
    rooms.map(async (room) => {
      const [unread, lastMessage] = await Promise.all([
        Message.countDocuments({ room: room._id, sender: { $ne: me }, 'readBy.user': { $ne: me } }),
        Message.findOne({ room: room._id }).sort({ createdAt: -1 }).populate('sender', 'username').lean(),
      ]);
      return { ...room, unread, lastMessage };
    })
  );
  res.json(result);
});

// Rooms I could join
router.get('/discover', async (req, res) => {
  const rooms = await Room.find({ members: { $ne: req.user.id } }).select('name members').lean();
  res.json(rooms.map((r) => ({ _id: r._id, name: r.name, memberCount: r.members.length })));
});

router.post('/', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim().toLowerCase().replace(/\s+/g, '-');
    if (!name || name.length > 40) return res.status(400).json({ error: 'Room name must be 1–40 characters.' });
    if (await Room.exists({ name })) return res.status(409).json({ error: 'A room with that name already exists.' });

    const room = await Room.create({ name, members: [req.user.id], createdBy: req.user.id });
    req.app.get('io').in(`user:${req.user.id}`).socketsJoin(`room:${room._id}`);
    res.status(201).json(await Room.findById(room._id).populate('members', 'username').lean());
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Could not create the room.' });
  }
});

router.post('/:id/join', async (req, res) => {
  try {
    const room = await Room.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { members: req.user.id } },
      { new: true }
    )
      .populate('members', 'username')
      .lean();
    if (!room) return res.status(404).json({ error: 'Room not found.' });

    const io = req.app.get('io');
    io.in(`user:${req.user.id}`).socketsJoin(`room:${room._id}`);
    io.to(`room:${room._id}`).emit('room:updated', { _id: room._id, members: room.members });
    res.json(room);
  } catch {
    res.status(400).json({ error: 'Could not join that room.' });
  }
});

// Message history, newest page first (pass ?before=<ISO date> to page backwards)
router.get('/:id/messages', async (req, res) => {
  try {
    if (!(await Room.exists({ _id: req.params.id, members: req.user.id })))
      return res.status(403).json({ error: 'You are not a member of this room.' });

    const filter = { room: req.params.id };
    if (req.query.before) filter.createdAt = { $lt: new Date(req.query.before) };

    const messages = await Message.find(filter)
      .sort({ createdAt: -1 })
      .limit(PAGE_SIZE)
      .populate('sender', 'username')
      .lean();
    res.json(messages.reverse());
  } catch {
    res.status(400).json({ error: 'Could not load messages.' });
  }
});

export default router;
