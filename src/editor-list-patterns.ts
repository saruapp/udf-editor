/**
 * UYAP çok düzeyli liste desenleri (menü sırasıyla).
 *
 * Her desen, liste düzeyine (1..6) karşılık gelen madde/numara türünü taşır.
 * Uygulama, imlecin bulunduğu listenin iç içe düzeylerine bu türleri yazar.
 */
export interface ListLevelType {
  kind: 'number' | 'bullet';
  type: string;
}

export interface ListPattern {
  label: string;
  levels: ListLevelType[];
}

const number = (type: string): ListLevelType => ({ kind: 'number', type });
const bullet = (type: string): ListLevelType => ({ kind: 'bullet', type });

export const LIST_PATTERNS: ListPattern[] = [
  {
    label: '1) → a) → i) → 1. → a. → i.',
    levels: [
      number('NUMBER_TYPE_NUMBER_PARANTHESE'),
      number('NUMBER_TYPE_LATIN_SMALL_PARANTHESE'),
      number('NUMBER_TYPE_ROMAN_SMALL_DOT'),
      number('NUMBER_TYPE_NUMBER_DOT'),
      number('NUMBER_TYPE_LATIN_SMALL_DOT'),
      number('NUMBER_TYPE_ROMAN_SMALL_DOT'),
    ],
  },
  {
    label: '1. → a. → 1) → a) → (1) → (a)',
    levels: [
      number('NUMBER_TYPE_NUMBER_DOT'),
      number('NUMBER_TYPE_LATIN_SMALL_DOT'),
      number('NUMBER_TYPE_NUMBER_PARANTHESE'),
      number('NUMBER_TYPE_LATIN_SMALL_PARANTHESE'),
      number('NUMBER_TYPE_NUMBER_PARANTHESE'),
      number('NUMBER_TYPE_LATIN_SMALL_PARANTHESE'),
    ],
  },
  {
    label: 'A. → 1. → a) → 1) → (a) → (i)',
    levels: [
      number('NUMBER_TYPE_LATIN_BIG_DOT'),
      number('NUMBER_TYPE_NUMBER_DOT'),
      number('NUMBER_TYPE_LATIN_SMALL_PARANTHESE'),
      number('NUMBER_TYPE_NUMBER_PARANTHESE'),
      number('NUMBER_TYPE_LATIN_SMALL_PARANTHESE'),
      number('NUMBER_TYPE_ROMAN_SMALL_DOT'),
    ],
  },
  {
    label: '1. → 1.1. → 1.1.1. → 1.1.1.1. → …',
    levels: [
      number('NUMBER_TYPE_NUMBER_DOT'),
      number('NUMBER_TYPE_NUMBER_DOT_3'),
      number('NUMBER_TYPE_NUMBER_DOT_3'),
      number('NUMBER_TYPE_NUMBER_DOT_3'),
      number('NUMBER_TYPE_NUMBER_DOT_3'),
      number('NUMBER_TYPE_NUMBER_DOT_3'),
    ],
  },
  {
    label: 'Baklava → kare → daire → boş kare → ok → üçgen',
    levels: [
      bullet('BULLET_TYPE_DIAMOND'),
      bullet('BULLET_TYPE_SQUARE'),
      bullet('BULLET_TYPE_CIRCLE'),
      bullet('BULLET_TYPE_SQUARE_HOLLOW'),
      bullet('BULLET_TYPE_ARROW'),
      bullet('BULLET_TYPE_TRIANGLE_RIGHT'),
    ],
  },
];

/** Sayfa/doküman ağacındaki liste düzeyini (1 tabanlı) hesaplar. */
export function listLevelAt(
  node: { type: { name: string } },
  depth: number,
  ancestors: Array<{ type: { name: string } }>,
): number {
  let level = 0;
  for (const ancestor of ancestors) {
    if (ancestor.type.name === 'bulletList' || ancestor.type.name === 'orderedList') {
      level += 1;
    }
  }
  if (node.type.name === 'bulletList' || node.type.name === 'orderedList') {
    level += 1;
  }
  void depth;
  return level;
}
