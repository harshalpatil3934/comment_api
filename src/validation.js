const { badRequest } = require('./errors');

const MAX_CONTENT = 1000;
const POST_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function validateContent(content) {
  if (typeof content !== 'string') throw badRequest('content must be a string', { field: 'content' });
  const trimmed = content.trim();
  if (trimmed.length === 0) throw badRequest('content must not be empty', { field: 'content' });
  if (trimmed.length > MAX_CONTENT)
    throw badRequest(`content must be at most ${MAX_CONTENT} characters`, { field: 'content', max: MAX_CONTENT });
  return trimmed;
}

function validatePostId(postId) {
  if (typeof postId !== 'string' || !POST_ID_RE.test(postId))
    throw badRequest('postId must be 1-64 chars: letters, digits, - or _', { field: 'postId' });
  return postId;
}

function validateCommentId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) throw badRequest('comment id must be a positive integer', { field: 'id' });
  return id;
}

module.exports = { validateContent, validatePostId, validateCommentId, MAX_CONTENT };
