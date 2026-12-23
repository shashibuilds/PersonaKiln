// @vitest-environment jsdom
import '../test/setup';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db';
import {
  loadUserPersonas,
  saveUserPersonas,
  USER_PERSONAS_SETTING_KEY,
} from '../src/utils/userPersonas';

describe('user persona presets', () => {
  beforeEach(async () => {
    await db.settings.clear();
  });

  it('persists presets and the active selection in db.settings', async () => {
    const personas = [
      { id: 'a', name: 'Rowan', description: 'A retired lighthouse keeper.' },
      { id: 'b', name: 'Jae', description: 'A starship mechanic.' },
    ];
    await saveUserPersonas(personas, 'b');

    const stored = await db.settings.get(USER_PERSONAS_SETTING_KEY);
    expect(stored?.value).toEqual({ personas, activeId: 'b' });

    const loaded = await loadUserPersonas();
    expect(loaded).toEqual({ personas, activeId: 'b' });
  });

  it('returns an empty state when nothing is stored or the value is malformed', async () => {
    expect(await loadUserPersonas()).toEqual({ personas: [], activeId: null });
    await db.settings.put({ key: USER_PERSONAS_SETTING_KEY, value: { personas: 'nope' } });
    expect(await loadUserPersonas()).toEqual({ personas: [], activeId: null });
  });
});
