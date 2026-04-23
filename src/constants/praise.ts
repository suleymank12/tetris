import type { Lang } from '../i18n';

export type PraiseTier = 'clear' | 'combo' | 'bigCombo' | 'perfect';

const WORDS: Record<Lang, Record<PraiseTier, string[]>> = {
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
  const tier: PraiseTier =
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
