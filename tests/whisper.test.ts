import { describe, expect, it } from 'vitest';
import {
  buildWhisper,
  currencyNameToId,
  defaultMacros,
  fillBulkWhisper,
  looksLikeAreaEvent,
  looksLikeWhisperLine,
  offerFromWhisper,
  parseAreaEvent,
  parseWhisperLine,
} from '../src/core/whisper';

describe('parseWhisperLine', () => {
  it('parses a standard PoE 2 incoming trade whisper', () => {
    const line =
      '2026/12/28 10:12:44 123456 [INFO Client 1] @From Kayn_Buyer: Hi, I would like to buy your Headhunter Heavy Belt listed for 280 divine in Conquerors of Wraeclast (stash tab "sales"; position: left 7, top 7)';
    const parsed = parseWhisperLine(line);
    expect(parsed).not.toBeNull();
    expect(parsed?.direction).toBe('in');
    expect(parsed?.partner).toBe('Kayn_Buyer');
    expect(parsed?.item).toBe('Headhunter Heavy Belt');
    expect(parsed?.priceAmount).toBe(280);
    expect(parsed?.priceCurrency).toBe('divine');
    expect(parsed?.league).toBe('Conquerors of Wraeclast');
  });

  it('parses a bulk exchange whisper', () => {
    const line =
      "@From TradeEnjoyer: Hi, I'd like to buy your 190 Chaos Orb for my 10 Divine Orb in Conquerors of Wraeclast";
    const parsed = parseWhisperLine(line);
    expect(parsed?.item).toBe('190 Chaos Orb');
    expect(parsed?.priceAmount).toBe(10);
    expect(parsed?.priceCurrency).toBe('divine');
    expect(parsed?.league).toBe('Conquerors of Wraeclast');
  });

  it('parses outgoing whispers and ignores normal chat', () => {
    const out = parseWhisperLine(
      '@To Seller: Hi, I would like to buy your Doom Loop Sapphire Ring listed for 12 divine in Conquerors of Wraeclast',
    );
    expect(out?.direction).toBe('out');
    expect(out?.partner).toBe('Seller');
    expect(out?.item).toBe('Doom Loop Sapphire Ring');
    expect(parseWhisperLine('2026/12/28 10:00:00 [INFO Client 1] #<Trade> WTB Headhunter')).toBeNull();
    expect(parseWhisperLine('@From Friend: hello there')).toMatchObject({
      direction: 'in',
      partner: 'Friend',
      message: 'hello there',
    });
  });

  it('builds offers for the tracker', () => {
    const parsed = parseWhisperLine(
      '@From Buyer: Hi, I would like to buy your Divine Orb listed for 1,250 chaos in Standard',
    )!;
    const offer = offerFromWhisper(parsed, 'poe1', 'Coven');
    expect(offer).toMatchObject({
      game: 'poe1',
      league: 'Standard',
      direction: 'in',
      buyer: 'Buyer',
      item: 'Divine Orb',
      priceAmount: 1250,
      priceCurrency: 'chaos',
      status: 'new',
    });
  });

  it('parses localized trade whispers from all supported client languages', () => {
    const cases: Array<{
      language: string;
      line: string;
      item: string;
      amount: number;
      currency: string;
      league: string;
    }> = [
      {
        language: 'Japanese',
        line: '@From touhuya: こんにちは、Standard リーグで 1 exalted で売っている、あなたの 亀裂のある激突 ラトリングセプター を購入したいです (スタッシュタブ "~price 1 exalted"; 位置: 左から 1, 上から 10)',
        item: '亀裂のある激突 ラトリングセプター',
        amount: 1,
        currency: 'exalted',
        league: 'Standard',
      },
      {
        language: 'Korean',
        line: '@From 김왕배: 안녕하세요, 1 exalted(으)로 올려놓은 Standard 리그의 승리자의 버클 리넨 허리띠(을)를 구매하고 싶습니다 (보관함 탭 "판매", 위치: 왼쪽 5, 상단 1)',
        item: '승리자의 버클 리넨 허리띠',
        amount: 1,
        currency: 'exalted',
        league: 'Standard',
      },
      {
        language: 'Traditional Chinese',
        line: '@From 買家: 你好，我想購買 勝利者的滑行帶 標價 1 divine 在 Standard (倉庫頁 "售"; 位置: 左 1, 上 2)',
        item: '勝利者的滑行帶',
        amount: 1,
        currency: 'divine',
        league: 'Standard',
      },
      {
        language: 'Simplified Chinese',
        line: '@From 买家: 你好，我想购买 胜利者的滑行带 标价 2 chaos 在 Standard (仓库页 "售"; 位置: 左 1, 上 2)',
        item: '胜利者的滑行带',
        amount: 2,
        currency: 'chaos',
        league: 'Standard',
      },
      {
        language: 'Thai',
        line: '@From ผู้ซื้อ: สวัสดี, เราต้องการจะชื้อของคุณ หมวกกันน็อก ใน ราคา 1 divine ใน Standard (stash tab "ขาย"; ตำแหน่ง: ซ้าย 1, บน 2)',
        item: 'หมวกกันน็อก',
        amount: 1,
        currency: 'divine',
        league: 'Standard',
      },
      {
        language: 'German',
        line: '@From Käufer: Hi, ich möchte \'Headhunter\' zum angebotenen Preis von 10 divine in der Standard-Liga kaufen (Truhenfach "sales"; Position: 1 von links, 2 von oben)',
        item: 'Headhunter',
        amount: 10,
        currency: 'divine',
        league: 'Standard',
      },
      {
        language: 'French',
        line: '@From Acheteur: Bonjour, je souhaiterais t\'acheter Headhunter pour 10 divine dans la ligue Standard (onglet de réserve "vente" ; 1e en partant de la gauche, 2e en partant du haut)',
        item: 'Headhunter',
        amount: 10,
        currency: 'divine',
        league: 'Standard',
      },
      {
        language: 'Spanish',
        line: '@From Comprador: Hola, quisiera comprar tu Núcleo de dolor Ballesta de bombardeo experta listado por 25 exalted en Standard (pestaña de alijo "SELL"; posición: izquierda 19, arriba 21)',
        item: 'Núcleo de dolor Ballesta de bombardeo experta',
        amount: 25,
        currency: 'exalted',
        league: 'Standard',
      },
      {
        language: 'Portuguese',
        line: '@From Comprador: Olá, eu gostaria de comprar o seu item Headhunter listado por 10 divine na Standard (aba do baú: "venda"; posição: esquerda 1, topo 2)',
        item: 'Headhunter',
        amount: 10,
        currency: 'divine',
        league: 'Standard',
      },
      {
        language: 'Russian',
        line: '@From Покупатель: Здравствуйте, хочу купить у вас Кровоизливающий Рубин оглушения за 1 exalted в лиге Standard (секция "4"; позиция: 12 столбец, 3 ряд)',
        item: 'Кровоизливающий Рубин оглушения',
        amount: 1,
        currency: 'exalted',
        league: 'Standard',
      },
    ];
    for (const c of cases) {
      const parsed = parseWhisperLine(c.line);
      expect(parsed, c.language).toMatchObject({
        direction: 'in',
        item: c.item,
        priceAmount: c.amount,
        priceCurrency: c.currency,
        league: c.league,
      });
      const offer = offerFromWhisper(parsed!, 'poe2', 'Fallback');
      expect(offer, c.language).toMatchObject({
        game: 'poe2',
        league: c.league,
        direction: 'in',
        item: c.item,
        priceAmount: c.amount,
        priceCurrency: c.currency,
      });
    }
  });

  it('recognizes localized whisper direction markers and alternate Korean wording', () => {
    expect(looksLikeWhisperLine('2026/12/29 10:01:00 [INFO Client 1] @差出人 Buyer: こんにちは')).toBe(true);
    expect(looksLikeWhisperLine('2026/12/29 10:01:00 [INFO Client 1] #<Trade> WTB Headhunter')).toBe(false);
    const incoming = parseWhisperLine(
      '@來自 買家: 你好，我想購買 勝利者的滑行帶 標價 1 divine 在 Standard (倉庫頁 "售"; 位置: 左 1, 上 2)',
    );
    expect(incoming).toMatchObject({ direction: 'in', partner: '買家', item: '勝利者的滑行帶' });

    const outgoing = parseWhisperLine(
      '@宛先 賣家: こんにちは、Standard リーグで 1 exalted で売っている、あなたの 亀裂のある激突 ラトリングセプター を購入したいです (スタッシュタブ "a"; 位置: 左から 1, 上から 10)',
    );
    expect(outgoing).toMatchObject({
      direction: 'out',
      partner: '賣家',
      item: '亀裂のある激突 ラトリングセプター',
    });

    const koreanAlternate = parseWhisperLine(
      '@From 구매자: 안녕하세요, Standard(보관함 탭 "판매", 위치: 왼쪽 5, 상단 1)에 1 exalted(으)로 올려놓은 승리자의 버클 리넨 허리띠(을)를 구매하고 싶습니다',
    );
    expect(koreanAlternate).toMatchObject({
      direction: 'in',
      item: '승리자의 버클 리넨 허리띠',
      priceAmount: 1,
      priceCurrency: 'exalted',
      league: 'Standard',
    });
  });

  it('parses localized bulk exchange whispers', () => {
    const spanishBulk = parseWhisperLine(
      '@To Vendedor: Hola, me gustaría comprar tu(s) 190 Chaos Orb por mi 10 Divine Orb en Standard.',
    );
    expect(spanishBulk).toMatchObject({
      direction: 'out',
      partner: 'Vendedor',
      item: '190 Chaos Orb',
      priceAmount: 10,
      priceCurrency: 'divine',
      league: 'Standard',
    });
    const koreanBulk = parseWhisperLine(
      '@From 판매자: 안녕하세요, Standard에 올려놓은 190 Chaos Orb(을)를 제 10 Divine Orb(으)로 구매하고 싶습니다',
    );
    expect(koreanBulk).toMatchObject({
      direction: 'in',
      item: '190 Chaos Orb',
      priceAmount: 10,
      priceCurrency: 'divine',
      league: 'Standard',
    });
  });
});

describe('parseAreaEvent', () => {
  it('parses localized area join/leave lines and ignores other log lines', () => {
    expect(parseAreaEvent('2026/12/29 10:00:00 [INFO Client 1] : PMT_Buyer_User has joined the area.')).toEqual({
      kind: 'joined',
      player: 'PMT_Buyer_User',
    });
    expect(parseAreaEvent('2026/12/29 10:01:00 [INFO Client 1] : <Guild> PMT_Buyer_User has left the area.')).toEqual({
      kind: 'left',
      player: 'PMT_Buyer_User',
    });
    expect(parseAreaEvent('2026/12/29 10:01:00 [INFO Client 1] : Käufer hat das Gebiet betreten.')).toEqual({
      kind: 'joined',
      player: 'Käufer',
    });
    expect(parseAreaEvent('2026/12/29 10:01:00 [INFO Client 1] : 구매자 님이 지역에 들어왔습니다.')).toEqual({
      kind: 'joined',
      player: '구매자',
    });
    expect(looksLikeAreaEvent('2026/12/29 10:01:00 [INFO Client 1] : Buyer has left the area.')).toBe(true);
    expect(looksLikeAreaEvent('2026/12/29 10:01:00 [INFO Client 1] : You have entered The Coast.')).toBe(false);
  });
});

describe('whisper helpers', () => {
  it('normalizes currency names', () => {
    expect(currencyNameToId('Divine Orb')).toBe('divine');
    expect(currencyNameToId('Exalted Orb')).toBe('exalted');
    expect(currencyNameToId('Orb of Alchemy')).toBe('alch');
    expect(currencyNameToId('Mirror of Kalandra')).toBe('mirror');
    expect(currencyNameToId('Sacred Orb')).toBe('sacred');
  });

  it('builds a trade whisper', () => {
    expect(buildWhisper('Seller#1234', 'Headhunter Heavy Belt', { amount: 280, currency: 'divine' }, 'Standard')).toBe(
      '@Seller#1234 Hi, I would like to buy your Headhunter Heavy Belt listed for 280 divine in Standard.',
    );
  });

  it('fills bulk exchange whisper templates', () => {
    const whisper = fillBulkWhisper(
      "@Buyer Hi, I'd like to buy your {0} for my {1} in Standard",
      190,
      '{0} Chaos Orb',
      10,
      '{0} Divine Orb',
    );
    expect(whisper).toBe("@Buyer Hi, I'd like to buy your 190 Chaos Orb for my 10 Divine Orb in Standard");
  });

  it('ships sensible default macros', () => {
    const macros = defaultMacros();
    expect(macros.find((m) => m.text === '/hideout')?.hotkey).toBe('F5');
    expect(macros.find((m) => m.text === '@last ty')).toBeDefined();
    expect(macros.every((m) => m.send)).toBe(true);
  });
});
