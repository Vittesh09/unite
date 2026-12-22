import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Env } from './env';

const keys = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

/** Whether Cloudflare Access let this person in. Checked here as well, so a mistake in its settings opens nothing. */
export async function isAllowed(request: Request, env: Env): Promise<boolean> {
  const token = request.headers.get('cf-access-jwt-assertion');
  const { TEAM_DOMAIN: team, POLICY_AUD: audience } = env;
  if (!token || !team || !audience) return false;
  if (!keys.has(team)) keys.set(team, createRemoteJWKSet(new URL('/cdn-cgi/access/certs', team)));
  try {
    await jwtVerify(token, keys.get(team)!, { issuer: team, audience, algorithms: ['RS256'], requiredClaims: ['exp'] });
    return true;
  } catch {
    return false;
  }
}
