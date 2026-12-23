import { db } from '../db';

/** A saved test persona for Chat Preview: who the user is playing as. */
export interface UserPersona {
  id: string;
  name: string;
  description: string;
}

export interface UserPersonasState {
  personas: UserPersona[];
  activeId: string | null;
}

export const USER_PERSONAS_SETTING_KEY = 'chat_user_personas';

function parseUserPersonas(value: unknown): UserPersonasState {
  if (typeof value !== 'object' || value === null) {
    return { personas: [], activeId: null };
  }
  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.personas)) {
    return { personas: [], activeId: null };
  }
  const personas = record.personas.filter(
    (p): p is UserPersona =>
      typeof p === 'object' &&
      p !== null &&
      typeof (p as UserPersona).id === 'string' &&
      typeof (p as UserPersona).name === 'string' &&
      typeof (p as UserPersona).description === 'string'
  );
  const activeId =
    typeof record.activeId === 'string' && personas.some((p) => p.id === record.activeId)
      ? record.activeId
      : null;
  return { personas, activeId };
}

export async function loadUserPersonas(): Promise<UserPersonasState> {
  const rec = await db.settings.get(USER_PERSONAS_SETTING_KEY);
  return parseUserPersonas(rec?.value);
}

export async function saveUserPersonas(
  personas: UserPersona[],
  activeId: string | null
): Promise<void> {
  await db.settings.put({
    key: USER_PERSONAS_SETTING_KEY,
    value: { personas, activeId },
  });
}
