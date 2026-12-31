const bcrypt = require('bcryptjs');
const request = require('supertest');

const mockUsers = new Map();
const mockSessions = new Map();
let nextUserId = 1;
const previousJwtSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = 'test-jwt-secret-with-at-least-32-characters';

jest.doMock('../models/User', () => ({
  findOne: (filter) => {
    const user = [...mockUsers.values()].find((candidate) =>
      (!filter.email || candidate.email === filter.email) &&
      (!filter._id || candidate._id === String(filter._id)) &&
      (!Object.prototype.hasOwnProperty.call(filter, 'active') || candidate.active === filter.active)
    );
    const query = Promise.resolve(user || null);
    query.select = () => query;
    return query;
  },
  create: async (attributes) => {
    if (mockUsers.has(attributes.email)) {
      throw Object.assign(new Error('Duplicate email'), { code: 11000 });
    }
    const user = { _id: String(nextUserId++), active: true, ...attributes };
    mockUsers.set(user.email, user);
    return user;
  }
}));

jest.doMock('../models/AuthSession', () => ({
  create: async (attributes) => {
    const session = {
      revokedAt: null,
      ...attributes,
      save: async function save() {
        mockSessions.set(this.tokenId, this);
      }
    };
    mockSessions.set(session.tokenId, session);
    return session;
  },
  findOne: async (filter) => {
    const session = mockSessions.get(filter.tokenId);
    if (!session ||
        session.user !== filter.user ||
        session.revokedAt !== filter.revokedAt ||
        session.expiresAt <= filter.expiresAt.$gt) {
      return null;
    }
    return session;
  }
}));

const app = require('../server');

afterEach(() => {
  mockUsers.clear();
  mockSessions.clear();
  nextUserId = 1;
});

afterAll(() => {
  if (previousJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousJwtSecret;
  jest.dontMock('../models/User');
  jest.dontMock('../models/AuthSession');
});

async function createAdmin() {
  mockUsers.set('admin@example.test', {
    _id: 'admin-id',
    displayName: 'Invoice Admin',
    email: 'admin@example.test',
    passwordHash: await bcrypt.hash('correct horse battery staple', 4),
    role: 'admin',
    active: true
  });
}

test('login, logout revokes session, and login again grants access', async () => {
  await createAdmin();
  await request(app).get('/api/invoices').expect(401);
  await request(app).get('/api/dashboard/stats').expect(401);
  await request(app).get('/api/payments').expect(401);
  await request(app).get('/api/invoices/507f1f77bcf86cd799439011').expect(401);
  await request(app).post('/api/invoices/upload').expect(401);

  const firstLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'ADMIN@example.test', password: 'correct horse battery staple' })
    .expect(200);
  const firstToken = firstLogin.body.data.token;
  expect(firstLogin.body.data.user).toMatchObject({
    displayName: 'Invoice Admin',
    email: 'admin@example.test',
    role: 'admin'
  });

  await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${firstToken}`)
    .expect(200);

  await request(app)
    .post('/api/auth/logout')
    .set('Authorization', `Bearer ${firstToken}`)
    .expect(200);

  await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${firstToken}`)
    .expect(401);

  const secondLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@example.test', password: 'correct horse battery staple' })
    .expect(200);
  expect(secondLogin.body.data.token).not.toBe(firstToken);

  await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${secondLogin.body.data.token}`)
    .expect(200);
});

test('only administrators can provision accounts', async () => {
  await createAdmin();
  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@example.test', password: 'correct horse battery staple' })
    .expect(200);

  await request(app)
    .post('/api/auth/users')
    .set('Authorization', `Bearer ${login.body.data.token}`)
    .send({
      displayName: 'Accounts Clerk',
      email: 'clerk@example.test',
      password: 'another correct horse',
      role: 'clerk'
    })
    .expect(201);

  const clerkLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'clerk@example.test', password: 'another correct horse' })
    .expect(200);
  expect(clerkLogin.body.data.user.role).toBe('clerk');

  await request(app)
    .post('/api/auth/users')
    .set('Authorization', `Bearer ${clerkLogin.body.data.token}`)
    .send({
      displayName: 'Another Clerk',
      email: 'other@example.test',
      password: 'another correct horse'
    })
    .expect(403);
});
