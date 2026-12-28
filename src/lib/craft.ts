import type { GameId } from '../core/types';
import { copyText } from './clipboard';
import { openExternalUrl } from './external';

export const CRAFT_OF_EXILE_POE2_URL = 'https://beta.craftofexile.com/?game=poe2';

export function craftOfExileUrl(game: GameId): string {
  return game === 'poe2' ? CRAFT_OF_EXILE_POE2_URL : 'https://www.craftofexile.com/?game=poe1';
}

/**
 * Craft of Exile's importer needs the in-game "Copy Item (Advanced)" text
 * (Ctrl+Alt+C): it carries modifier tiers, affix names and roll ranges. Plain
 * Ctrl+C text lacks those and is rejected by the importer.
 */
export function looksLikeAdvancedItemText(text: string): boolean {
  if (!text) return false;
  return (
    /\{[^}\n]*Modifier[^}\n]*\}/i.test(text) ||
    /\(\s*\d+(?:\.\d+)?\s*[-–—]\s*\d+(?:\.\d+)?\s*\)/.test(text)
  );
}

export async function copyItemForCraftOfExile(
  rawText: string,
  game: GameId,
): Promise<{ copied: boolean; url: string }> {
  const url = craftOfExileUrl(game);
  const copied = await copyText(rawText);
  if (copied) openExternalUrl(url);
  return { copied, url };
}
