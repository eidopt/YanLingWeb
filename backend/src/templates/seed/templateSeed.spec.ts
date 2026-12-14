import { existsSync, readdirSync,readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  parseTemplateJsonSeed,
  validateImportedTemplateProfile,
} from '../templateJsonImport.helpers';
import { prepareTemplateLayoutForPersistence } from '../templateLayoutValidation';
import { TEMPLATE_SEED_DATA } from './templateSeed.data';

const root = join(__dirname, '../../../../mock');

function checkAssets(document: unknown) {
  const urls = JSON.stringify(document).matchAll(/"\/template-assets\/generated\/([^"]+)"/g);
  for (const [, relative] of urls) {
    expect(existsSync(join(root, 'assets', relative))).toBe(true);
  }
}

describe('Bundled templates', () => {
  it.each(TEMPLATE_SEED_DATA)('can seed $templateId without the JSON importer', (seed) => {
    checkAssets(prepareTemplateLayoutForPersistence(seed));
  });

  const files = readdirSync(root).filter((name) => name.endsWith('.json'));
  it.each(files)('imports %s with its editing profile and local images', (file) => {
    const issues: string[] = [];
    const seed = parseTemplateJsonSeed(JSON.parse(readFileSync(join(root, file), 'utf8')), issues);
    expect(issues).toEqual([]);
    if (!seed) {
      throw new Error(file);
    }
    const doc = prepareTemplateLayoutForPersistence({
      ...seed,
      requireGeneratedTemplateQuality: true,
    });
    checkAssets(doc);
    const config = join(root, 'configs', seed.templateId + '.generated.json');
    const profileGenerated = existsSync(config)
      ? (JSON.parse(readFileSync(config, 'utf8')) as Record<string, unknown>)
      : undefined;
    const result = validateImportedTemplateProfile(doc, { profileGenerated }, issues);
    expect(issues).toEqual([]);
    expect(result).not.toBeNull();
  });
});
