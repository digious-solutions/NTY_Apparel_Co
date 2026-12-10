import test from 'node:test';
import assert from 'node:assert/strict';
import router from './authRoutes.js';
import { pool } from '../db/index.js';

test('signup commits the user and queued sync together, or rolls both back', async () => {
  const originalExecute = pool.execute;
  const originalGetConnection = pool.getConnection;
  const signup = router.stack.find(layer => layer.route?.path === '/signup').route.stack[0].handle;

  try {
    for (const failQueue of [false, true]) {
      const actions = [];
      pool.execute = async () => [[]];
      pool.getConnection = async () => ({
        beginTransaction: async () => { actions.push('begin'); },
        execute: async (sql, params) => {
          if (sql.includes('INSERT INTO users')) {
            actions.push('user');
            return [{ insertId: 7 }];
          }
          assert.match(sql, /INSERT INTO klaviyo_signup_queue/);
          assert.deepEqual(params, [7]);
          actions.push('queue');
          if (failQueue) throw new Error('queue unavailable');
          return [{}];
        },
        commit: async () => { actions.push('commit'); },
        rollback: async () => { actions.push('rollback'); },
        release: () => { actions.push('release'); },
      });

      const res = {
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
      };
      await signup({ body: { name: 'Jane Doe', email: 'JANE@example.com', password: 'password' } }, res);
      assert.equal(res.statusCode, failQueue ? 500 : 201);
      assert.deepEqual(actions, ['begin', 'user', 'queue', failQueue ? 'rollback' : 'commit', 'release']);
      if (!failQueue) assert.equal(res.body.data.user.email, 'jane@example.com');
    }
  } finally {
    pool.execute = originalExecute;
    pool.getConnection = originalGetConnection;
  }
});
