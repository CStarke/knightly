const { restorePost } = require('../services/post-cancel-service');

/**
 * Registers the un-cancel endpoint with injected DALs for testing.
 * PATCH /api/posts/:id/restore  body: { studentId }
 * Kept separate from the cancel route so each file registers exactly one path.
 */
function registerPostRestoreRoute(app, postsDal, clubsDal) {
  app.patch('/api/posts/:id/restore', async (req, res) => {
    try {
      res.json(await restorePost(req.params.id, req.body, postsDal, clubsDal));
    } catch (error) {
      const status = error.status || 500;
      if (status === 500) console.error('[posts.restore]', error.message);
      res.status(status).json({
        error: status === 500 ? 'Unable to restore the post. Please try again.' : error.message,
      });
    }
  });
}

module.exports = { registerPostRestoreRoute };
