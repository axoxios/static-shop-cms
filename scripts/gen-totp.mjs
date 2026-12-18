#!/usr/bin/env node
/**
 * Generate one or more TOTP Base32 secrets, otpauth:// URIs, and terminal QR codes.
 * Prints directly to stdout — does NOT write any file to disk.
 *
 * Usage:
 *   npm install
 *   node gen-totp.mjs --count 2 --issuer "StaticShopCMS" --label "admin"
 */
import * as OTPAuth from 'otpauth';
import qrcode from 'qrcode-terminal';

function parseArgs(argv) {
  let count = 1;
  let issuer = 'StaticShopCMS';
  let label = 'admin';

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--count' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[++i], 10);
      if (Number.isInteger(parsed) && parsed > 0 && parsed <= 10) {
        count = parsed;
      }
    } else if (arg === '--issuer' && argv[i + 1]) {
      issuer = argv[++i];
    } else if (arg === '--label' && argv[i + 1]) {
      label = argv[++i];
    }
  }
  return { count, issuer, label };
}

const { count, issuer, label } = parseArgs(process.argv.slice(2));
const secrets = [];

for (let i = 1; i <= count; i++) {
  const accountLabel = count === 1 ? label : `${label}-${i}`;
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer,
    label: accountLabel,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });

  const base32 = secret.base32;
  const uri = totp.toString();
  secrets.push(base32);

  console.log(`\n=== Thiết bị / Admin #${i} (${accountLabel}) ===`);
  console.log(`Base32 Secret : ${base32}`);
  console.log(`otpauth URI   : ${uri}`);
  console.log('QR Code:');
  qrcode.generate(uri, { small: true });
}

console.log('\n=== Chuỗi CSV để dán vào wrangler secret put TOTP_SECRETS ===');
console.log(secrets.join(','));
console.log('');
