import { describe, expect, it } from 'vitest';
import { createSampleToken, randomizeSampleName, randomizeSampleText } from '../src/core/samples';

describe('sample whisper identity randomization', () => {
  it('creates a short unambiguous random token', () => {
    expect(createSampleToken(() => 0)).toBe('AAAAA');
    expect(createSampleToken(() => 0.999999)).toBe('99999');
    for (let i = 0; i < 20; i++) {
      expect(createSampleToken()).toMatch(/^[A-HJ-NP-Z2-9]{5}$/);
    }
  });

  it('keeps the PMT pattern but adds a random token within the 20-character limit', () => {
    expect(randomizeSampleName('PMT_Kayn_User', '7F3KQ')).toBe('PMT_Kayn_7F3KQ_User');
    expect(randomizeSampleName('PMT_Zephyr_User', '7F3KQ')).toBe('PMT_Zephy_7F3KQ_User');
    const longName = randomizeSampleName('PMT_SampleBuyer_User', '7F3KQ');
    expect(longName).toMatch(/^PMT_Sampl_7F3KQ_User$/);
    expect(longName.length).toBeLessThanOrEqual(20);
    expect(longName).not.toBe('PMT_SampleBuyer_User');
    expect(randomizeSampleName('PMT_Kayn_User')).not.toBe('PMT_Kayn_User');
  });

  it('uses one token for every sample name in a whisper line', () => {
    const line =
      '@From PMT_Kayn_User: Hi, I would like to buy your Headhunter Heavy Belt listed for 280 divine in Conquerors of Wraeclast';
    const randomized = randomizeSampleText(line, 'AB12C');
    expect(randomized).toBe(
      '@From PMT_Kayn_AB12C_User: Hi, I would like to buy your Headhunter Heavy Belt listed for 280 divine in Conquerors of Wraeclast',
    );
    expect(randomizeSampleText(line)).toMatch(
      /^@From PMT_Kayn_[A-HJ-NP-Z2-9]{5}_User: Hi, I would like to buy your Headhunter Heavy Belt/,
    );
  });
});
