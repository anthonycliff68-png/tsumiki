import AsyncStorage from '@react-native-async-storage/async-storage';

import { type Draft, reviveDraft } from './onboardSave';

const KEY = 'tsumiki.onboard.draft';

// Storage that can't be read or written never blocks someone: they just start from the first question.
export const loadDraft = (today: number): Promise<Draft | null> => AsyncStorage.getItem(KEY).then((raw) => reviveDraft(raw, today)).catch(() => null);
export const saveDraft = (d: Draft) => void AsyncStorage.setItem(KEY, JSON.stringify(d)).catch(() => {});
export const clearDraft = () => void AsyncStorage.removeItem(KEY).catch(() => {});
