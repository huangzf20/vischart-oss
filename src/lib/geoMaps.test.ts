import { describe, expect, it } from 'vitest';
import { __setRegionCentersForTests, resolveRegionName } from './geoMaps';

describe('resolveRegionName', () => {
  it('returns null when map has no centers', () => {
    expect(resolveRegionName('missing-map', 'California')).toBeNull();
  });

  it('resolves Chinese aliases to English China regions', () => {
    __setRegionCentersForTests(
      'country-CN',
      new Map([
        ['Jiangsu', [119, 32]],
        ['Beijing', [116, 40]],
      ]),
    );
    expect(resolveRegionName('country-CN', '江苏省')).toBe('Jiangsu');
    expect(resolveRegionName('country-CN', 'Jiangsu')).toBe('Jiangsu');
    expect(resolveRegionName('country-CN', 'beijing')).toBe('Beijing');
  });

  it('resolves English aliases to Chinese China regions', () => {
    __setRegionCentersForTests(
      'country-CN-zh',
      new Map([
        ['江苏省', [119, 32]],
        ['北京市', [116, 40]],
      ]),
    );
    expect(resolveRegionName('country-CN-zh', 'Jiangsu')).toBe('江苏省');
    expect(resolveRegionName('country-CN-zh', '北京市')).toBe('北京市');
  });
});
