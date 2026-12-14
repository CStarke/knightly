import type { Post } from '@/data/feed';
import { API_BASE_URL } from '@/services/api-config';
import { createTimedFetch } from '@/services/timed-fetch';
import { adaptDatabasePostToClientPost, type DatabasePostRow } from '@/utils/post-database-adapter';

/** Cancels a server-backed post. Failures throw so the UI can offer a retry. */
export async function cancelPostApi(id: string, studentId: string): Promise<Post> {
  const request = createTimedFetch(8000);
  const response = await request(`${API_BASE_URL}/posts/${encodeURIComponent(id)}/cancel`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ studentId }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.error || 'Unable to cancel the post. Please try again.');
  }
  if (!result || result.id !== id || result.is_cancelled !== true
      || typeof result.headline !== 'string' || typeof result.body !== 'string') {
    throw new Error('The server returned an invalid cancellation. Refresh before trying again.');
  }
  return adaptDatabasePostToClientPost(result as DatabasePostRow);
}

/**
 * Restores (un-cancels) a server-backed post. Failures throw so the UI can offer a retry.
 *
 * @param id - Server post UUID
 * @param studentId - Prototype identity, verified against club leadership or authorship
 * @returns The restored post, with `isCancelled: false`
 */
export async function restorePostApi(id: string, studentId: string): Promise<Post> {
  const request = createTimedFetch(8000);
  const response = await request(`${API_BASE_URL}/posts/${encodeURIComponent(id)}/restore`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ studentId }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    // WHY: A 404 without a JSON body is Express's "Cannot PATCH" page, meaning the
    // running backend predates this endpoint and needs a restart/redeploy.
    if (response.status === 404 && !result) {
      throw new Error('The server is out of date and cannot restore posts yet. Restart the backend and try again.');
    }
    throw new Error(result?.error || 'Unable to restore the post. Please try again.');
  }
  // Validate the shape so a proxy or stale server cannot silently report success.
  if (!result || result.id !== id || result.is_cancelled === true
      || typeof result.headline !== 'string' || typeof result.body !== 'string') {
    throw new Error('The server returned an invalid restore result. Refresh before trying again.');
  }
  return adaptDatabasePostToClientPost(result as DatabasePostRow);
}
