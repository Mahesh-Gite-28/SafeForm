'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { describe, it } = require('node:test');

const { VAULT_KEYS, filterAllowedVaultKeys } = require('../src/config/vaultKeys');

const APP_REGISTRY_PATH = path.resolve(
  __dirname,
  '../../app/src/constants/vaultRegistry.ts',
);

/**
 * Extracts canonical Vault keys in declaration order from the `REGISTRY`
 * object in `app/src/constants/vaultRegistry.ts`.
 */
function readAppRegistryKeys() {
  const source = fs.readFileSync(APP_REGISTRY_PATH, 'utf8');
  const match = source.match(
    /const\s+REGISTRY\s*:\s*Record<VaultKey,\s*VaultFieldMeta>\s*=\s*\{([\s\S]*?)\n\};/,
  );

  assert.ok(match, 'Could not locate REGISTRY object in app/src/constants/vaultRegistry.ts');

  const body = match[1];
  const keys = [];
  const keyPattern = /^\s{2}([a-z0-9_]+):\s*\{/gm;
  let keyMatch = keyPattern.exec(body);

  while (keyMatch !== null) {
    keys.push(keyMatch[1]);
    keyMatch = keyPattern.exec(body);
  }

  return keys;
}

describe('vaultKeys registry sync', () => {
  it('matches app/src/constants/vaultRegistry.ts exactly (keys and order)', () => {
    const appKeys = readAppRegistryKeys();

    assert.ok(appKeys.length > 0, 'Expected app registry to contain Vault keys');
    assert.equal(new Set(appKeys).size, appKeys.length, 'App registry contains duplicate keys');
    assert.equal(
      new Set(VAULT_KEYS).size,
      VAULT_KEYS.length,
      'Server registry contains duplicate keys',
    );
    assert.deepStrictEqual([...VAULT_KEYS], appKeys);
  });

  it('filterAllowedVaultKeys returns only keys present in both lists, deduplicated', () => {
    const filtered = filterAllowedVaultKeys([
      'full_name',
      'not_a_real_key',
      'dob',
      'full_name',
      '__proto__',
      'constructor',
      'ifsc',
    ]);

    assert.deepStrictEqual(filtered, ['full_name', 'dob', 'ifsc']);
  });
});
