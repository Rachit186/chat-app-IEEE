import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Room from '../models/Room.js';
import { signToken, requireAuth } from '../middleware.js';

const router = Router();
const publicUser = (u) => ({ id: String(u._id), username: u.username });

router.post('/register', async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    if (username.length < 3 || username.length > 24)
      return res.status(400).json({ error: 'Username must be 3–24 characters.' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });

    if (await User.exists({ username }))
      return res.status(409).json({ error: 'That username is taken. Try another.' });

    const user = await User.create({ username, passwordHash: await bcrypt.hash(password, 10) });

    // Everyone starts in #general so there is someone to talk to
    await Room.findOneAndUpdate(
      { name: 'general' },
      { $addToSet: { members: user._id }, $setOnInsert: { createdBy: user._id } },
      { upsert: true }
    );

    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Could not create the account.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const user = await User.findOne({ username: String(req.body.username || '').trim() });
    const ok = user && (await bcrypt.compare(String(req.body.password || ''), user.passwordHash));
    if (!ok) return res.status(401).json({ error: 'Wrong username or password.' });
    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Could not log in.' });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(401).json({ error: 'Account not found.' });
  res.json({ user: publicUser(user) });
});

export default router;
