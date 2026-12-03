import {
  BarChart3,
  Database,
  FolderOpen,
  Image,
  LayoutTemplate,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';

export type NavItem = {
  label: string;
  icon: React.ComponentType<{ size?: number }>;
  active?: boolean;
  badge?: string;
};

export const navItems: NavItem[] = [
  { label: 'Compose', icon: Sparkles },
  { label: 'Templates', icon: LayoutTemplate },
  { label: 'Projects', icon: FolderOpen, active: true },
  { label: 'Public Assets', icon: Image },
  { label: 'My Resources', icon: Database, badge: '18' },
  { label: 'Trash', icon: Trash2 },
];

export const templates = [
  {
    title: 'Executive Summary',
    type: 'Data PPT',
    color: '#4285f4',
    detail: '6-slide deck with KPI, trend and recommendation pages',
  },
  {
    title: 'Social Insight Poster',
    type: 'Data Poster',
    color: '#34a853',
    detail: 'One-page vertical poster for LinkedIn and newsletters',
  },
  {
    title: 'Market Comparison',
    type: 'Data PPT',
    color: '#fbbc04',
    detail: 'Competitive analysis with ranked charts and notes',
  },
];

export const assets = [
  { title: 'Organic gradient mesh', tag: 'Background', color: '#34a853' },
  { title: 'Analytics desk photo', tag: 'Business', color: '#4285f4' },
  { title: 'Abstract data ribbons', tag: 'Illustration', color: '#ea4335' },
  { title: 'Soft paper texture', tag: 'Texture', color: '#fbbc04' },
];

export const resources = [
  { title: 'Uploaded logo pack', type: 'Uploads', count: 12, icon: Upload },
  { title: 'AI cover images', type: 'AI Images', count: 8, icon: Sparkles },
  { title: 'Reusable charts', type: 'Charts', count: 15, icon: BarChart3 },
];
