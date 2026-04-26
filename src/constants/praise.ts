import type { Lang } from '../i18n';

// 'place' is a silent tier — no words, just a tiny "+N" score indicator
// shown above the placed block on clear-less placements.
export type PraiseTier = 'clear' | 'combo' | 'bigCombo' | 'perfect' | 'place';

// 'place' deliberately has no word list — the caller supplies a numeric
// label like "+5" directly, no praise lookup needed.
type PraiseWordTier = Exclude<PraiseTier, 'place'>;

const WORDS: Record<Lang, Record<PraiseWordTier, string[]>> = {
  en: {
    clear:    ['Nice', 'Good', 'Clean', 'Sweet', 'Smooth', 'Solid', 'Neat', 'Pop', 'Cool'],
    combo:    ['Great', 'Awesome', 'Excellent', 'Brilliant', 'Superb', 'Fantastic', 'Boom', 'Wow', 'Amazing'],
    bigCombo: ['Unbelievable', 'Incredible', 'Legendary', 'Epic', 'Unstoppable', 'Godlike', 'On Fire', 'Insane', 'Monstrous'],
    perfect:  ['PERFECT', 'FLAWLESS', 'MASTERFUL'],
  },
  tr: {
    clear:    ['Güzel', 'İyi', 'Temiz', 'Aferin', 'Bravo', 'İşte bu', 'Fena değil', 'Süper', 'Oldu'],
    combo:    ['Muhteşem', 'Mükemmel', 'Harika', 'Şahane', 'Harikulade', 'İnanılmaz', 'Vay be', 'Efsane', 'Süpersin'],
    bigCombo: ['Durdurulamaz', 'Tanrısal', 'Destansı', 'Çılgınca', 'Efsanevi', 'Zirve', 'Yıkılmaz', 'Canavar', 'Abartı'],
    perfect:  ['KUSURSUZ', 'MÜKEMMEL', 'ŞAHESER'],
  },
};

export function randomPraise(combo: number, lang: Lang): { text: string; tier: PraiseTier } {
  const tier: PraiseWordTier =
    combo >= 4 ? 'bigCombo' :
    combo >= 2 ? 'combo' :
    'clear';
  const list = WORDS[lang][tier];
  return { text: list[Math.floor(Math.random() * list.length)], tier };
}

export function randomPerfect(lang: Lang): string {
  const list = WORDS[lang].perfect;
  return list[Math.floor(Math.random() * list.length)];
}
