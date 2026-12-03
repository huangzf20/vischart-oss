import { brandPresets } from './brandPresets';

export type PageCountOption = {
  label: string;
  value: number | 'auto';
};

export const pageCountOptions: PageCountOption[] = [
  { label: '1 Page', value: 1 },
  { label: '2 Pages', value: 2 },
  { label: '3 Pages', value: 3 },
  { label: '6 Pages', value: 6 },
  { label: '9 Pages', value: 9 },
  { label: '12 Pages', value: 12 },
  { label: 'Auto', value: 'auto' },
];

export type StyleOption = {
  label: string;
  value: string;
};

export const styleOptions: StyleOption[] = brandPresets.map((preset) => ({
  label: preset.name,
  value: preset.id,
}));

export type AspectRatioOption = {
  label: string;
  name: string;
  value: string;
};

export const aspectRatioOptions: AspectRatioOption[] = [
  { label: '1:1', name: 'Square', value: '1:1' },
  { label: '2:3', name: 'Portrait', value: '2:3' },
  { label: '3:2', name: 'Photo', value: '3:2' },
  { label: '3:4', name: 'Portrait', value: '3:4' },
  { label: '4:3', name: 'Standard', value: '4:3' },
  { label: '4:5', name: 'Social', value: '4:5' },
  { label: '5:4', name: 'Large', value: '5:4' },
  { label: '9:16', name: 'Story', value: '9:16' },
  { label: '16:9', name: 'Wide', value: '16:9' },
  { label: '21:9', name: 'Cinema', value: '21:9' },
  { label: 'Auto', name: 'Adaptive', value: 'auto' },
];

export type LanguageOption = {
  id: string;
  label: string;
};

export const languageOptions: LanguageOption[] = [
  { id: 'en', label: 'English' },
  { id: 'ko', label: 'Korean' },
  { id: 'es', label: 'Spanish' },
  { id: 'fr', label: 'French' },
  { id: 'de', label: 'German' },
  { id: 'zh-Hans', label: 'Chinese (Simplified)' },
  { id: 'ja', label: 'Japanese' },
];
