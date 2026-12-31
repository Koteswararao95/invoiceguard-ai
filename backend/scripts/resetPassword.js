require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const AuthSession = require('../models/AuthSession');
const User = require('../models/User');
const { ask, askHidden } = require('./prompts');

async function resetPassword() {
  const email = (await ask('Account email: ')).toLowerCase();
  const password = await askHidden('New password (minimum 12 characters): ');
  const confirmation = await askHidden('Confirm new password: ');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Enter a valid account email.');
  }
  if (password.length < 12 || password !== confirmation) {
    throw new Error('Passwords must match and be at least 12 characters long.');
  }

  await connectDB();
  const user = await User.findOne({ email });
  if (!user) throw new Error('No account exists with that email.');

  const passwordHash = await bcrypt.hash(password, 12);
  await User.updateOne({ _id: user._id }, { $set: { passwordHash } });
  await AuthSession.updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  console.log(`Password reset for ${email}. Sign in with the new password.`);
}

resetPassword()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });
