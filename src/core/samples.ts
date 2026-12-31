// Sample trade whispers use recognizable PMT names, but add a random token
// each time so other players cannot pre-create the exact sample character
// names and masquerade as samples or trigger sample-name collisions.
const SAMPLE_TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SAMPLE_TOKEN_LENGTH = 5;
const SAMPLE_NAME_MAX = 20;

export function createSampleToken(random: () => number = Math.random): string {
  let token = '';
  for (let i = 0; i < SAMPLE_TOKEN_LENGTH; i++) {
    const index = Math.floor(random() * SAMPLE_TOKEN_ALPHABET.length) % SAMPLE_TOKEN_ALPHABET.length;
    token += SAMPLE_TOKEN_ALPHABET[Math.max(0, index)];
  }
  return token;
}

export function randomizeSampleName(name: string, token = createSampleToken()): string {
  const match = name.match(/^PMT_(.+)_User$/);
  const base = (match?.[1] ?? 'Sample').replace(/[^A-Za-z0-9]/g, '') || 'Sample';
  const cleanToken = token.replace(/[^A-Za-z0-9]/g, '').toUpperCase() || createSampleToken();
  // Keep the generated character name within the 20-character game limit even
  // when the readable PMT label is long (for example SampleBuyer).
  const maxBaseLength = Math.max(1, SAMPLE_NAME_MAX - 'PMT_'.length - 1 - '_User'.length - cleanToken.length);
  return `PMT_${base.slice(0, maxBaseLength)}_${cleanToken}_User`;
}

export function randomizeSampleText(text: string, token = createSampleToken()): string {
  return text.replace(/PMT_[A-Za-z0-9]+_User/g, (match) => randomizeSampleName(match, token));
}
