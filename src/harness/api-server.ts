import express from 'express';
import { nervousSystem } from '../nervous/NervousSystem';
import { createInitialContext } from '../core/ExecutionContext';

const app = express();
app.use(express.json());

// In-memory request status cache (in a production system, this queries the SQLite EventStore)
// We will query the EventStore later, but for now we just track state
import { eventStore } from '../nervous/EventStore';

import crypto from 'crypto';

app.get('/healthz', (req, res) => res.status(200).send('OK'));
app.get('/livez', (req, res) => res.status(200).send('OK'));
app.get('/readyz', (req, res) => {
  // Check if DB is reachable and organism is within budgets
  try {
    eventStore.getEventsByRequest('test');
    res.status(200).send('OK');
  } catch(e) {
    res.status(503).send('UNAVAILABLE');
  }
});

app.post('/api/v1/task', (req, res) => {
  const { text, paymentToken, userId } = req.body;
  const idempotencyHeader = req.headers['idempotency-key'];

  if (!text || !paymentToken) {
    return res.status(400).json({ error: 'Missing text or paymentToken' });
  }

  // Phase 3.2 Idempotency implementation
  // Hash(user + payload + time_bucket)
  const timeBucket = Math.floor(Date.now() / (1000 * 60 * 60)); // 1 hour bucket
  const idempotencyKey = idempotencyHeader || crypto.createHash('sha256').update(`${userId || 'anonymous'}-${text}-${timeBucket}`).digest('hex');

  const stmt = eventStore['db'].prepare('SELECT request_id FROM idempotency WHERE key_hash = ?');
  const existing = stmt.get(idempotencyKey) as any;

  if (existing) {
    return res.status(202).json({
      requestId: existing.request_id,
      status: 'accepted_cached',
      statusUrl: `/api/v1/request/${existing.request_id}`
    });
  }

  // Generate unique request ID
  const requestId = 'rq_' + Math.random().toString(36).substring(2, 9);
  
  // Store Idempotency key mapping
  const insertStmt = eventStore['db'].prepare('INSERT INTO idempotency (key_hash, timestamp, request_id) VALUES (?, ?, ?)');
  insertStmt.run(idempotencyKey, Date.now(), requestId);

  const context = createInitialContext(requestId, 'gen0-organism');

  // Step 1: Request Received
  nervousSystem.publish('Api.RequestReceived', {
    text,
    paymentToken
  }, 'API', context);

  // Step 2: Task Created
  nervousSystem.publish('Execution.TaskCreated', {
    objective: 'Summarize text: ' + text,
    capability: 'llm.summarize'
  }, 'API', context);

  // Return immediately per async specification (Deliverable 5)
  return res.status(202).json({
    requestId,
    status: 'accepted',
    statusUrl: `/api/v1/request/${requestId}`
  });
});

app.get('/api/v1/request/:id', (req, res) => {
  const requestId = req.params.id;

  // Retrieve event lineage from SQLite
  const events = eventStore.getEventsByRequest(requestId);

  if (events.length === 0) {
    return res.status(404).json({ error: 'Request not found' });
  }

  // Derive State Machine from events (Deliverable 3 & 5)
  // States: RECEIVED -> QUEUED -> PLANNING -> EXECUTING -> ACCOUNTING -> COMPLETED/FAILED
  let state = 'RECEIVED';
  let result = null;
  let reason = null;

  for (const e of events) {
    if (e.event_type === 'Execution.TaskCreated') state = 'QUEUED';
    if (e.event_type === 'CortexStarted') state = 'PLANNING';
    if (e.event_type === 'ExecutionStarted') state = 'EXECUTING';
    if (e.event_type === 'Economic.RevenueRecorded') state = 'ACCOUNTING';
    
    if (e.event_type === 'ExecutionFinished') {
      if (e.payload.status === 'FAILED' || e.payload.status === 'UNAVAILABLE') {
        state = 'FAILED';
        reason = e.payload.reason;
      }
    }

    if (e.event_type === 'Economic.ProfitCalculated') {
      state = 'COMPLETED';
      // Ideally we'd pull the actual summary result from an event, 
      // but we just mark completed when profit is calculated.
    }
  }

  const response: any = {
    requestId,
    status: state.toLowerCase(),
  };

  if (state === 'COMPLETED') response.result = "Check ExecutionFinished event for payload";
  if (state === 'FAILED') response.reason = reason;

  return res.json(response);
});

const PORT = process.env.PORT || 3002;
app.listen(PORT, () => {
  console.log(`[API] Organism metabolism running on port ${PORT}`);
});
