type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Entry = [Method, string, string, string?];

const entries: Entry[] = [
  ['get', '/health', 'Health and database check'], ['get', '/openapi.json', 'OpenAPI specification'],
  ['get', '/demo-users', 'List historical credentialless demo identities'],
  ['get', '/markets', 'List markets'], ['get', '/markets/{id}', 'Get market'],
  ['post', '/admin/markets', 'Create market', 'MarketInput'], ['patch', '/admin/markets/{id}', 'Update market', 'MarketPatch'], ['delete', '/admin/markets/{id}', 'Delete empty market'],
  ['get', '/products', 'Search and filter products'], ['get', '/products/{id}', 'Get product'], ['get', '/products/{id}/ownership', 'Product ownership history'],
  ['get', '/rankings', 'Rank products by likes'],
  ['post', '/admin/products', 'Create product for creator', 'ProductInput'], ['patch', '/admin/products/{id}', 'Update product', 'ProductPatch'], ['delete', '/admin/products/{id}', 'Archive product'], ['delete', '/admin/products/{id}/listing', 'Admin remove active listing'],
  ['get', '/users/{id}/collection', 'Visible user collection'], ['get', '/creators/{id}', 'Public creator profile by ID'], ['get', '/me/wallet', 'Current wallet'], ['get', '/me/wallet/transactions', 'Wallet ledger'], ['get', '/me/purchases', 'Purchases and sales'],
  ['post', '/products/{id}/listing', 'List owned product', 'ListingInput'], ['delete', '/products/{id}/listing', 'Cancel owned listing'], ['post', '/products/{id}/purchase', 'Purchase listed product', 'EmptyObject'],
  ['post', '/submissions', 'Submit product idea', 'SubmissionInput'], ['get', '/me/submissions', 'Own submissions'],
  ['get', '/admin/submissions', 'Review queue'], ['post', '/admin/submissions/{id}/approve', 'Approve pending submission'], ['post', '/admin/submissions/{id}/reject', 'Reject pending submission'],
  ['get', '/me/wishlist', 'Own wishlist'], ['get', '/me/likes', 'Own liked product IDs'], ['put', '/me/wishlist/{productId}', 'Add to wishlist'], ['delete', '/me/wishlist/{productId}', 'Remove from wishlist'],
  ['put', '/products/{id}/like', 'Like product'], ['delete', '/products/{id}/like', 'Unlike product'],
  ['get', '/products/{id}/reviews', 'List reviews'], ['put', '/products/{id}/review', 'Create or update own review', 'ReviewInput'], ['delete', '/products/{id}/review', 'Delete own review'],
  ['get', '/me/following', 'Followed creators'], ['put', '/creators/{id}/follow', 'Follow creator'], ['delete', '/creators/{id}/follow', 'Unfollow creator'],
  ['post', '/products/{id}/reports', 'Report product', 'ReportInput'],
  ['get', '/admin/overview', 'Admin counts'], ['get', '/admin/users', 'Admin users and wallets'], ['get', '/admin/purchases', 'Admin purchase history'],
  ['get', '/admin/reports', 'Admin reports'], ['post', '/admin/reports/{id}/resolve', 'Resolve report'], ['get', '/admin/audit-logs', 'Admin audit history'],
  ['post', '/api/v1/auth/register', 'Register account', 'RegisterInput'], ['post', '/api/v1/auth/login', 'Log in', 'LoginInput'],
  ['post', '/api/v1/auth/logout', 'Log out current session'], ['post', '/api/v1/auth/logout-all', 'Log out every session'],
  ['get', '/api/v1/auth/me', 'Private current identity'], ['get', '/api/v1/auth/csrf', 'Issue CSRF token'],
  ['post', '/api/v1/auth/change-password', 'Change password and revoke sessions', 'ChangePasswordInput'],
  ['post', '/api/v1/auth/forgot-password', 'Request password reset', 'ForgotPasswordInput'], ['post', '/api/v1/auth/reset-password', 'Reset password', 'ResetPasswordInput'],
  ['post', '/api/v1/auth/request-verification', 'Request email verification'], ['post', '/api/v1/auth/verify-email', 'Verify email', 'TokenInput'],
  ['get', '/api/v1/auth/sessions', 'List own sessions'], ['delete', '/api/v1/auth/sessions/{id}', 'Revoke own session'],
  ['get', '/api/v1/users/me', 'Private account settings'], ['patch', '/api/v1/users/me', 'Update own profile and preferences', 'ProfilePatch'],
  ['get', '/api/v1/users/me/collection', 'Own collection'], ['get', '/api/v1/users/me/wallet', 'Own wallet'],
  ['get', '/api/v1/users/me/transactions', 'Own wallet transactions'], ['get', '/api/v1/users/me/wishlist', 'Own wishlist'],
  ['get', '/api/v1/users/me/followers', 'Own followers'], ['get', '/api/v1/users/me/following', 'Own following'],
  ['post', '/api/v1/users/me/deactivate', 'Deactivate own account'], ['delete', '/api/v1/users/me', 'Delete own account', 'DeleteAccountInput'],
  ['get', '/api/v1/users/{username}', 'Public profile'], ['get', '/api/v1/users/{username}/collection', 'Public collection'],
  ['post', '/api/v1/users/{id}/follow', 'Follow user'], ['delete', '/api/v1/users/{id}/follow', 'Unfollow user'],
  ['get', '/api/v1/admin/users', 'Admin user list'], ['get', '/api/v1/admin/users/{id}', 'Admin user details'],
  ['patch', '/api/v1/admin/users/{id}/status', 'Change account status', 'StatusInput'], ['patch', '/api/v1/admin/users/{id}/role', 'Change account role', 'RoleInput'],
  ['get', '/api/v1/admin/audit-logs', 'Admin audit logs'], ['get', '/api/v1/admin/security-audit-logs', 'Security audit logs'],
  ['get', '/api/v1/admin/reports', 'Staff reports'], ['post', '/api/v1/admin/reports/{id}/resolve', 'Resolve report as moderator'],
  ['get', '/api/v1/admin/users/{userId}/wallet', 'Inspect a user wallet as admin'],
  ['get', '/api/v1/admin/users/{userId}/wallet/transactions', 'Inspect a user wallet ledger as admin'],
  ['post', '/api/v1/admin/users/{userId}/wallet/adjustments', 'Adjust a user Dream Coin wallet as admin', 'AdminWalletAdjustmentInput'],
  ['get', '/api/v1/admin/wallet/adjustments', 'Search admin Dream Coin adjustments'],
  ['post', '/api/v1/products/{id}/purchase', 'Authenticated purchase', 'EmptyObject'],
  ['post', '/api/v1/products/{id}/listing', 'List owned product', 'ListingInput'], ['delete', '/api/v1/products/{id}/listing', 'Cancel listing'],
];

const string = (minLength: number, maxLength: number) => ({ type: 'string', minLength, maxLength });
const schemas = {
  EmptyObject: { type: 'object', additionalProperties: false, properties: {} },
  MarketInput: { type: 'object', additionalProperties: false, required: ['id', 'name', 'shortName', 'tagline', 'description', 'symbol', 'tone'], properties: {
    id: string(2, 40), name: string(2, 100), shortName: string(2, 50), tagline: string(2, 200), description: string(5, 1000), symbol: string(1, 8), tone: string(2, 30),
  } },
  MarketPatch: { type: 'object', additionalProperties: false, minProperties: 1, properties: {
    name: string(2, 100), shortName: string(2, 50), tagline: string(2, 200), description: string(5, 1000), symbol: string(1, 8), tone: string(2, 30),
  } },
  ProductInput: { type: 'object', additionalProperties: false, required: ['name', 'description', 'marketId', 'creatorId', 'rarity', 'image'], properties: {
    name: string(2, 120), description: string(10, 3000), marketId: string(1, 40), creatorId: string(1, 100), rarity: { type: 'string', enum: ['Uncommon', 'Rare', 'Legendary', 'Mythic'] },
    image: string(1, 200), abilities: string(0, 2000), notes: string(0, 2000),
  } },
  ProductPatch: { type: 'object', additionalProperties: false, minProperties: 1, properties: {
    name: string(2, 120), description: string(10, 3000), marketId: string(1, 40), rarity: { type: 'string', enum: ['Uncommon', 'Rare', 'Legendary', 'Mythic'] },
    image: string(1, 200), abilities: string(0, 2000), notes: string(0, 2000),
  } },
  ListingInput: { type: 'object', additionalProperties: false, required: ['price'], properties: { price: { type: 'integer', minimum: 1, maximum: 1000000 } } },
  SubmissionInput: { type: 'object', additionalProperties: false, required: ['name', 'marketId', 'description', 'abilities'], properties: {
    name: string(2, 120), marketId: string(1, 40), description: string(10, 3000), abilities: string(2, 2000), notes: string(0, 2000),
  } },
  ReviewInput: { type: 'object', additionalProperties: false, required: ['rating', 'text'], properties: { rating: { type: 'integer', minimum: 1, maximum: 5 }, text: string(2, 2000) } },
  ReportInput: { type: 'object', additionalProperties: false, required: ['reason'], properties: { reason: string(10, 1000) } },
  RegisterInput: { type: 'object', additionalProperties: false, required: ['username', 'email', 'password'], properties: { username: string(3, 30), email: { type: 'string', format: 'email' }, password: string(12, 128), displayName: string(2, 80) } },
  LoginInput: { type: 'object', additionalProperties: false, required: ['identifier', 'password'], properties: { identifier: string(3, 254), password: string(1, 128) } },
  ChangePasswordInput: { type: 'object', additionalProperties: false, required: ['currentPassword', 'newPassword'], properties: { currentPassword: string(1, 128), newPassword: string(12, 128) } },
  ForgotPasswordInput: { type: 'object', additionalProperties: false, required: ['email'], properties: { email: { type: 'string', format: 'email' } } },
  ResetPasswordInput: { type: 'object', additionalProperties: false, required: ['token', 'newPassword'], properties: { token: string(32, 128), newPassword: string(12, 128) } },
  TokenInput: { type: 'object', additionalProperties: false, required: ['token'], properties: { token: string(32, 128) } },
  ProfilePatch: { type: 'object', additionalProperties: false, minProperties: 1, properties: { username: string(3, 30), displayName: string(2, 80), avatarUrl: string(0, 500), bio: string(0, 1000), visibility: { type: 'string', enum: ['PUBLIC', 'PRIVATE'] }, theme: { type: 'string', enum: ['system', 'dark', 'light'] }, emailUpdates: { type: 'boolean' } } },
  DeleteAccountInput: { type: 'object', additionalProperties: false, required: ['password'], properties: { password: string(1, 128) } },
  StatusInput: { type: 'object', additionalProperties: false, required: ['status'], properties: { status: { type: 'string', enum: ['ACTIVE', 'SUSPENDED', 'BANNED'] } } },
  RoleInput: { type: 'object', additionalProperties: false, required: ['role'], properties: { role: { type: 'string', enum: ['USER', 'MODERATOR', 'ADMIN'] } } },
  AdminWalletAdjustmentInput: { type: 'object', additionalProperties: false, required: ['type', 'amount', 'reason'], properties: {
    type: { type: 'string', enum: ['ADMIN_REWARD', 'ADMIN_COMPENSATION', 'ADMIN_CREDIT_ADJUSTMENT', 'ADMIN_DEBIT_ADJUSTMENT'] },
    amount: { type: 'integer', minimum: 1, maximum: 2147483647 }, reason: string(5, 500), referenceId: string(1, 100),
  } },
};

const publicAuth = new Set(['/api/v1/auth/register', '/api/v1/auth/login', '/api/v1/auth/forgot-password', '/api/v1/auth/reset-password', '/api/v1/auth/verify-email']);
const publicGet = new Set(['/health', '/openapi.json', '/demo-users', '/markets', '/markets/{id}', '/products', '/products/{id}', '/products/{id}/ownership', '/rankings', '/users/{id}/collection', '/products/{id}/reviews', '/api/v1/users/{username}', '/api/v1/users/{username}/collection']);
const paths: Record<string, Record<string, unknown>> = {};
for (const [method, path, summary, body] of entries) {
  const parameters: Record<string, unknown>[] = [...path.matchAll(/\{([^}]+)\}/g)].map((match) => ({ name: match[1], in: 'path', required: true, schema: { type: 'string', minLength: 1, maxLength: 100 } }));
  const protectedRoute = !publicAuth.has(path) && !(method === 'get' && publicGet.has(path));
  if (protectedRoute && method !== 'get') parameters.push({ name: 'x-csrf-token', in: 'header', required: true, description: 'Fetch from GET /api/v1/auth/csrf', schema: { type: 'string' } });
  if (path === '/api/v1/admin/users/{userId}/wallet/adjustments' && method === 'post') parameters.push({ name: 'Idempotency-Key', in: 'header', required: true, description: 'Unique 16–128 character key; reuse only with the identical request', schema: { type: 'string', minLength: 16, maxLength: 128 } });
  if (path === '/products' && method === 'get') parameters.push(...['q', 'marketId', 'rarity', 'listed', 'ownerId', 'sort', 'page', 'limit'].map((name) => ({ name, in: 'query', schema: { type: 'string' } })));
  else if (['/me/wallet/transactions', '/me/purchases', '/admin/submissions', '/admin/purchases', '/admin/reports', '/admin/audit-logs'].includes(path)) parameters.push(...['page', 'limit'].map((name) => ({ name, in: 'query', schema: { type: 'integer', minimum: 1 } })));
  if (path === '/api/v1/admin/users/{userId}/wallet/transactions') parameters.push(...['page', 'limit'].map((name) => ({ name, in: 'query', schema: { type: 'integer', minimum: 1 } })));
  if (path === '/api/v1/admin/wallet/adjustments') parameters.push(...['page', 'limit', 'userId', 'type', 'from', 'to', 'reason', 'referenceId', 'adminActorId'].map((name) => ({ name, in: 'query', schema: { type: ['page', 'limit'].includes(name) ? 'integer' : 'string' } })));
  if (path === '/admin/reports') parameters.push({ name: 'status', in: 'query', schema: { type: 'string', enum: ['OPEN', 'RESOLVED'] } });
  if (path === '/rankings') parameters.push({ name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50 } });
  (paths[path] ??= {})[method] = {
    operationId: `${method}_${path.replaceAll(/[^a-zA-Z0-9]+/g, '_')}`,
    summary, tags: [path.includes('/admin/') ? 'Admin and moderation' : path.split('/')[1] || 'System'],
    ...(protectedRoute ? { security: [{ sessionCookie: [] }] } : {}),
    ...(parameters.length ? { parameters } : {}),
    ...(body ? { requestBody: { required: body !== 'EmptyObject', content: { 'application/json': { schema: { $ref: `#/components/schemas/${body}` } } } } } : {}),
    responses: {
      [method === 'post' && ['/submissions', '/admin/markets', '/admin/products', '/products/{id}/listing', '/products/{id}/purchase', '/products/{id}/reports', '/api/v1/auth/register', '/api/v1/products/{id}/listing', '/api/v1/products/{id}/purchase', '/api/v1/admin/users/{userId}/wallet/adjustments'].includes(path) ? '201' : '200']: { description: 'Success', content: { 'application/json': { schema: { $ref: '#/components/schemas/Success' } } } },
      ...(path === '/api/v1/admin/users/{userId}/wallet/adjustments' ? { '200': { description: 'Idempotent replay; no new wallet or ledger mutation', content: { 'application/json': { schema: { $ref: '#/components/schemas/Success' } } } } } : {}),
      default: { description: 'Error', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
    },
  };
}

export const openapi = {
  openapi: '3.1.0',
  info: { title: 'The Impossible Shop Local API', version: '2.1.0', description: 'Fictional marketplace. All items and Dream Coins are virtual and have no real-world monetary value. Registered accounts use HttpOnly server-side sessions. Historic demo identities have no credentials.' },
  servers: [{ url: 'http://127.0.0.1:4311', description: 'Local machine only' }],
  paths,
  components: { securitySchemes: { sessionCookie: { type: 'apiKey', in: 'cookie', name: 'ovl_session', description: 'HttpOnly server-side session; unsafe requests also require x-csrf-token' } }, schemas: {
    ...schemas,
    Success: { type: 'object', required: ['data'], properties: { data: {}, meta: { type: 'object' } } },
    Error: { type: 'object', required: ['data', 'error'], properties: { data: { type: 'null' }, error: { type: 'object', required: ['code', 'message'], properties: { code: { type: 'string' }, message: { type: 'string' }, details: { type: 'array' } } } } },
  } },
};
