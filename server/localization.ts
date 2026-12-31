import deData from './localization/data/de.json';
import esData from './localization/data/es.json';
import frData from './localization/data/fr.json';
import jaData from './localization/data/ja.json';
import koData from './localization/data/ko.json';
import ptData from './localization/data/pt.json';
import ruData from './localization/data/ru.json';
import thData from './localization/data/th.json';
import zhHantData from './localization/data/zh-Hant.json';
import koStats from './localization/data/ko-stats.json';
import { CLIENT_STRINGS, type ClientLanguage } from '../src/core/localization/clientStrings';
import { detectGame } from '../src/core/itemParser';
import { canonicalStatText } from '../src/core/stats';
import type { GameId } from '../src/core/types';
import { cache } from './cache';
import { httpJson } from './http';

export type ItemLanguage = ClientLanguage;
export type LocalizedItemResult = {
  language: ItemLanguage;
  game: GameId | null;
  text: string;
  translated: boolean;
};

interface ItemNameMaps {
  bases: Record<string, string>;
  gems: Record<string, string>;
  uniques: Record<string, string>;
}

interface LanguageData {
  items: Record<GameId, ItemNameMaps>;
  classes: Record<GameId, Record<string, string>>;
  labels: Record<string, string>;
  requirements: { level: string[]; str: string[]; dex: string[]; int: string[] };
}

const LANGUAGE_DATA: Record<Exclude<ClientLanguage, 'en'>, LanguageData> = {
  de: deData as unknown as LanguageData,
  es: esData as unknown as LanguageData,
  fr: frData as unknown as LanguageData,
  ja: jaData as unknown as LanguageData,
  ko: koData as unknown as LanguageData,
  pt: ptData as unknown as LanguageData,
  ru: ruData as unknown as LanguageData,
  th: thData as unknown as LanguageData,
  'zh-Hant': zhHantData as unknown as LanguageData,
};

export const LOCALIZED_LANGUAGES = Object.keys(LANGUAGE_DATA) as Array<Exclude<ClientLanguage, 'en'>>;

const TRADE_HOSTS: Record<Exclude<ClientLanguage, 'en' | 'ko'>, string> = {
  de: 'de.pathofexile.com',
  es: 'es.pathofexile.com',
  fr: 'fr.pathofexile.com',
  ja: 'jp.pathofexile.com',
  pt: 'br.pathofexile.com',
  ru: 'ru.pathofexile.com',
  th: 'th.pathofexile.com',
  'zh-Hant': 'pathofexile.tw',
};

const NON_RANGE_PAREN_RE = /^\s*(?!\d+(?:\.\d+)?\s*[-\u2013\u2014]\s*\d+(?:\.\d+)?\s*$)[^()]+\s*$/;

function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+$/gm, '')
    .trim();
}

function stripTrailingAnnotations(line: string): string {
  let work = line.trim();
  for (let i = 0; i < 3; i++) {
    const match = work.match(/\s*\(([^()]*)\)\s*$/);
    if (!match || !NON_RANGE_PAREN_RE.test(match[1])) break;
    work = work.slice(0, match.index).trimEnd();
  }
  return work;
}

function normalizeLookup(value: string): string {
  return value
    .trim()
    .replace(/\s*:\s*$/, '')
    .trim();
}

function splitColonLine(line: string): { label: string; value: string } | null {
  const match = line.match(/^(.{1,60}?)\s*:\s*(.*)$/);
  if (!match) return null;
  return { label: match[1].trim(), value: match[2].trim() };
}

function lookupLabel(data: LanguageData, label: string): string | undefined {
  const normalized = normalizeLookup(label);
  return data.labels[normalized] ?? data.labels[label.trim()] ?? data.labels[label];
}

const RARITY_VALUES: Record<string, string> = {
  normal: 'Normal',
  magic: 'Magic',
  rare: 'Rare',
  unique: 'Unique',
  gem: 'Gem',
  currency: 'Currency',
  'divination card': 'Divination Card',
  quest: 'Quest',
};

function translateRarityValue(data: LanguageData, value: string): string {
  const normalized = normalizeLookup(value);
  const localized = data.labels[normalized] ?? data.labels[value.trim()];
  if (localized) return localized;
  return RARITY_VALUES[normalized.toLowerCase()] ?? normalized;
}

function lookupFullLine(data: LanguageData, line: string): string | undefined {
  const trimmed = line.trim().replace(/\.$/, '');
  return data.labels[trimmed] ?? data.labels[line.trim()];
}

function lookupClassName(data: LanguageData, value: string, gameHint?: GameId | null): string | undefined {
  const key = value.trim();
  const order: GameId[] = gameHint ? [gameHint, gameHint === 'poe1' ? 'poe2' : 'poe1'] : ['poe2', 'poe1'];
  for (const game of order) {
    const hit = data.classes[game]?.[key];
    if (hit) return hit;
  }
  return undefined;
}

function lookupItemName(
  data: LanguageData,
  kind: 'bases' | 'gems' | 'uniques',
  value: string,
  gameHint?: GameId | null,
): string | undefined {
  const key = value.trim();
  const order: GameId[] = gameHint ? [gameHint, gameHint === 'poe1' ? 'poe2' : 'poe1'] : ['poe2', 'poe1'];
  for (const game of order) {
    const hit = data.items[game]?.[kind]?.[key];
    if (hit) return hit;
  }
  return undefined;
}

function replaceMagicBase(data: LanguageData, line: string, gameHint?: GameId | null): string {
  const exact = lookupItemName(data, 'bases', line, gameHint) ?? lookupItemName(data, 'gems', line, gameHint);
  if (exact) return exact;
  const games: GameId[] = gameHint ? [gameHint] : ['poe2', 'poe1'];
  let bestKey = '';
  let bestEnglish = '';
  for (const game of games) {
    const maps = data.items[game];
    for (const map of [maps.bases, maps.gems]) {
      for (const [key, english] of Object.entries(map)) {
        if (key.length <= bestKey.length) continue;
        if (!line.includes(key)) continue;
        bestKey = key;
        bestEnglish = english;
      }
    }
  }
  if (!bestKey) return line;
  return line.split(bestKey).join(bestEnglish);
}

function detectLanguage(text: string): ItemLanguage {
  const lines = normalizeText(text).split('\n').slice(0, 8);
  const candidateLabels = new Set<string>();
  for (const line of lines) {
    const parts = splitColonLine(line);
    if (parts) candidateLabels.add(parts.label.toLowerCase());
    else if (line.trim()) candidateLabels.add(line.trim().toLowerCase());
  }
  if (candidateLabels.has('rarity') || candidateLabels.has('item class')) return 'en';
  for (const language of LOCALIZED_LANGUAGES) {
    const data = LANGUAGE_DATA[language];
    for (const [localized, english] of Object.entries(data.labels)) {
      if (english !== 'Rarity' && english !== 'Item Class') continue;
      if (candidateLabels.has(localized.toLowerCase())) return language;
    }
  }
  return 'en';
}

// ---------------------------------------------------------------------------
// Stat-mod templates
// ---------------------------------------------------------------------------

const TOKEN_SOURCE = String.raw`[+-]?\d[\d,]*(?:\.\d+)?(?:\(\d+(?:\.\d+)?\s*[-\u2013\u2014]\s*\d+(?:\.\d+)?\))?`;

interface CompiledTemplate {
  regex: RegExp;
  placeholderByGroup: number[];
  englishTemplate: string;
}

interface TemplatePair {
  local: string;
  english: string;
  compiled?: CompiledTemplate | null;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function braceTemplateToHash(template: string): string {
  return template.replace(/\{\d+\}/g, '#');
}

function hashTemplateToBrace(template: string): string {
  let index = 0;
  return template.replace(/#/g, () => `{${index++}}`);
}

function canonicalTemplateKey(template: string): string {
  return canonicalStatText(braceTemplateToHash(template));
}

function compileTemplate(pair: TemplatePair): CompiledTemplate | null {
  if (pair.compiled !== undefined) return pair.compiled;
  const parts = pair.local.split(/\{(\d+)\}/g);
  const literals: string[] = [];
  const placeholders: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) literals.push(parts[i]);
    else placeholders.push(Number(parts[i]));
  }
  let source = '^';
  const placeholderByGroup: number[] = [];
  for (let i = 0; i < literals.length; i++) {
    const literal = escapeRegExp(literals[i]).replace(/[ \t]+/g, '\\s+');
    source += literal;
    if (i < placeholders.length) {
      source += `(${TOKEN_SOURCE})`;
      placeholderByGroup.push(placeholders[i]);
    }
  }
  source += '$';
  let regex: RegExp;
  try {
    regex = new RegExp(source);
  } catch {
    pair.compiled = null;
    return null;
  }
  pair.compiled = { regex, placeholderByGroup, englishTemplate: pair.english };
  return pair.compiled;
}

function renderEnglishTemplate(template: string, tokens: Map<number, string>): string | null {
  let output = '';
  let last = 0;
  const re = /\{(\d+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(template))) {
    output += template.slice(last, match.index);
    const index = Number(match[1]);
    const token = tokens.get(index);
    if (token === undefined) return null;
    const hasTemplatePlus = output.endsWith('+');
    const hasTemplateMinus = output.endsWith('-');
    const tokenHasSign = token.startsWith('+') || token.startsWith('-');
    if (hasTemplatePlus && tokenHasSign) {
      output = output.slice(0, -1) + token;
    } else if (hasTemplateMinus && token.startsWith('-')) {
      output = output.slice(0, -1) + token;
    } else if (hasTemplateMinus && token.startsWith('+')) {
      output = output.slice(0, -1) + token;
    } else {
      output += token;
    }
    last = match.index + match[0].length;
  }
  output += template.slice(last);
  return output;
}

function matchTemplate(pair: TemplatePair, line: string): string | null {
  const compiled = compileTemplate(pair);
  if (!compiled) return null;
  const match = compiled.regex.exec(line);
  if (!match) return null;
  const tokens = new Map<number, string>();
  for (let i = 0; i < compiled.placeholderByGroup.length; i++) {
    tokens.set(compiled.placeholderByGroup[i], match[i + 1]);
  }
  return renderEnglishTemplate(compiled.englishTemplate, tokens);
}

interface StatTranslator {
  byKey: Map<string, TemplatePair[]>;
  exact: Map<string, string>;
  translate(line: string): string | null;
}

function createStatTranslator(
  pairs: Array<[string, string]>,
  exactPairs: Array<[string, string]> = [],
): StatTranslator {
  const byKey = new Map<string, TemplatePair[]>();
  const exact = new Map<string, string>();
  for (const [localRaw, englishRaw] of pairs) {
    const local = localRaw.trim();
    const english = englishRaw.trim();
    if (!local || !english) continue;
    const key = canonicalTemplateKey(local);
    if (!key) continue;
    const pair: TemplatePair = { local, english };
    const bucket = byKey.get(key);
    if (bucket) {
      if (!bucket.some((p) => p.local === local && p.english === english)) bucket.push(pair);
    } else {
      byKey.set(key, [pair]);
    }
  }
  for (const [localRaw, englishRaw] of exactPairs) {
    const local = localRaw.trim();
    const english = englishRaw.trim();
    if (!local || !english) continue;
    if (!exact.has(local)) exact.set(local, english);
  }
  return {
    byKey,
    exact,
    translate(line: string) {
      const trimmed = line.trim();
      const candidatesToTry = [stripTrailingAnnotations(trimmed)];
      if (candidatesToTry[0] !== trimmed) candidatesToTry.push(trimmed);
      for (const candidate of candidatesToTry) {
        const key = canonicalStatText(candidate);
        const bucket = byKey.get(key);
        if (bucket) {
          for (const pair of bucket) {
            const rendered = matchTemplate(pair, candidate);
            if (rendered) return rendered;
          }
        }
        const exactHit = exact.get(candidate) ?? exact.get(trimmed);
        if (exactHit) return exactHit;
      }
      return null;
    },
  };
}

const statTranslatorPromises = new Map<string, Promise<StatTranslator>>();

function bundledKoreanTranslator(game: GameId): StatTranslator {
  const pack = (
    koStats as unknown as Record<GameId, { templates: Array<[string, string]>; exact: Array<[string, string]> }>
  )[game];
  return createStatTranslator(pack?.templates ?? [], pack?.exact ?? []);
}

function visibleTradeText(text: string): string {
  return text.replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1');
}

async function fetchTradeStatsMap(game: GameId, host: string | null): Promise<Map<string, string>> {
  const basePath = game === 'poe1' ? 'trade' : 'trade2';
  const baseUrl = host ? `https://${host}` : 'https://www.pathofexile.com';
  const { data } = await httpJson<{
    result?: Array<{ entries?: Array<{ id: string; text: string }> }>;
  }>(`${baseUrl}/api/${basePath}/data/stats`);
  const map = new Map<string, string>();
  for (const group of data.result ?? []) {
    for (const entry of group.entries ?? []) {
      if (entry?.id && typeof entry.text === 'string') map.set(entry.id, entry.text);
    }
  }
  return map;
}

export async function loadStatTranslator(
  language: Exclude<ClientLanguage, 'en'>,
  game: GameId,
): Promise<StatTranslator> {
  if (language === 'ko') return bundledKoreanTranslator(game);
  const key = `${language}:${game}`;
  const existing = statTranslatorPromises.get(key);
  if (existing) return existing;
  const promise = (async () => {
    const host = TRADE_HOSTS[language as keyof typeof TRADE_HOSTS];
    const { value: cached } = await cache.getOrSet(
      `loc:stats:${language}:${game}`,
      24 * 60 * 60 * 1000,
      async () => {
        const [english, localized] = await Promise.all([
          fetchTradeStatsMap(game, null),
          fetchTradeStatsMap(game, host),
        ]);
        const pairs: Array<[string, string]> = [];
        for (const [id, localText] of localized) {
          const englishText = english.get(id);
          if (!englishText) continue;
          const local = visibleTradeText(localText);
          const en = visibleTradeText(englishText);
          const localBrace = hashTemplateToBrace(local);
          const enBrace = hashTemplateToBrace(en);
          const localCount = (localBrace.match(/\{\d+\}/g) ?? []).length;
          const enCount = (enBrace.match(/\{\d+\}/g) ?? []).length;
          if (localCount !== enCount) continue;
          pairs.push([localBrace, enBrace]);
        }
        return pairs;
      },
      { staleMs: 7 * 24 * 60 * 60 * 1000 },
    );
    return createStatTranslator(cached);
  })().catch((error) => {
    statTranslatorPromises.delete(key);
    throw error;
  });
  statTranslatorPromises.set(key, promise);
  return promise;
}

// ---------------------------------------------------------------------------
// Requirements / metadata sections
// ---------------------------------------------------------------------------

function escapeRegExpText(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function translateRequirements(
  lines: string[],
  data: LanguageData,
  language: Exclude<ClientLanguage, 'en'>,
): string[] | null {
  const first = lines[0]?.trim() ?? '';
  if (!first) return null;
  const exiled = CLIENT_STRINGS[language];
  // PoE 2 "Requires: Level 65, 45 Str" style one-line requirements.
  let requiresPattern: RegExp | null = null;
  try {
    requiresPattern = new RegExp(exiled.patterns.REQUIRES_LINE);
  } catch {
    requiresPattern = null;
  }
  if (requiresPattern) {
    const match = requiresPattern.exec(first);
    if (match) {
      const groups = match.groups ?? {};
      const parts: string[] = [];
      if (groups.level) parts.push(`Level ${groups.level}`);
      if (groups.str) parts.push(`${groups.str} Str`);
      if (groups.dex) parts.push(`${groups.dex} Dex`);
      if (groups.int) parts.push(`${groups.int} Int`);
      if (parts.length) return [`Requires: ${parts.join(', ')}`];
    }
  }
  const firstParts = splitColonLine(first);
  const translatedLabel = firstParts ? lookupLabel(data, firstParts.label) : lookupFullLine(data, first);
  const requirementHeader =
    translatedLabel === 'Requirements' ||
    normalizeLookup(first) === normalizeLookup(CLIENT_STRINGS[language].texts.REQUIREMENTS ?? '') ||
    /^requirements$/i.test(normalizeLookup(first));
  const req = data.requirements;
  const wordToAttr = (label: string): string | null => {
    const lower = label.trim().toLowerCase();
    if (req.level.some((w) => w.toLowerCase() === lower) || lower === 'level') return 'Level';
    if (req.str.some((w) => w.toLowerCase() === lower) || lower === 'str' || lower === 'strength') return 'Str';
    if (req.dex.some((w) => w.toLowerCase() === lower) || lower === 'dex' || lower === 'dexterity') return 'Dex';
    if (req.int.some((w) => w.toLowerCase() === lower) || lower === 'int' || lower === 'intelligence') return 'Int';
    return null;
  };
  const inlineRequires = (rest: string): string => {
    let work = rest
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const replacements: Array<{ words: string[]; english: string }> = [
      { words: [...req.level, 'Level'], english: 'Level' },
      { words: [...req.str, 'Strength', 'Str'], english: 'Str' },
      { words: [...req.dex, 'Dexterity', 'Dex'], english: 'Dex' },
      { words: [...req.int, 'Intelligence', 'Int'], english: 'Int' },
    ];
    for (const { words, english } of replacements) {
      for (const word of [...words].sort((a, b) => b.length - a.length)) {
        if (!word) continue;
        if (word.toLowerCase() === english.toLowerCase()) continue;
        work = work.replace(new RegExp(escapeRegExpText(word), 'gi'), english);
      }
    }
    return `Requires: ${work}`;
  };
  const isRequires =
    translatedLabel === 'Requires' ||
    (firstParts &&
      normalizeLookup(firstParts.label).toLowerCase() ===
        normalizeLookup(CLIENT_STRINGS[language].texts.REQUIRES ?? '').toLowerCase());
  if (!requirementHeader && isRequires) {
    const rest = firstParts
      ? firstParts.value
      : first.replace(new RegExp(`^${escapeRegExpText(lookupFullLine(data, first) ?? first)}\\s*[:：]?\\s*`), '');
    return [inlineRequires(rest)];
  }
  if (!requirementHeader) return null;
  const out: string[] = ['Requirements:'];
  for (const rawLine of lines.slice(1)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = splitColonLine(line);
    if (parts) {
      const attr = wordToAttr(parts.label) ?? wordToAttr(lookupLabel(data, parts.label) ?? '');
      if (attr) {
        const value = parts.value.replace(/\s*\([^)]*\)\s*/g, '').trim();
        out.push(`${attr}: ${value}`);
        continue;
      }
    }
    // Some clients omit the colon ("Stufe 64" / "Stärke 121").
    let converted = false;
    for (const [words, english] of [
      [req.level, 'Level'],
      [req.str, 'Str'],
      [req.dex, 'Dex'],
      [req.int, 'Int'],
    ] as const) {
      for (const word of words) {
        const re = new RegExp(`^${escapeRegExpText(word)}\\s*[:：]?\\s*(\\d[\\d,]*)`, 'i');
        const match = re.exec(line);
        if (match) {
          out.push(`${english}: ${match[1]}`);
          converted = true;
          break;
        }
      }
      if (converted) break;
    }
    if (!converted) out.push(line);
  }
  return out;
}

function translateMetadataLine(line: string, data: LanguageData, language: Exclude<ClientLanguage, 'en'>): string {
  const trimmed = line.trim();
  if (!/^\{.*\}$/.test(trimmed)) return line;
  let inner = trimmed.slice(1, -1).trim();
  // Replace the localized modifier type labels with English parser terms.
  const replacements = Object.entries(data.labels)
    .filter(([, english]) =>
      /^(?:Prefix Modifier|Suffix Modifier|Implicit Modifier|Enhancement|Corruption Enhancement|Crafted|Fractured|Desecrated|Unique Modifier|Vaal Unique Modifier|Desecrated Prefix|Desecrated Suffix|Veiled Prefix|Veiled Suffix)$/.test(
        english,
      ),
    )
    .sort((a, b) => b[0].length - a[0].length);
  for (const [localized, english] of replacements) {
    if (inner.includes(localized)) inner = inner.split(localized).join(english);
  }
  // French metadata uses guillemets around the affix name.
  inner = inner.replace(/«([^»]*)»/g, '"$1"');
  const pattern = CLIENT_STRINGS[language].patterns.MODIFIER_LINE ?? '';
  const tierWord = pattern.match(/\(([^()]+?)\s*:\s*\(\?<tier>/)?.[1]?.trim();
  const rankWord = pattern.match(/\(([^()]+?)\s*:\s*\(\?<rank>/)?.[1]?.trim();
  if (tierWord) {
    const re = new RegExp(`\\(\\s*${escapeRegExpText(tierWord)}\\s*[:：]\\s*(\\d+)\\s*\\)`, 'g');
    inner = inner.replace(re, '(Tier: $1)');
  }
  if (rankWord) {
    const re = new RegExp(`\\(\\s*${escapeRegExpText(rankWord)}\\s*[:：]\\s*(\\d+)\\s*\\)`, 'g');
    inner = inner.replace(re, '(Rank: $1)');
  }
  return `{ ${inner} }`;
}

// ---------------------------------------------------------------------------
// Main item translation
// ---------------------------------------------------------------------------

interface PendingLine {
  text: string;
  isMod: boolean;
  raw: string;
}

function splitRawSections(text: string): Array<{ lines: string[]; separator: boolean }> {
  // Keep separators so the output matches the original item layout.
  const out: Array<{ lines: string[]; separator: boolean }> = [];
  let current: string[] = [];
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (/^-{6,}$/.test(line)) {
      if (current.length) {
        out.push({ lines: current, separator: false });
        current = [];
      }
      out.push({ lines: [line], separator: true });
    } else if (line.length > 0) {
      current.push(line);
    }
  }
  if (current.length) out.push({ lines: current, separator: false });
  return out;
}

function translateHeaderNames(nameLines: string[], rarity: string, data: LanguageData, game: GameId | null): string[] {
  if (!nameLines.length) return nameLines;
  if (rarity === 'unique') {
    return nameLines.map((line, index) => {
      if (index === 0) return lookupItemName(data, 'uniques', line, game) ?? line;
      return replaceMagicBase(data, line, game);
    });
  }
  if (rarity === 'rare') {
    return nameLines.map((line, index) => (index === 0 ? line : replaceMagicBase(data, line, game)));
  }
  if (rarity === 'magic') {
    return nameLines.map((line) => replaceMagicBase(data, line, game));
  }
  return nameLines.map((line, index) => {
    if (index === 0) {
      return (
        lookupItemName(data, 'gems', line, game) ??
        lookupItemName(data, 'bases', line, game) ??
        lookupItemName(data, 'uniques', line, game) ??
        replaceMagicBase(data, line, game)
      );
    }
    return replaceMagicBase(data, line, game);
  });
}

export async function localizeItemText(
  rawInput: string,
  opts?: { game?: GameId | null; language?: ClientLanguage },
): Promise<LocalizedItemResult> {
  const text = normalizeText(rawInput ?? '');
  if (!text) return { language: 'en', game: opts?.game ?? null, text: '', translated: false };
  const language = opts?.language && opts.language !== 'en' ? opts.language : detectLanguage(text);
  if (language === 'en') {
    const detected = detectGame(text) ?? opts?.game ?? null;
    return { language: 'en', game: detected, text, translated: false };
  }
  const data = LANGUAGE_DATA[language as Exclude<ClientLanguage, 'en'>];
  if (!data) return { language: 'en', game: opts?.game ?? null, text, translated: false };

  const sections = splitRawSections(text);
  if (!sections.length) return { language, game: opts?.game ?? null, text, translated: false };

  const sectionState: Array<{ separator: boolean; pending: PendingLine[] }> = [];
  let rarity = '';
  let headerIndex = -1;

  for (let s = 0; s < sections.length; s++) {
    const section = sections[s];
    if (section.separator) {
      sectionState.push({
        separator: true,
        pending: [{ text: section.lines[0], isMod: false, raw: section.lines[0] }],
      });
      continue;
    }
    const lines = section.lines;
    if (headerIndex < 0) {
      headerIndex = s;
      const pending: PendingLine[] = [];
      const rarityLabel = normalizeLookup(CLIENT_STRINGS[language].texts.RARITY ?? '').toLowerCase();
      const classLabel = normalizeLookup(CLIENT_STRINGS[language].texts.ITEM_CLASS ?? '').toLowerCase();
      for (const line of lines) {
        const parts = splitColonLine(line);
        if (parts) {
          const englishLabel = lookupLabel(data, parts.label);
          const normalizedPartLabel = normalizeLookup(parts.label).toLowerCase();
          if (englishLabel === 'Item Class' || (classLabel && normalizedPartLabel === classLabel)) {
            const value = lookupClassName(data, parts.value, opts?.game) ?? parts.value;
            pending.push({ text: `Item Class: ${value}`, isMod: false, raw: line });
            continue;
          }
          if (englishLabel === 'Rarity' || (rarityLabel && normalizedPartLabel === rarityLabel)) {
            const value = translateRarityValue(data, parts.value);
            rarity = value.toLowerCase();
            pending.push({ text: `Rarity: ${value}`, isMod: false, raw: line });
            continue;
          }
          if (englishLabel) {
            pending.push({ text: `${englishLabel}: ${parts.value}`, isMod: false, raw: line });
            continue;
          }
        }
        pending.push({ text: line, isMod: false, raw: line });
      }
      sectionState.push({ separator: false, pending });
      // Stash header name markers so the second pass knows which entries need names.
      (sectionState[sectionState.length - 1] as { headerNames?: number[] }).headerNames = pending
        .map((p, idx) => (p.text === p.raw && !splitColonLine(p.raw) ? idx : -1))
        .filter((idx) => idx >= 0);
      continue;
    }

    const requirements = translateRequirements(lines, data, language);
    if (requirements) {
      sectionState.push({
        separator: false,
        pending: requirements.map((line) => ({ text: line, isMod: false, raw: line })),
      });
      continue;
    }

    const pending: PendingLine[] = [];
    for (const line of lines) {
      if (/^\{.*\}$/.test(line.trim())) {
        pending.push({ text: translateMetadataLine(line, data, language), isMod: false, raw: line });
        continue;
      }
      const parts = splitColonLine(line);
      if (parts) {
        const englishLabel = lookupLabel(data, parts.label);
        if (englishLabel) {
          // Rarity lines should not normally appear outside the header, but
          // translate the value if one does.
          const value = englishLabel === 'Rarity' ? translateRarityValue(data, parts.value) : parts.value;
          pending.push({ text: `${englishLabel}: ${value}`, isMod: false, raw: line });
          continue;
        }
      }
      // Localized Unidentified pattern (may include a tier suffix).
      try {
        if (new RegExp(CLIENT_STRINGS[language].patterns.UNIDENTIFIED ?? '^$').test(line.trim())) {
          pending.push({ text: 'Unidentified', isMod: false, raw: line });
          continue;
        }
      } catch {
        // ignore invalid pattern
      }
      const full = lookupFullLine(data, line);
      if (full) {
        pending.push({ text: full, isMod: false, raw: line });
        continue;
      }
      pending.push({ text: line, isMod: true, raw: line });
    }
    sectionState.push({ separator: false, pending });
  }

  // Detect the game from the already-translated fixed lines (labels, class,
  // requirements, properties) before choosing the game-specific name maps.
  const probeLines: string[] = [];
  for (const section of sectionState) {
    for (const line of section.pending) {
      if (line.isMod) continue;
      probeLines.push(line.text);
    }
  }
  const gameDetected = detectGame(probeLines.join('\n')) ?? opts?.game ?? null;

  // Now translate the header names and any remaining mod lines.
  for (let i = 0; i < sectionState.length; i++) {
    const section = sectionState[i];
    if (section.separator) continue;
    const headerNames = (section as { headerNames?: number[] }).headerNames;
    if (headerNames) {
      const names = headerNames.map((idx) => section.pending[idx].raw);
      const translated = translateHeaderNames(names, rarity, data, gameDetected);
      headerNames.forEach((idx, k) => {
        section.pending[idx].text = translated[k];
      });
    }
    for (const line of section.pending) {
      if (!line.isMod) continue;
      const raw = line.raw;
      const candidates: GameId[] = gameDetected ? [gameDetected] : ['poe1', 'poe2'];
      let translated: string | null = null;
      let used: GameId | null = null;
      for (const game of candidates) {
        let translator: StatTranslator;
        try {
          translator = await loadStatTranslator(language, game);
        } catch {
          continue;
        }
        const result = translator.translate(raw);
        if (result) {
          translated = result;
          used = game;
          break;
        }
      }
      if (translated) {
        line.text = translated;
        line.isMod = false;
        if (!gameDetected && used) {
          // keep the first game that matched for possible later lines
        }
      }
    }
  }

  const output = sectionState.flatMap((section) => section.pending.map((p) => p.text)).join('\n');
  const finalGame = gameDetected ?? detectGame(output) ?? null;
  return {
    language,
    game: finalGame,
    text: output,
    translated: output !== text,
  };
}
