export const CHARACTER_IDS = ['soldier', 'asuka', '2b', 'furina', 'miku'] as const;
export type CharacterId = typeof CHARACTER_IDS[number];
export const CHARACTERS: Record<CharacterId, {name: string; detail: string; height: number}> = {
  soldier: {name: '战术士兵', detail: '默认作战外观', height: 1.8},
  asuka: {name: '明日香', detail: 'EVA · T-Pose 版本', height: 1.65},
  '2b': {name: '2B', detail: '尼尔：机械纪元', height: 1.72},
  furina: {name: '芙宁娜', detail: '原神', height: 1.65},
  miku: {name: '初音未来', detail: '低多边形 · 双马尾', height: 1.62},
};
export const COLLECTION_WEAPONS = ['knife', 'butterfly', 'katana', 'thompson', 'm72'] as const;
export const COLLECTION_IDS = ['asuka', '2b', 'furina', 'miku', ...COLLECTION_WEAPONS] as const;
export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === 'string' && CHARACTER_IDS.includes(value as CharacterId);
}
