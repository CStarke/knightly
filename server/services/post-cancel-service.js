const { requirePostLeadership } = require('./post-leadership');

/**
 * Marks a published club post as canceled while retaining its public visibility.
 * Repeated cancellation is safe, including retries after a lost response.
 * @param {string} id Server-issued post UUID.
 * @param {object} payload Prototype studentId, with no writable post fields.
 * @param {object} postsDal Injected post persistence operations.
 * @param {object} clubsDal Injected club leadership queries.
 * @returns {Promise<object>} The canceled post record.
 */
async function cancelPost(id, payload, postsDal, clubsDal) {
  const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  if (!validId) {
    throw Object.assign(new Error('Only posts saved to the server can be canceled.'), { status: 400 });
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)
      || typeof payload.studentId !== 'string' || !payload.studentId.trim()
      || Object.keys(payload).some((key) => key !== 'studentId')) {
    throw Object.assign(new Error('Provide only the student identity for cancellation.'), { status: 400 });
  }

  // Verify authorization on every request, including an already-canceled post.
  const post = await requirePostLeadership(id, payload.studentId, postsDal, clubsDal);
  if (post.is_cancelled === true) return post;

  // Only the cancellation flag changes. Existing content and bookmarks retain their IDs.
  let updated;
  try {
    updated = await postsDal.cancelPost(id, post.club_id);
  } catch (error) {
    // WHY A DEDICATED 503: Databases created before migration 005 lack the
    // `posts.is_cancelled` column, so every cancel fails. Name the fix in the
    // server log instead of surfacing an opaque 500 to the club leader.
    if (isMissingCancellationColumn(error)) {
      console.error('[posts.cancel] posts.is_cancelled is missing. '
        + 'Apply server/db/migrations/005_post_cancellation.sql to the Supabase database.');
      throw Object.assign(
        new Error('Canceling posts is not available yet. Please try again later.'),
        { status: 503 }
      );
    }
    throw error;
  }
  if (!updated) {
    throw Object.assign(new Error('This post changed or was removed. Refresh and try again.'), { status: 409 });
  }
  return updated;
}

/**
 * Detects PostgREST/Postgres errors caused by the missing `is_cancelled` column
 * (Postgres 42703 "column does not exist" or PostgREST's schema-cache miss).
 * @param {Error} error Error thrown by the posts DAL.
 * @returns {boolean} True when migration 005 has not been applied.
 */
function isMissingCancellationColumn(error) {
  const message = String(error?.message || '');
  return /is_cancelled/.test(message) && /does not exist|could not find|schema cache/i.test(message);
}

/**
 * Restores a canceled club post so it shows as active again.
 * Repeating the request is safe: an already-active post is returned unchanged.
 * Authorization matches cancellation (club leader or the post's author).
 * @param {string} id Server-issued post UUID.
 * @param {object} payload Prototype studentId, with no writable post fields.
 * @param {object} postsDal Injected post persistence operations.
 * @param {object} clubsDal Injected club leadership queries.
 * @returns {Promise<object>} The restored post record.
 */
async function restorePost(id, payload, postsDal, clubsDal) {
  // Step 1: Validate the id and payload exactly like cancellation.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw Object.assign(new Error('Only posts saved to the server can be restored.'), { status: 400 });
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)
      || typeof payload.studentId !== 'string' || !payload.studentId.trim()
      || Object.keys(payload).some((key) => key !== 'studentId')) {
    throw Object.assign(new Error('Provide only the student identity to restore a post.'), { status: 400 });
  }

  // Step 2: Authorize on every request, including an already-active post.
  const post = await requirePostLeadership(id, payload.studentId, postsDal, clubsDal);
  if (post.is_cancelled !== true) return post;

  // Step 3: Clear only the cancellation flag.
  let updated;
  try {
    updated = await postsDal.restorePost(id, post.club_id);
  } catch (error) {
    if (isMissingCancellationColumn(error)) {
      console.error('[posts.restore] posts.is_cancelled is missing. '
        + 'Apply server/db/migrations/005_post_cancellation.sql to the Supabase database.');
      throw Object.assign(
        new Error('Restoring posts is not available yet. Please try again later.'),
        { status: 503 }
      );
    }
    throw error;
  }
  if (!updated) {
    throw Object.assign(new Error('This post changed or was removed. Refresh and try again.'), { status: 409 });
  }
  return updated;
}

module.exports = { cancelPost, restorePost, isMissingCancellationColumn };
