/**
 * Resolves a published club post and checks that the requester may manage it.
 * Prototype student identities are client supplied until verified login is integrated.
 *
 * AUTHORIZATION RULE:
 * A student may edit, cancel or delete a club post when either
 *   1. they hold a leadership grant (`club_memberships` row) for the post's club, or
 *   2. they are the post's author (`posts.author_student_id`).
 *
 * WHY AUTHOR OWNERSHIP: The client unlocks posting from its local claim-code
 * registry, while the server only stores grants for codes seeded into
 * `club_claim_codes`. A leader of an unseeded club could therefore publish a
 * post but never manage it. Letting the author manage their own post keeps
 * publishing and managing consistent without weakening the leader rule.
 *
 * @param {string} id Server-issued post UUID.
 * @param {string} studentId Requester identity (UUID, 7-digit student ID or username).
 * @param {object} postsDal Injected post persistence operations.
 * @param {object} clubsDal Injected club leadership queries.
 * @returns {Promise<object>} The stored post after authorization succeeds.
 */
async function requirePostLeadership(id, studentId, postsDal, clubsDal) {
  // Step 1: The post must exist and be a published club post.
  const post = await postsDal.getPostById(id);
  if (!post) throw Object.assign(new Error('This post no longer exists.'), { status: 404 });
  if (post.source !== 'club' || !post.club_id || post.status !== 'published') {
    throw Object.assign(new Error('Only published club posts can be managed.'), { status: 403 });
  }

  // Step 2: Club leaders may manage any post of their club.
  const requester = studentId.trim();
  const memberships = await clubsDal.getMembershipsForStudent(requester);
  if (memberships.some((membership) => membership.club_id === post.club_id)) return post;

  // Step 3: Otherwise, the post's author may manage it. The author column stores a
  // student UUID, so resolve 7-digit IDs / usernames to the same UUID first.
  if (post.author_student_id) {
    const requesterUuid = typeof clubsDal.resolveStudentUuid === 'function'
      ? await clubsDal.resolveStudentUuid(requester)
      : requester;
    if (requesterUuid && requesterUuid === post.author_student_id) return post;
  }

  throw Object.assign(new Error('You must be a leader of this post’s club.'), { status: 403 });
}

module.exports = { requirePostLeadership };
