import type { GameId } from '../core/types';
import { api } from './api';

/**
 * Translate a localized in-game item copy into the English text the item
 * parser/trade filters understand. English copies bypass the local API; any
 * localization failure falls back to the original text so price checks never
 * break when the helper service is unavailable.
 */
export async function localizeItemForParsing(text: string, game?: GameId | null): Promise<string> {
  const normalized = text.replace(/\r\n?/g, '\n');
  // English copies always use the English Rarity label (localized clients use
  // their own label), so they can skip the local API round-trip.
  if (/^Rarity:/m.test(normalized)) return text;
  try {
    const result = await api.localizeItem({ text, game: game ?? undefined });
    return result.text || text;
  } catch {
    return text;
  }
}
