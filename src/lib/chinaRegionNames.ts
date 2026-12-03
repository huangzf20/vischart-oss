/**
 * China province name aliases (Chinese ↔ English) for map region matching.
 * Author: Mike
 */

/** [Chinese region label, English map label] */
export const CHINA_REGION_NAME_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['北京市', 'Beijing'],
  ['天津市', 'Tianjin'],
  ['河北省', 'Hebei'],
  ['山西省', 'Shanxi'],
  ['内蒙古自治区', 'Inner Mongolia'],
  ['辽宁省', 'Liaoning'],
  ['吉林省', 'Jilin'],
  ['黑龙江省', 'Heilongjiang'],
  ['上海市', 'Shanghai'],
  ['江苏省', 'Jiangsu'],
  ['浙江省', 'Zhejiang'],
  ['安徽省', 'Anhui'],
  ['福建省', 'Fujian'],
  ['江西省', 'Jiangxi'],
  ['山东省', 'Shandong'],
  ['河南省', 'Henan'],
  ['湖北省', 'Hubei'],
  ['湖南省', 'Hunan'],
  ['广东省', 'Guangdong'],
  ['广西壮族自治区', 'Guangxi'],
  ['海南省', 'Hainan'],
  ['重庆市', 'Chongqing'],
  ['四川省', 'Sichuan'],
  ['贵州省', 'Guizhou'],
  ['云南省', 'Yunnan'],
  ['西藏自治区', 'Tibet'],
  ['陕西省', 'Shaanxi'],
  ['甘肃省', 'Gansu'],
  ['青海省', 'Qinghai'],
  ['宁夏回族自治区', 'Ningxia'],
  ['新疆维吾尔自治区', 'Xinjiang'],
  ['台湾省', 'Taiwan'],
  ['台湾', 'Taiwan'],
  ['香港特别行政区', 'Hong Kong'],
  ['澳门特别行政区', 'Macao'],
  ['南海诸岛', 'South China Sea Islands'],
];

const aliasToCanonicalCandidates = new Map<string, string[]>();

for (const [zh, en] of CHINA_REGION_NAME_PAIRS) {
  const zhList = aliasToCanonicalCandidates.get(zh) ?? [];
  zhList.push(en, zh);
  aliasToCanonicalCandidates.set(zh, zhList);

  const enList = aliasToCanonicalCandidates.get(en) ?? [];
  enList.push(zh, en);
  aliasToCanonicalCandidates.set(en, enList);

  const enLower = en.toLowerCase();
  const lowerList = aliasToCanonicalCandidates.get(enLower) ?? [];
  lowerList.push(en, zh);
  aliasToCanonicalCandidates.set(enLower, lowerList);
}

/** Alternate labels that may resolve to a registered map region name. */
export function chinaRegionAliasCandidates(name: string): string[] {
  const trimmed = name.trim();
  if (!trimmed) {
    return [];
  }
  const fromExact = aliasToCanonicalCandidates.get(trimmed) ?? [];
  const fromLower = aliasToCanonicalCandidates.get(trimmed.toLowerCase()) ?? [];
  return [...new Set([...fromExact, ...fromLower])];
}
