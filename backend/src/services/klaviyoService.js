import { randomUUID } from 'node:crypto';
import fetch from 'node-fetch';
import { pool } from '../db/index.js';

const API_URL = 'https://a.klaviyo.com/api';
const REVISION = '2026-10-15';

async function klaviyoPost(path, body, { apiKey, request = fetch }, readJson = false) {
  if (!apiKey) throw new Error('KLAVIYO_PRIVATE_API_KEY must be configured');
  const headers = {
    Authorization: `Klaviyo-API-Key ${apiKey}`,
    accept: 'application/vnd.api+json',
    'content-type': 'application/vnd.api+json',
    revision: REVISION,
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await request(`${API_URL}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      const operation = path === '/profile-import' ? 'profile import' : path === '/events' ? 'event creation' : 'list add';
      throw new Error(`Klaviyo ${operation} failed (HTTP ${response.status})`);
    }
    return readJson ? await response.json() : undefined;
  } finally {
    clearTimeout(timeout);
  }
}

export async function syncKlaviyoProfile(user, options) {
  const { listId } = options;
  if (!listId) throw new Error('Klaviyo list ID must be configured');
  const [firstName, ...lastName] = user.name.trim().split(/\s+/);

  const profile = await klaviyoPost('/profile-import', {
    data: {
      type: 'profile',
      attributes: {
        email: user.email,
        first_name: firstName,
        ...(lastName.length ? { last_name: lastName.join(' ') } : {}),
        properties: { nty_full_name: user.name, ...(user.id != null ? { nty_user_id: user.id } : {}) },
      },
    },
  }, options, true);
  if (!profile.data?.id) {
    throw new Error('Klaviyo profile import returned no profile ID');
  }
  await klaviyoPost(`/lists/${encodeURIComponent(listId)}/relationships/profiles`, {
    data: [{ type: 'profile', id: profile.data.id }],
  }, options);
}

const applicationLists = {
  'Bench Press': {
    received: 'KLAVIYO_BENCH_RECEIVED_LIST_ID',
    approved: 'KLAVIYO_BENCH_APPROVED_LIST_ID',
    rejected: 'KLAVIYO_BENCH_REJECTED_LIST_ID',
  },
  Deadlift: {
    received: 'KLAVIYO_DEADLIFT_RECEIVED_LIST_ID',
    approved: 'KLAVIYO_DEADLIFT_APPROVED_LIST_ID',
    rejected: 'KLAVIYO_DEADLIFT_REJECTED_LIST_ID',
  },
};

export async function enqueueKlaviyoApplication(connection, application, eventType) {
  const normalizedLift = application.lift_type?.trim().toLowerCase();
  const lifts = normalizedLift === 'both' ? ['Bench Press', 'Deadlift']
    : normalizedLift === 'bench press' ? ['Bench Press']
      : normalizedLift === 'deadlift' ? ['Deadlift'] : [application.lift_type];
  for (const lift of lifts) {
    if (!applicationLists[lift]?.[eventType]) {
      throw new Error(`Unsupported application lift or event: ${lift}, ${eventType}`);
    }
    await connection.execute(
      `INSERT INTO klaviyo_application_queue
       (application_id, lift_type, event_type, full_name, email, weight_tier)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [application.id, lift, eventType, application.full_name, application.email, application.weight_tier]
    );
  }
}

export async function syncKlaviyoApplication(job, { apiKey, listId, request = fetch }) {
  if (!listId) throw new Error(`${applicationLists[job.lift_type]?.[job.event_type] || 'Klaviyo list ID'} must be configured`);
  const options = { apiKey, listId, request };
  await syncKlaviyoProfile({ name: job.full_name, email: job.email }, options);
  await klaviyoPost('/events', {
    data: {
      type: 'event',
      attributes: {
        unique_id: `nty-application-${job.application_id}-${job.lift_type}-${job.event_type}`,
        properties: {
          application_id: job.application_id,
          lift_type: job.lift_type,
          status: job.event_type,
          weight_lbs: job.weight_tier,
          full_name: job.full_name,
        },
        metric: { data: { type: 'metric', attributes: { name: `NTY ${job.lift_type} Application ${job.event_type}` } } },
        profile: { data: { type: 'profile', attributes: { email: job.email } } },
      },
    },
  }, options);
}

export async function processKlaviyoApplicationQueue(database = pool, syncApplication = syncKlaviyoApplication) {
  for (let i = 0; i < 20; i += 1) {
    const lease = randomUUID();
    const [due] = await database.execute(
      `SELECT q.id FROM klaviyo_application_queue q
       WHERE q.next_attempt_at <= NOW()
         AND NOT EXISTS (
           SELECT 1 FROM klaviyo_application_queue earlier
           WHERE earlier.application_id = q.application_id
             AND earlier.lift_type = q.lift_type AND earlier.id < q.id
         )
       ORDER BY q.next_attempt_at, q.id LIMIT 1`
    );
    if (!due.length) return;
    const [claimed] = await database.execute(
      `UPDATE klaviyo_application_queue
       SET lease_token = ?, next_attempt_at = DATE_ADD(NOW(), INTERVAL 5 MINUTE)
       WHERE id = ? AND next_attempt_at <= NOW()`,
      [lease, due[0].id]
    );
    if (!claimed.affectedRows) continue;
    const [rows] = await database.execute('SELECT * FROM klaviyo_application_queue WHERE lease_token = ?', [lease]);
    if (!rows.length) throw new Error('Claimed Klaviyo application queue item could not be found');
    const job = rows[0];
    try {
      const envName = applicationLists[job.lift_type]?.[job.event_type];
      if (!envName) throw new Error(`Unsupported application lift or event: ${job.lift_type}, ${job.event_type}`);
      await syncApplication(job, { apiKey: process.env.KLAVIYO_PRIVATE_API_KEY, listId: process.env[envName] });
      await database.execute('DELETE FROM klaviyo_application_queue WHERE id = ? AND lease_token = ?', [job.id, lease]);
    } catch (error) {
      console.error(`Klaviyo application sync failed for queue item ${job.id}:`, error.message);
      const delayMinutes = Math.min(60, 2 ** Math.min(job.attempts, 6));
      await database.execute(
        `UPDATE klaviyo_application_queue
         SET attempts = attempts + 1, lease_token = NULL,
             next_attempt_at = DATE_ADD(NOW(), INTERVAL ? MINUTE)
         WHERE id = ? AND lease_token = ?`,
        [delayMinutes, job.id, lease]
      );
    }
  }
}

export async function processKlaviyoSignupQueue(database = pool, syncProfile = syncKlaviyoProfile) {
  for (let i = 0; i < 20; i += 1) {
    const lease = randomUUID();
    const [claimed] = await database.execute(
      `UPDATE klaviyo_signup_queue
       SET lease_token = ?, next_attempt_at = DATE_ADD(NOW(), INTERVAL 5 MINUTE)
       WHERE next_attempt_at <= NOW()
       ORDER BY next_attempt_at LIMIT 1`,
      [lease]
    );
    if (!claimed.affectedRows) return;

    const [rows] = await database.execute(
      `SELECT u.id, u.name, u.email, q.attempts
       FROM klaviyo_signup_queue q JOIN users u ON u.id = q.user_id
       WHERE q.lease_token = ?`,
      [lease]
    );
    if (!rows.length) {
      throw new Error('Claimed Klaviyo signup queue item could not be found');
    }

    const user = rows[0];
    try {
      await syncProfile(user, {
        apiKey: process.env.KLAVIYO_PRIVATE_API_KEY,
        listId: process.env.KLAVIYO_SIGNUP_LIST_ID,
      });
      await database.execute('DELETE FROM klaviyo_signup_queue WHERE user_id = ? AND lease_token = ?', [user.id, lease]);
    } catch (error) {
      console.error(`Klaviyo signup sync failed for user ${user.id}:`, error.message);
      const delayMinutes = Math.min(60, 2 ** Math.min(user.attempts, 6));
      await database.execute(
        `UPDATE klaviyo_signup_queue
         SET attempts = attempts + 1, lease_token = NULL,
             next_attempt_at = DATE_ADD(NOW(), INTERVAL ? MINUTE)
         WHERE user_id = ? AND lease_token = ?`,
        [delayMinutes, user.id, lease]
      );
    }
  }
}

export function startKlaviyoSignupQueue() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await processKlaviyoSignupQueue();
    } catch (error) {
      console.error('Klaviyo signup queue processing failed:', error);
    }
    try {
      await processKlaviyoApplicationQueue();
    } catch (error) {
      console.error('Klaviyo application queue processing failed:', error);
    } finally {
      running = false;
    }
  };
  void run();
  setInterval(run, 10000);
}
