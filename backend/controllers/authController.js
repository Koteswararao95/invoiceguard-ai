const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const AuthSession = require('../models/AuthSession');
const User = require('../models/User');
const { getJwtSecret } = require('../middleware/auth');

const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;

function publicUser(user) {
  return {
    id: user._id.toString(),
    displayName: user.displayName,
    email: user.email,
    role: user.role
  };
}

exports.login = async (req, res, next) => {
  try {
    const body = req.body || {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const user = await User.findOne({ email, active: true }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const tokenId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
    await AuthSession.create({ user: user._id, tokenId, expiresAt });
    const token = jwt.sign({ sub: user._id.toString(), sid: tokenId }, getJwtSecret(), {
      expiresIn: Math.floor(SESSION_DURATION_MS / 1000),
      issuer: 'invoiceguard-api',
      audience: 'invoiceguard-web'
    });

    res.json({ success: true, data: { token, user: publicUser(user) } });
  } catch (error) {
    next(error);
  }
};

exports.currentUser = (req, res) => {
  res.json({ success: true, data: publicUser(req.authUser) });
};

exports.logout = async (req, res, next) => {
  try {
    req.authSession.revokedAt = new Date();
    await req.authSession.save();
    res.json({ success: true, message: 'Signed out successfully.' });
  } catch (error) {
    next(error);
  }
};

exports.createUser = async (req, res, next) => {
  try {
    const { displayName, email, password, role = 'clerk' } = req.body || {};
    if (typeof displayName !== 'string' || !displayName.trim() ||
        typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== 'string' || password.length < 12 ||
        !['admin', 'clerk'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Provide a name, valid email, password of at least 12 characters, and a valid role.'
      });
    }

    const user = await User.create({
      displayName: displayName.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: await bcrypt.hash(password, 12),
      role
    });
    res.status(201).json({ success: true, data: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'An account with that email already exists.' });
    }
    next(error);
  }
};
