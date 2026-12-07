import 'server-only';

export function isVercelBlobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || (process.env.VERCEL_OIDC_TOKEN && process.env.BLOB_STORE_ID));
}

export function getVercelBlobAuthOptions() {
  // Let the SDK refresh Vercel's project-scoped OIDC credentials automatically.
  if (process.env.VERCEL_OIDC_TOKEN && process.env.BLOB_STORE_ID) return {};
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (token) return { token };
  throw new Error('Private Vercel Blob credentials are missing.');
}
