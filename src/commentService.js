const { forbidden, notFound } = require('./errors');

const toDto = (r) => ({
  id: r.id,
  postId: r.post_id,
  authorId: r.author_id,
  content: r.content,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  edited: r.updated_at !== r.created_at,
});

function createCommentService(db) {
  const insert = db.prepare('INSERT INTO comments (post_id, author_id, content, created_at, updated_at) VALUES (?,?,?,?,?)');
  const byId = db.prepare('SELECT * FROM comments WHERE id = ?');
  const byPost = db.prepare('SELECT * FROM comments WHERE post_id = ? ORDER BY id ASC LIMIT ? OFFSET ?');
  const countByPost = db.prepare('SELECT COUNT(*) AS n FROM comments WHERE post_id = ?');
  const update = db.prepare('UPDATE comments SET content = ?, updated_at = ? WHERE id = ?');
  const remove = db.prepare('DELETE FROM comments WHERE id = ?');

  // Core business rule: only the author may edit/delete. Existence is checked first (404),
  // then ownership (403).
  function loadOwned(id, userId) {
    const row = byId.get(id);
    if (!row) throw notFound();
    if (row.author_id !== userId) throw forbidden();
    return row;
  }

  return {
    create({ postId, authorId, content }) {
      const now = new Date().toISOString();
      const { lastInsertRowid } = insert.run(postId, authorId, content, now, now);
      return toDto(byId.get(lastInsertRowid));
    },
    get(id) {
      const row = byId.get(id);
      if (!row) throw notFound();
      return toDto(row);
    },
    list(postId, limit, offset) {
      return {
        total: countByPost.get(postId).n,
        items: byPost.all(postId, limit, offset).map(toDto),
      };
    },
    edit(id, userId, content) {
      loadOwned(id, userId);
      update.run(content, new Date().toISOString(), id);
      return toDto(byId.get(id));
    },
    remove(id, userId) {
      loadOwned(id, userId);
      remove.run(id);
    },
  };
}

module.exports = { createCommentService };
