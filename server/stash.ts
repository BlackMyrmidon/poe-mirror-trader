import { httpJson, UpstreamError } from './http';

export interface StashTabInfo {
  index: number;
  name: string;
  type?: string;
}

export interface StashImportItem {
  id: string;
  name: string;
  baseType: string;
  typeLine: string;
  rarity: string;
  icon?: string;
  stackSize: number;
  w: number;
  h: number;
  x?: number;
  y?: number;
  properties: Array<{ label: string; value: string }>;
}

export interface StashImportResult {
  accountName: string;
  league: string;
  tabName?: string;
  tabs: StashTabInfo[];
  items: StashImportItem[];
}

const FRAME_RARITY: Record<number, string> = {
  0: 'Normal',
  1: 'Magic',
  2: 'Rare',
  3: 'Unique',
  4: 'Gem',
  5: 'Currency',
  6: 'Divination Card',
  8: 'Prophecy',
  9: 'Unique',
};

function detectRarity(item: any): string {
  if (typeof item.rarity === 'string' && item.rarity) return item.rarity;
  const frame = Number(item.frameType);
  if (frame === 3 && item.foilVariation != null) return 'Unique';
  return FRAME_RARITY[frame] ?? 'Normal';
}

function normalizeStashItem(item: any, index: number): StashImportItem {
  const props: Array<{ label: string; value: string }> = [];
  if (Array.isArray(item.properties)) {
    for (const p of item.properties) {
      if (!p || typeof p !== 'object') continue;
      const label = String(p.name ?? '');
      const value = Array.isArray(p.values)
        ? p.values
            .map((v: any) => (Array.isArray(v) ? String(v[0] ?? '') : String(v ?? '')))
            .filter(Boolean)
            .join(', ')
        : '';
      if (label && value) props.push({ label, value });
    }
  }
  const name = String(item.name || item.typeLine || 'Unknown item');
  return {
    id: String(item.id ?? index),
    name,
    baseType: String(item.baseType ?? item.typeLine ?? ''),
    typeLine: String(item.typeLine ?? item.baseType ?? ''),
    rarity: detectRarity(item),
    icon: typeof item.icon === 'string' ? item.icon : undefined,
    stackSize: Number.isFinite(Number(item.stackSize)) && Number(item.stackSize) > 0 ? Number(item.stackSize) : 1,
    w: Number(item.w) || 1,
    h: Number(item.h) || 1,
    x: Number.isFinite(Number(item.x)) ? Number(item.x) : undefined,
    y: Number.isFinite(Number(item.y)) ? Number(item.y) : undefined,
    properties: props,
  };
}

/**
 * Import a Path of Exile 1 stash tab using the official character-window API.
 * The POESESSID is used for this single upstream request only and is never
 * cached, logged, or stored by the server.
 */
export async function importPoe1Stash(input: {
  accountName?: unknown;
  league?: unknown;
  tabIndex?: unknown;
  poesessid?: unknown;
}): Promise<StashImportResult> {
  const accountName = String(input.accountName ?? '').trim();
  const league = String(input.league ?? '').trim();
  const tabIndex = Math.max(0, Math.min(500, Number(input.tabIndex ?? 0) || 0));
  const poesessid = String(input.poesessid ?? '').trim();
  if (!accountName) throw new UpstreamError('Account name is required.', 400);
  if (!league) throw new UpstreamError('League is required.', 400);
  if (!poesessid) {
    throw new UpstreamError(
      'A POESESSID is required for the official stash API. You can find it in a pathofexile.com cookie after logging in.',
      400,
    );
  }
  if (/[\r\n;]/.test(poesessid) || poesessid.length > 200) {
    throw new UpstreamError('POESESSID looks invalid.', 400);
  }
  const url =
    `https://www.pathofexile.com/character-window/get-stash-items?league=${encodeURIComponent(league)}` +
    `&tabs=1&tabIndex=${tabIndex}&accountName=${encodeURIComponent(accountName)}&realm=pc`;
  const { data } = await httpJson<any>(url, {
    headers: {
      Cookie: `POESESSID=${poesessid}`,
      Referer: 'https://www.pathofexile.com/my-account',
      Origin: 'https://www.pathofexile.com',
    },
  });
  if (!data || !Array.isArray(data.items)) {
    const message = typeof data?.error?.message === 'string' ? data.error.message : 'Unexpected stash response.';
    throw new UpstreamError(`Stash import failed: ${message}`, 502);
  }
  const tabs: StashTabInfo[] = Array.isArray(data.tabs)
    ? data.tabs.map((t: any, i: number) => ({
        index: Number.isFinite(Number(t.i)) ? Number(t.i) : i,
        name: String(t.n ?? `Tab ${i + 1}`),
        type: typeof t.type === 'string' ? t.type : undefined,
      }))
    : [];
  const tab = tabs.find((t) => t.index === tabIndex);
  return {
    accountName,
    league,
    tabName: tab?.name,
    tabs,
    items: (data.items as any[]).map((it, i) => normalizeStashItem(it, i)),
  };
}
