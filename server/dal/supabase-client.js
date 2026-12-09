/**
 * Supabase Client Factory & Connection Manager (DAL)
 *
 * ARCHITECTURAL RATIONALE:
 * Centralizes Supabase client initialization for the backend server.
 * Supports both:
 * 1. Default anon/service-role client for background synchronization (e.g. Drupal scraping).
 * 2. Authenticated scoped client forwarding the student's JWT token, ensuring
 *    PostgreSQL Row-Level Security (RLS) policies are natively enforced at the database engine level.
 */

const { createClient } = require('@supabase/supabase-js');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config();

const { SUPABASE_URL, SUPABASE_ANON_KEY } = process.env;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY;

/**
 * Checks whether the backend has the required Supabase project settings.
 * @returns {string | null} Setup instructions when a required setting is missing or still an example value.
 */
function getSupabaseConfigError() {
  if (!SUPABASE_URL?.trim() || SUPABASE_URL === 'https://your-project-ref.supabase.co'
    || !SUPABASE_ANON_KEY?.trim() || SUPABASE_ANON_KEY === 'your-anon-public-key'
    || SUPABASE_SERVICE_ROLE_KEY === 'your-service-role-secret-key') {
    return 'Configure Supabase in server/.env using server/.env.example and restart the server.';
  }
  return null;
}

function requireSupabaseConfig() {
  // Missing settings must fail locally so the SDK cannot send requests to an unintended default.
  const message = getSupabaseConfigError();
  if (message) {
    const error = new Error(message);
    error.code = 'SUPABASE_NOT_CONFIGURED';
    throw error;
  }
}

// Global singleton client for server-level operations
let defaultClient = null;

/**
 * Retrieves or initializes the default Supabase client.
 *
 * @returns {import('@supabase/supabase-js').SupabaseClient} Default client instance
 */
function getDefaultClient() {
  // Step 1: Return cached client if already initialized
  if (!defaultClient) {
    requireSupabaseConfig();
    // Step 2: Initialize Supabase client with connection pooling and auto-refresh disabled for server environments
    defaultClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return defaultClient;
}

/**
 * Creates an authenticated Supabase client scoped to a student's JWT session.
 * Forwarding the student's access token ensures that PostgreSQL RLS policies
 * evaluate `auth.uid()` against the authenticated student.
 *
 * @param {string} [accessToken] - JWT token from student's Authorization header
 * @returns {import('@supabase/supabase-js').SupabaseClient} Token-scoped client
 */
function getScopedClient(accessToken) {
  // Step 1: If no token provided, fall back to default server client
  if (!accessToken) {
    return getDefaultClient();
  }

  // Step 2: Clean Bearer prefix if present
  const cleanToken = accessToken.replace(/^Bearer\s+/i, '').trim();
  requireSupabaseConfig();

  // Step 3: Instantiate client with student's JWT injected in global auth headers
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${cleanToken}`,
      },
    },
  });
}

module.exports = {
  getSupabaseConfigError,
  getDefaultClient,
  getScopedClient,
};
