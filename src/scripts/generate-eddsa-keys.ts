/**
 * Ed25519 key generator for JWT (JOSE) that avoids WebCrypto extractability errors.
 * Uses Node's built-in crypto to generate keys and exports them as PEM:
 *  - PUBLIC:  SPKI
 *  - PRIVATE: PKCS#8
 *
 * Usage:
 *   npx ts-node scripts/generate-eddsa-keys.ts
 *   npx ts-node scripts/generate-eddsa-keys.ts --write-files
 *   npx ts-node scripts/generate-eddsa-keys.ts --write-env
 */
import { generateKeyPairSync } from 'node:crypto';
import { writeFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function main() {
  // Generate Ed25519 pair
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');

  // Export PEM
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const privPem = privateKey
    .export({ type: 'pkcs8', format: 'pem' })
    .toString();

  // Always print to console
  console.log('JWT_PUBLIC_KEY=');
  console.log(pubPem);
  console.log('\nJWT_PRIVATE_KEY=');
  console.log(privPem);

  const args = new Set(process.argv.slice(2));
  const keysDir = resolve(process.cwd(), 'keys');

  if (args.has('--write-files')) {
    if (!existsSync(keysDir)) mkdirSync(keysDir, { recursive: true });
    writeFileSync(resolve(keysDir, 'jwt_public.pem'), pubPem, 'utf-8');
    writeFileSync(resolve(keysDir, 'jwt_private.pem'), privPem, 'utf-8');
    console.log(`\nWrote PEM files to: ${keysDir}`);
  }

  if (args.has('--write-env')) {
    const envPath = resolve(process.cwd(), '.env');
    let env = existsSync(envPath) ? readFileSync(envPath, 'utf-8') : '';
    const set = (k: string, v: string) => {
      const escaped = v.replaceAll('\n', '\\n');
      const re = new RegExp(`^${k}=.*$`, 'm');
      if (re.test(env)) env = env.replace(re, `${k}=${escaped}`);
      else env += `${env && !env.endsWith('\n') ? '\n' : ''}${k}=${escaped}\n`;
    };
    set('JWT_PUBLIC_KEY', pubPem);
    set('JWT_PRIVATE_KEY', privPem);
    writeFileSync(envPath, env, 'utf-8');
    console.log(`\nUpdated ${envPath} with JWT_PUBLIC_KEY & JWT_PRIVATE_KEY`);
  }
}

main();
