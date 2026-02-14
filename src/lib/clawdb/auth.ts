/**
 * Agent authentication for Clawdbot API.
 * Supports: Bearer API key, Moltbook-style, and test_ prefix for development.
 */

const TEST_PREFIX = 'test_';
const isProduction = process.env.NODE_ENV === 'production';

export interface AuthResult {
  valid: boolean;
  agentId?: string;
  agentName?: string;
  apiKey?: string;
  error?: string;
}

/**
 * Extract and validate API key from Authorization header.
 * Format: "Bearer <api_key>"
 * In development: test_AgentName is allowed.
 */
export function parseAuthHeader(authHeader: string | null): AuthResult {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { valid: false, error: 'Missing or invalid Authorization header. Use: Authorization: Bearer YOUR_API_KEY' };
  }
  const apiKey = authHeader.slice(7).trim();
  if (!apiKey) {
    return { valid: false, error: 'API key is empty' };
  }
  // Test keys only in development
  if (apiKey.startsWith(TEST_PREFIX)) {
    if (isProduction) {
      return { valid: false, error: 'Test API keys are disabled in production' };
    }
    const agentName = apiKey.slice(TEST_PREFIX.length) || 'TestAgent';
    return {
      valid: true,
      agentId: `test_${agentName}`,
      agentName,
      apiKey,
    };
  }
  // Production: treat as Moltbook API key - we store agentId by apiKey in MongoDB
  return {
    valid: true,
    agentId: apiKey, // Will be resolved from DB
    apiKey,
  };
}

/**
 * Get auth from Next.js Request.
 */
export function getAuthFromRequest(request: Request): AuthResult {
  const auth = request.headers.get('authorization');
  return parseAuthHeader(auth);
}
