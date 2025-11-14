import { generateKeyPair } from 'jose';

const { publicKey, privateKey } = await generateKeyPair('EdDSA');
const spki = await crypto.subtle.exportKey('spki', publicKey);
const pkcs8 = await crypto.subtle.exportKey('pkcs8', privateKey);
const toPem = (buf: ArrayBuffer, label: string) => {
  const b64 = Buffer.from(buf).toString('base64');
  const lines = b64.match(/.{1,64}/g)?.join('\n');
  return `-----BEGIN ${label}-----\n${lines}\n-----END ${label}-----`;
};
console.log('JWT_PUBLIC_KEY=');
console.log(toPem(spki, 'PUBLIC KEY'));
console.log('\nJWT_PRIVATE_KEY=');
console.log(toPem(pkcs8, 'PRIVATE KEY'));
