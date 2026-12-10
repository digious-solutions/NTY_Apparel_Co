import test from 'node:test';
import assert from 'node:assert/strict';
import {
  syncKlaviyoProfile, processKlaviyoSignupQueue, enqueueKlaviyoApplication,
  syncKlaviyoApplication, processKlaviyoApplicationQueue,
} from './klaviyoService.js';

test('imports signup details and adds the resulting profile to the configured list', async () => {
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ data: { id: 'profile-1' } }) };
  };
  await syncKlaviyoProfile(
    { id: 42, name: 'Jane Mary Doe', email: 'jane@example.com' },
    { apiKey: 'key', listId: 'list-1', request }
  );
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://a.klaviyo.com/api/profile-import');
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    data: {
      type: 'profile',
      attributes: {
        email: 'jane@example.com',
        first_name: 'Jane',
        last_name: 'Mary Doe',
        properties: { nty_full_name: 'Jane Mary Doe', nty_user_id: 42 },
      },
    },
  });
  assert.equal(calls[0].options.headers.revision, '2026-10-15');
  assert.equal(calls[1].url, 'https://a.klaviyo.com/api/lists/list-1/relationships/profiles');
  assert.deepEqual(JSON.parse(calls[1].options.body), { data: [{ type: 'profile', id: 'profile-1' }] });
});

test('does not add to a list if profile import fails or returns no ID', async () => {
  for (const response of [
    { ok: false, status: 429 },
    { ok: true, json: async () => ({ data: {} }) },
  ]) {
    let calls = 0;
    await assert.rejects(syncKlaviyoProfile(
      { id: 1, name: 'Jane', email: 'jane@example.com' },
      { apiKey: 'key', listId: 'list', request: async () => { calls += 1; return response; } }
    ));
    assert.equal(calls, 1);
  }
});

test('reports list-add failures for retry', async () => {
  let calls = 0;
  await assert.rejects(syncKlaviyoProfile(
    { id: 1, name: 'Jane', email: 'jane@example.com' },
    {
      apiKey: 'key',
      listId: 'list',
      request: async () => {
        calls += 1;
        return calls === 1
          ? { ok: true, json: async () => ({ data: { id: 'profile-1' } }) }
          : { ok: false, status: 503 };
      },
    }
  ), /list add failed \(HTTP 503\)/);
});

test('retains failed jobs for retry and removes successfully synced jobs', async () => {
  for (const fail of [true, false]) {
    const calls = [];
    const database = {
      execute: async (sql, params) => {
        calls.push({ sql, params });
        if (sql.startsWith('UPDATE klaviyo_signup_queue') && sql.includes('SET lease_token = ?')) {
          return [{ affectedRows: calls.filter(call => call.sql.includes('SET lease_token = ?')).length === 1 ? 1 : 0 }];
        }
        if (sql.includes('SELECT u.id')) return [[{ id: 1, name: 'Jane', email: 'jane@example.com', attempts: 2 }]];
        return [{ affectedRows: 1 }];
      },
    };
    const sync = async () => { if (fail) throw new Error('test failure'); };
    await processKlaviyoSignupQueue(database, sync);
    const outcome = calls.find(call => call.sql.includes('attempts = attempts + 1') || call.sql.startsWith('DELETE FROM'));
    assert.ok(outcome);
    assert.equal(outcome.sql.startsWith('DELETE FROM'), !fail);
    if (fail) assert.equal(outcome.params[0], 4);
  }
});

test('queues Both applications for both lifts with the original weight', async () => {
  const calls = [];
  const connection = { execute: async (_sql, params) => { calls.push(params); } };
  await enqueueKlaviyoApplication(connection, {
    id: 12, full_name: 'Jane Doe', email: 'jane@example.com', lift_type: 'Both', weight_tier: 315,
  }, 'approved');
  assert.deepEqual(calls, [
    [12, 'Bench Press', 'approved', 'Jane Doe', 'jane@example.com', 315],
    [12, 'Deadlift', 'approved', 'Jane Doe', 'jane@example.com', 315],
  ]);
  await assert.rejects(enqueueKlaviyoApplication(connection, { lift_type: 'Squat' }, 'received'));
});

test('adds application profile to its list and sends an idempotent event with lbs', async () => {
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return { ok: true, json: async () => ({ data: { id: 'profile-1' } }) };
  };
  const job = {
    application_id: 12, full_name: 'Jane Doe', email: 'jane@example.com',
    lift_type: 'Deadlift', event_type: 'received', weight_tier: 405,
  };
  await syncKlaviyoApplication(job, { apiKey: 'key', listId: 'deadlift-list', request });
  assert.equal(calls[1].url, 'https://a.klaviyo.com/api/lists/deadlift-list/relationships/profiles');
  assert.equal(calls[2].url, 'https://a.klaviyo.com/api/events');
  assert.deepEqual(calls[2].body.data.attributes, {
    unique_id: 'nty-application-12-Deadlift-received',
    properties: { application_id: 12, lift_type: 'Deadlift', status: 'received', weight_lbs: 405, full_name: 'Jane Doe' },
    metric: { data: { type: 'metric', attributes: { name: 'NTY Deadlift Application received' } } },
    profile: { data: { type: 'profile', attributes: { email: 'jane@example.com' } } },
  });
});

test('maps each application event to its own list and retries failures', async () => {
  const names = ['BENCH', 'DEADLIFT'];
  const events = ['received', 'approved', 'rejected'];
  for (const lift of names) {
    for (const event of events) {
      const envName = `KLAVIYO_${lift}_${event.toUpperCase()}_LIST_ID`;
      const previous = process.env[envName];
      process.env[envName] = `list-${lift}-${event}`;
      const calls = [];
      let claimed = false;
      const database = { execute: async (sql, params) => {
        calls.push({ sql, params });
        if (sql.startsWith('SELECT q.id')) return [claimed ? [] : [{ id: 8 }]];
        if (sql.includes('SET lease_token = ?')) {
          if (claimed) return [{ affectedRows: 0 }];
          claimed = true;
          return [{ affectedRows: 1 }];
        }
        if (sql.startsWith('SELECT *')) return [[{
          id: 8, attempts: 2, lift_type: lift === 'BENCH' ? 'Bench Press' : 'Deadlift', event_type: event,
        }]];
        return [{ affectedRows: 1 }];
      } };
      try {
        await processKlaviyoApplicationQueue(database, async (_job, options) => {
          assert.equal(options.listId, `list-${lift}-${event}`);
          throw new Error('test failure');
        });
        const retry = calls.find(call => call.sql.includes('attempts = attempts + 1'));
        assert.ok(retry);
        assert.equal(retry.params[0], 4);
      } finally {
        if (previous === undefined) delete process.env[envName];
        else process.env[envName] = previous;
      }
    }
  }
});
