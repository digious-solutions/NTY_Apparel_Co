import test from 'node:test';
import assert from 'node:assert/strict';
import router from './benchClubRoutes.js';
import { pool } from '../db/index.js';

const handler = path => router.stack.find(layer => layer.route?.path === path).route.stack.at(-1).handle;
const response = () => ({
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});
const application = {
  id: 17, user_id: 3, full_name: 'Jane Doe', email: 'jane@example.com',
  lift_type: 'Bench Press', weight_tier: 315,
};

test('application submission commits the received job with its persisted tier', async () => {
  const original = pool.getConnection;
  const actions = [];
  pool.getConnection = async () => ({
    beginTransaction: async () => actions.push('begin'),
    commit: async () => actions.push('commit'),
    rollback: async () => actions.push('rollback'),
    release: () => actions.push('release'),
    execute: async (sql, params) => {
      if (sql.includes('FROM users')) return [[{ id: 3, name: application.full_name, email: application.email }]];
      if (sql.includes('SELECT id, status')) return [[]];
      if (sql.includes('INSERT INTO bench_club_applications')) return [{ insertId: 17 }];
      if (sql.includes('INSERT INTO klaviyo_application_queue')) {
        actions.push(params);
        return [{}];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  });
  try {
    const res = response();
    await handler('/apply')({
      user: { id: 3 },
      body: {
        socialHandle: 'jane', lift: 'Bench Press', weightTier: 315, videoUrl: 'https://example.test/video',
        country: 'US', ageGroup: '18+', mediaPermission: false, consentConfirmed: true,
      },
    }, res);
    assert.equal(res.statusCode, 201);
    assert.deepEqual(actions, ['begin', [17, 'Bench Press', 'received', 'Jane Doe', 'jane@example.com', 315], 'commit', 'release']);
  } finally {
    pool.getConnection = original;
  }
});

test('all approval paths and rejection queue their status in the transaction', async () => {
  const original = pool.getConnection;
  try {
    for (const mode of ['duplicate', 'upgrade', 'new', 'reject', 'queue-fails']) {
      const actions = [];
      pool.getConnection = async () => ({
        beginTransaction: async () => actions.push('begin'),
        commit: async () => actions.push('commit'),
        rollback: async () => actions.push('rollback'),
        release: () => actions.push('release'),
        execute: async (sql, params) => {
          if (sql.includes('FROM bench_club_applications') && sql.includes('FOR UPDATE')) return [[application]];
          if (sql.includes('SELECT id FROM bench_club_members')) return [[]];
          if (sql.includes('SELECT id, weight_tier, member_number')) {
            return [mode === 'duplicate' ? [{ id: 1, weight_tier: 315, member_number: 2 }] : []];
          }
          if (sql.includes('SELECT id, user_id, weight_tier')) {
            return [mode === 'upgrade' ? [{ id: 1, user_id: 3, weight_tier: 225, member_number: 2 }] : []];
          }
          if (sql.includes('SELECT MAX(member_number)')) return [[{ max_num: 2 }]];
          if (sql.includes('SELECT * FROM bench_club_members')) return [[{ member_number: 3 }]];
          if (sql.includes('INSERT INTO klaviyo_application_queue')) {
            actions.push(params);
            if (mode === 'queue-fails') throw new Error('queue unavailable');
          }
          return [{ affectedRows: 1 }];
        },
      });
      const res = response();
      await handler(`/applications/:id/${mode === 'reject' ? 'reject' : 'approve'}`)({ params: { id: '17' } }, res);
      assert.equal(res.statusCode || 200, mode === 'queue-fails' ? 500 : 200);
      assert.deepEqual(actions, [
        'begin',
        [17, 'Bench Press', mode === 'reject' ? 'rejected' : 'approved', 'Jane Doe', 'jane@example.com', 315],
        mode === 'queue-fails' ? 'rollback' : 'commit',
        'release',
      ]);
    }
  } finally {
    pool.getConnection = original;
  }
});
