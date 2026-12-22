import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file: string) => readFileSync(join(root, file), 'utf8');
// Built from pieces so this file does not itself carry the old name.
const oldName = 'Roleplay' + 'Forge';
const oldHost = 'roleplay' + 'forge.vercel.app';

describe('PersonaKiln name check', () => {
  it('README points at the PersonaKiln live app and notes the former name', () => {
    const readme = read('README.md');
    expect(readme).toContain('https://personakiln.vercel.app');
    expect(readme).not.toContain(oldHost);
    expect(readme).toContain(`formerly ${oldName}`);
    // Frozen database name stays documented as-is.
    expect(readme).toContain(`${oldName}DB`);
  });

  it('current-facing docs carry the PersonaKiln name', () => {
    expect(read('docs/ARCHITECTURE.md')).toContain(`how PersonaKiln (formerly ${oldName}) is built`);
    expect(read('docs/PRODUCT_VISION.md')).toContain('# PersonaKiln: Product Vision');
    expect(read('docs/TESTING_STRATEGY.md')).toContain(
      'https://github.com/shashibuilds/PersonaKiln/actions'
    );
  });

  it('app shell, manifest and package metadata say PersonaKiln', () => {
    expect(read('index.html')).toContain('<title>PersonaKiln');
    expect(read('index.html')).toContain('content="PersonaKiln"');
    const vite = read('vite.config.ts');
    expect(vite).toContain("name: 'PersonaKiln'");
    expect(vite).toContain("short_name: 'PersonaKiln'");
    const pkg = JSON.parse(read('package.json')) as { name: string; description: string };
    expect(pkg.name).toBe('personakiln');
    expect(pkg.description).not.toContain(oldName);
    expect(JSON.parse(read('metadata.json')).name).toBe('PersonaKiln');
  });
});
