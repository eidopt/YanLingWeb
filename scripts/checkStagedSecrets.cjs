// Inspect only staged additions, never print matching content.
const { execFileSync } = require('node:child_process');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const files = git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').split('\0');
const keyPattern = /\bsk-[a-zA-Z0-9_-]{20,}|-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/;
for (const file of files.filter(Boolean)) {
  const env = /(^|\/)\.env(?:\.|$)/.test(file);
  const privateFile = /(^|\/)\.env(?:\..+)?\.local$|\.(?:key|p12|pfx)$/i.test(file);
  const patch = git('diff', '--cached', '--no-ext-diff', '--no-textconv', '--no-renames', '-U0', '--', file);
  const sensitive = patch.split('\n').some((line) => {
    if (!line.startsWith('+')) return false;
    if (keyPattern.test(line)) return true;
    if (!env) return false;
    const match = line.slice(1).match(/^\s*(?:export\s+)?([\w]+)\s*=\s*(.*)$/);
    if (!match) return false;
    const [, name, raw] = match;
    const value = raw.trim().replace(/^(['"])(.*)\1$/, '$2');
    if (!value) return false;
    if (name.endsWith('AI_IMAGE_GENERATION')) {
      return !/^(?:on|off|true|false|0|1|yes|no|placeholder|enabled|disabled)$/i.test(value);
    }
    return /(?:API_KEY|SECRET|PASSWORD|TOKEN|PRIVATE_KEY|DATABASE_URL)$/i.test(name);
  });
  if (privateFile || sensitive) {
    console.error('Possible credential in staged file: %s. Use runtime secrets or .env.*.local.', file);
    process.exitCode = 1;
  }
}
