import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 24 },
    passwordHash: { type: String, required: true },
    lastSeen: Date,
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
