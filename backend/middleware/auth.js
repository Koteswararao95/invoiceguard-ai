const jwt = require('jsonwebtoken');
const AuthSession = require('../models/AuthSession');
const User = require('../models/User');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }
  return secret;
}

async function authenticate(req, res, next) {
  const match = req.get('authorization')?.match(/^Bearer\s+(.+)$/i);
  if (!match) return res.status(401).json({ success: false, message: 'Authentication required.' });

  let claims;
  try {
    claims = jwt.verify(match[1], getJwtSecret(), {
      issuer: 'invoiceguard-api',
      audience: 'invoiceguard-web'
    });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.NotBeforeError) {
      return res.status(401).json({ success: false, message: 'Session is invalid or expired. Please sign in again.' });
    }
    return next(error);
  }

  if (typeof claims === 'string' || typeof claims.sub !== 'string' || typeof claims.sid !== 'string') {
    return res.status(401).json({ success: false, message: 'Session is invalid or expired. Please sign in again.' });
  }

  try {
    const session = await AuthSession.findOne({
      tokenId: claims.sid,
      user: claims.sub,
      revokedAt: null,
      expiresAt: { $gt: new Date() }
    });
    if (!session) return res.status(401).json({ success: false, message: 'Session is invalid or expired. Please sign in again.' });

    const user = await User.findOne({ _id: claims.sub, active: true });
    if (!user) return res.status(401).json({ success: false, message: 'Account is unavailable.' });

    req.authUser = user;
    req.authSession = session;
    return next();
  } catch (error) {
    return next(error);
  }
}

function requireRole(...roles) {
  const allowedRoles = new Set(roles.flat());
  return (req, res, next) => {
    if (!allowedRoles.has(req.authUser?.role)) {
      return res.status(403).json({ success: false, message: 'Your account is not authorized for this action.' });
    }
    return next();
  };
}

module.exports = { authenticate, requireRole, getJwtSecret };
