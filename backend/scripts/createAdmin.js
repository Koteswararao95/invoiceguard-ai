require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const User = require('../models/User');
const { ask, askHidden } = require('./prompts');

async function createAdmin() {
  const displayName = await ask('Administrator name: ');
  const email = (await ask('Administrator email: ')).toLowerCase();
  const password = await askHidden('Password (minimum 12 characters): ');
  const confirmation = await askHidden('Confirm password: ');

  if (!displayName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('A name and valid email address are required.');
  }
  if (password.length < 12 || password !== confirmation) {
    throw new Error('Passwords must match and be at least 12 characters long.');
  }

  await connectDB();
  if (await User.exists({ role: 'admin' })) {
    throw new Error('An administrator already exists. Sign in and create additional accounts through the admin-only API.');
  }

  await User.create({
    displayName,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role: 'admin'
  });
  console.log(`Administrator account created for ${email}.`);
}

createAdmin()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });
