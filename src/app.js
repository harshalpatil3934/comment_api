const express = require('express');
const path = require('path');
const { ApiError, badRequest } = require('./errors');
const { issueToken, requireAuth } = require('./auth');
const { validateContent, validatePostId, validateCommentId } = require('./validation');
const { createCommentService } = require('./commentService');

function createApp({ db, jwtSecret }) {
  if (!jwtSecret) throw new Error('JWT_SECRET environment variable is required');
  const app = express();
  const comments = createCommentService(db);
  const auth = requireAuth(jwtSecret);

  app.use(express.json({ limit: '10kb' }));
  app.use(express.static(path.join(__dirname, '..', 'public'))); // demo UI at /

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  // Simulated login -> JWT
  app.post('/auth/token', (req, res) => {
    res.status(201).json({ token: issueToken(jwtSecret, req.body?.username) });
  });

  app.post('/comments', auth, (req, res) => {
    const postId = validatePostId(req.body?.postId);
    const content = validateContent(req.body?.content);
    res.status(201).json(comments.create({ postId, authorId: req.user.id, content }));
  });

  app.get('/comments', (req, res) => {
    const postId = validatePostId(req.query.postId);
    const limit = req.query.limit === undefined ? 20 : Number(req.query.limit);
    const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw badRequest('limit must be an integer 1-100', { field: 'limit' });
    if (!Number.isInteger(offset) || offset < 0) throw badRequest('offset must be an integer >= 0', { field: 'offset' });
    res.json({ ...comments.list(postId, limit, offset), limit, offset });
  });

  app.get('/comments/:id', (req, res) => {
    res.json(comments.get(validateCommentId(req.params.id)));
  });

  app.patch('/comments/:id', auth, (req, res) => {
    const id = validateCommentId(req.params.id);
    const content = validateContent(req.body?.content);
    res.json(comments.edit(id, req.user.id, content));
  });

  app.delete('/comments/:id', auth, (req, res) => {
    comments.remove(validateCommentId(req.params.id), req.user.id);
    res.status(204).end();
  });

  app.use((_req, _res, next) => next(new ApiError(404, 'ROUTE_NOT_FOUND', 'Route not found')));

  // Consistent error envelope
  app.use((err, _req, res, _next) => {
    if (err instanceof ApiError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message, ...(err.details && { details: err.details }) } });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' } });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body too large' } });
    }
    console.error(err);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' } });
  });

  return app;
}

module.exports = { createApp };
