/**
 * Central chart type registry: groups, labels and per-type sample data.
 * Author: Mike
 */
import type { ChartData, ChartKind } from './canvasModel';

export type ChartGroupId =
  | 'bar'
  | 'line'
  | 'pie'
  | 'scatter'
  | 'heatmap'
  | 'graph'
  | 'tree'
  | 'sunburst'
  | 'map'
  | 'other';

export type ChartGroup = {
  id: ChartGroupId;
  label: string;
};

export type ChartTypeDef = {
  kind: ChartKind;
  label: string;
  group: ChartGroupId;
  defaultTitle: string;
  defaultSeriesLabel: string;
  /** Tile color used by the insert panel */
  color: string;
  /** Sample data used when inserting this chart type */
  defaultData: ChartData;
};

export const chartGroups: ChartGroup[] = [
  { id: 'bar', label: 'Bar' },
  { id: 'line', label: 'Line' },
  { id: 'pie', label: 'Pie' },
  { id: 'map', label: 'Map' },
  { id: 'scatter', label: 'Scatter' },
  { id: 'heatmap', label: 'Heatmap' },
  { id: 'graph', label: 'Relationship' },
  { id: 'tree', label: 'Tree' },
  { id: 'sunburst', label: 'Sunburst' },
  { id: 'other', label: 'Other' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];

function singleSeries(name: string, data: number[], xAxis: string[]): ChartData {
  return { xAxis, series: [{ name, data }] };
}

const basicBarData = singleSeries('Revenue', [42, 58, 64, 73, 81, 96], MONTHS);

const groupedData: ChartData = {
  xAxis: MONTHS,
  series: [
    { name: 'Revenue', data: [42, 58, 64, 73, 81, 96] },
    { name: 'Profit', data: [18, 24, 27, 33, 38, 45] },
  ],
};

const stackedData: ChartData = {
  xAxis: MONTHS,
  series: [
    { name: 'Online', data: [22, 28, 30, 34, 39, 44] },
    { name: 'Retail', data: [14, 18, 20, 24, 26, 30] },
    { name: 'Partner', data: [8, 10, 12, 13, 15, 18] },
  ],
};

const divergingData = singleSeries(
  'Net Change',
  [220, -150, 240, -110, 180, -80, 210],
  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
);

const waterfallData = singleSeries(
  'Amount',
  [2900, 1200, 300, 200, 900, 300],
  ['Total', 'Rent', 'Utilities', 'Transportation', 'Meals', 'Other'],
);

const pieData = singleSeries(
  'Share',
  [38, 26, 18, 12, 6],
  ['Search', 'Direct', 'Email', 'Social', 'Referral'],
);

const scatterLinearData = singleSeries(
  'Sales',
  [12, 18, 22, 31, 34, 42, 45, 54, 58, 66, 71, 78],
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
);

const scatterExpData = singleSeries(
  'Users',
  [3, 4, 6, 9, 13, 19, 28, 41, 62, 90, 134, 198],
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
);

const bubbleData: ChartData = {
  xAxis: ['1', '2', '3', '4', '5', '6', '7', '8'],
  series: [
    { name: 'Online', data: [18, 28, 36, 48, 55, 62, 70, 82] },
    { name: 'Retail', data: [12, 20, 24, 30, 38, 44, 50, 58] },
    { name: 'Partner', data: [8, 14, 18, 22, 26, 32, 36, 42] },
  ],
};

const scatterPolyData = singleSeries(
  'Cost',
  [82, 58, 41, 30, 24, 22, 25, 33, 45, 62, 84, 110],
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
);

const heatmapData: ChartData = {
  xAxis: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  series: [
    { name: 'Morning', data: [12, 20, 24, 18, 26, 40, 36] },
    { name: 'Noon', data: [28, 34, 30, 36, 42, 55, 48] },
    { name: 'Evening', data: [45, 52, 58, 60, 72, 88, 74] },
    { name: 'Night', data: [16, 12, 18, 22, 34, 50, 42] },
  ],
};

function calendarSampleData(): ChartData {
  const xAxis: string[] = [];
  const data: number[] = [];
  const start = new Date(2026, 4, 1);
  for (let index = 0; index < 70; index += 1) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const month = String(day.getMonth() + 1).padStart(2, '0');
    const date = String(day.getDate()).padStart(2, '0');
    xAxis.push(`${day.getFullYear()}-${month}-${date}`);
    data.push(Math.max(2, Math.round(40 + 32 * Math.sin(index / 4) + ((index * 13) % 17))));
  }
  return { xAxis, series: [{ name: 'Activity', data }] };
}

const calendarData = calendarSampleData();

/** Clustered sample for Basic Relationship — denser within groups, sparse bridges. */
function basicRelationshipSampleData(): ChartData {
  const clusters = [
    ['A1', 'A2', 'A3', 'A4'],
    ['B1', 'B2', 'B3'],
    ['C1', 'C2', 'C3'],
  ];
  const sources: string[] = [];
  const targets: string[] = [];
  const values: number[] = [];
  const push = (source: string, target: string) => {
    sources.push(source);
    targets.push(target);
    values.push(1);
  };

  for (const cluster of clusters) {
    for (let i = 0; i < cluster.length; i += 1) {
      for (let j = i + 1; j < cluster.length; j += 1) {
        push(cluster[i]!, cluster[j]!);
        if ((i + j) % 2 === 0) {
          push(cluster[j]!, cluster[i]!);
        }
      }
    }
  }
  // A few cross-cluster bridges so the graph stays one component.
  push('A1', 'B1');
  push('B2', 'C1');
  push('C3', 'A3');

  return {
    xAxis: sources,
    edgeTargets: targets,
    series: [{ name: 'value', data: values }],
  };
}

function graphSampleData(nodeCount: number): ChartData {
  const nodes = Array.from({ length: nodeCount }, (_, index) => `N${index + 1}`);
  const sources: string[] = [];
  const targets: string[] = [];
  const values: number[] = [];
  const seen = new Set<string>();

  /** Deterministic PRNG so sample data is stable across reloads. */
  let seed = 20260716 + nodeCount * 97;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  for (let index = 0; index < nodes.length; index += 1) {
    const source = nodes[index]!;
    // Uneven degree: a few hubs, many sparse nodes.
    const roll = rand();
    const degree =
      roll < 0.1 ? 5 + Math.floor(rand() * 3) : roll < 0.35 ? 2 + Math.floor(rand() * 3) : 1 + Math.floor(rand() * 2);

    let added = 0;
    let attempts = 0;
    while (added < degree && attempts < degree * 8) {
      attempts += 1;
      const target = nodes[Math.floor(rand() * nodes.length)]!;
      if (target === source) {
        continue;
      }
      const key = `${source}->${target}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      sources.push(source);
      targets.push(target);
      values.push(1);
      added += 1;
    }
  }

  return {
    xAxis: sources,
    edgeTargets: targets,
    series: [{ name: 'value', data: values }],
  };
}

/** Fewer, clustered nodes for Basic Relationship. */
const basicGraphData = basicRelationshipSampleData();
/** Denser ring for Circular Relationship. */
const circularGraphData = graphSampleData(40);

const sankeyData: ChartData = {
  xAxis: [
    'Visits',
    'Visits',
    'Visits',
    'Signups',
    'Signups',
    'Signups',
    'Trials',
    'Trials',
    'Trials',
    'Demo',
    'Demo',
  ],
  edgeTargets: [
    'Signups',
    'Demo',
    'Lost',
    'Trials',
    'Demo',
    'Lost',
    'Paid',
    'Enterprise',
    'Lost',
    'Paid',
    'Lost',
  ],
  series: [{ name: 'value', data: [120, 40, 60, 55, 25, 40, 30, 15, 35, 28, 37] }],
};

/** Hierarchy convention: category cells are "/" separated paths, values on leaves. */
const treeData = singleSeries(
  'Value',
  [
    28, 22, 18, 16, 14, 12, 20, 15, 11, 9, 17, 13, 10, 8, 24, 19, 14, 11, 21, 16, 12, 18, 14, 15,
    11,
  ],
  [
    'flare/analytics/cluster/AgglomerativeCluster',
    'flare/analytics/cluster/CommunityStructure',
    'flare/analytics/cluster/HierarchicalCluster',
    'flare/analytics/cluster/MergeEdge',
    'flare/analytics/graph/BetweennessCentrality',
    'flare/analytics/graph/LinkDistance',
    'flare/analytics/graph/MaxFlowMinCut',
    'flare/analytics/graph/ShortestPaths',
    'flare/analytics/graph/SpanningTree',
    'flare/analytics/optimization/AspectRatioBanker',
    'flare/animate/Easing',
    'flare/animate/FunctionSequence',
    'flare/animate/interpolate/ArrayInterpolator',
    'flare/animate/interpolate/ColorInterpolator',
    'flare/animate/interpolate/NumberInterpolator',
    'flare/animate/Parallel',
    'flare/animate/Scheduler',
    'flare/animate/Transition',
    'flare/animate/Tween',
    'flare/data/converters/JSONConverter',
    'flare/data/DataField',
    'flare/data/DataSet',
    'flare/display/DirtySprite',
    'flare/display/TextSprite',
    'flare/physics/Simulation',
  ],
);

const sunburstFamilyData = singleSeries(
  'Value',
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [
    'Grandpa/Uncle Nike/Cousin Jack',
    'Grandpa/Uncle Nike/Cousin Jenny',
    'Grandpa/Uncle Nike/Cousin Betty',
    'Grandpa/Father/Brother Peter',
    'Grandpa/Father/Me',
    'Grandpa/Father/Brother Carl',
    'Grandpa/Uncle Leo/Cousin Lucy',
    'Grandpa/Uncle Leo/Cousin Stella',
    'Grandpa/Uncle Leo/Cousin Ben',
    'Grandpa/Aunt Nancy/Cousin Anne',
    'Grandpa/Aunt Nancy/Cousin Sam',
    'Grandpa/Aunt Nancy/Cousin Joy',
  ],
);

const sunburstLevelData = singleSeries(
  'Value',
  [6, 5, 4, 4, 5, 4, 6, 5, 5, 4, 3, 3],
  [
    'Flavors/Fruity/Berry/Blackberry',
    'Flavors/Fruity/Berry/Raspberry',
    'Flavors/Fruity/Citrus/Lemon',
    'Flavors/Fruity/Citrus/Orange',
    'Flavors/Floral/Rose',
    'Flavors/Floral/Jasmine',
    'Flavors/Sweet/Vanilla',
    'Flavors/Sweet/Honey',
    'Flavors/Roasted/Cocoa',
    'Flavors/Roasted/Nutty',
    'Flavors/Spicy/Pepper',
    'Flavors/Spicy/Cinnamon',
  ],
);

const mapAreaData = singleSeries(
  'GDP Index',
  [95, 88, 99, 92, 90, 84, 76, 72, 68, 70],
  [
    'California',
    'Texas',
    'New York',
    'Florida',
    'Illinois',
    'Pennsylvania',
    'Ohio',
    'Georgia',
    'North Carolina',
    'Michigan',
  ],
);

const mapLinesData: ChartData = {
  xAxis: ['New York', 'New York', 'Chicago', 'Los Angeles', 'Houston'],
  edgeTargets: ['Los Angeles', 'Houston', 'Miami', 'Seattle', 'Miami'],
  series: [{ name: 'To', data: [1, 1, 1, 1, 1] }],
};

const mapScatterData = singleSeries(
  'Orders',
  [320, 280, 260, 190, 170, 150, 130, 120, 100, 90],
  [
    'New York',
    'Los Angeles',
    'Chicago',
    'Houston',
    'Phoenix',
    'Philadelphia',
    'San Antonio',
    'San Diego',
    'Dallas',
    'San Jose',
  ],
);

const mapPieData: ChartData = {
  xAxis: ['New York', 'Los Angeles', 'Chicago', 'Houston', 'Miami'],
  series: [
    { name: 'Online', data: [45, 52, 38, 30, 22] },
    { name: 'Retail', data: [30, 24, 32, 26, 28] },
    { name: 'Partner', data: [25, 24, 30, 18, 14] },
  ],
};

const candlestickData: ChartData = {
  xAxis: ['06-01', '06-02', '06-03', '06-04', '06-05', '06-08', '06-09', '06-10'],
  series: [
    { name: 'Open', data: [20.1, 20.7, 21.6, 21.2, 22.4, 23.0, 22.6, 23.4] },
    { name: 'Close', data: [20.7, 21.6, 21.2, 22.4, 23.0, 22.6, 23.4, 24.1] },
    { name: 'Low', data: [19.8, 20.4, 20.9, 20.8, 22.0, 22.2, 22.3, 23.1] },
    { name: 'High', data: [21.0, 21.9, 21.9, 22.7, 23.4, 23.5, 23.8, 24.5] },
  ],
};

const radarData: ChartData = {
  xAxis: ['Sales', 'Marketing', 'Dev', 'Support', 'Admin', 'IT'],
  series: [
    { name: 'Budget', data: [82, 60, 90, 55, 40, 70] },
    { name: 'Spending', data: [70, 72, 76, 60, 32, 62] },
  ],
};

const funnelData = singleSeries(
  'Count',
  [100, 76, 52, 30, 14],
  ['Visit', 'Click', 'Inquiry', 'Order', 'Payment'],
);

const pyramidData = singleSeries(
  'Headcount',
  [8, 22, 48, 90, 160],
  ['Executives', 'Directors', 'Managers', 'Specialists', 'Associates'],
);

const gaugeData = singleSeries('Percent', [72], ['Completion']);

const gaugeRingData = singleSeries(
  'Score',
  [86, 72, 64],
  ['Running', 'Cycling', 'Swimming'],
);

const pictorialData = singleSeries(
  'Trips',
  [123, 60, 25, 18, 12],
  ['Walking', 'Cycling', 'Bus', 'Metro', 'Car'],
);

export const chartTypeDefs: ChartTypeDef[] = [
  // Bar
  { kind: 'bar', label: 'Basic Bar', group: 'bar', defaultTitle: 'Business Growth Trend', defaultSeriesLabel: 'Revenue', color: '#4285f4', defaultData: basicBarData },
  { kind: 'horizontalBar', label: 'Horizontal Bar', group: 'bar', defaultTitle: 'Priority Breakdown', defaultSeriesLabel: 'Issues', color: '#185abc', defaultData: basicBarData },
  { kind: 'groupedBar', label: 'Grouped Bar', group: 'bar', defaultTitle: 'Revenue vs Profit', defaultSeriesLabel: 'Revenue', color: '#4285f4', defaultData: groupedData },
  { kind: 'groupedHorizontalBar', label: 'Grouped H-Bar', group: 'bar', defaultTitle: 'Revenue vs Profit', defaultSeriesLabel: 'Revenue', color: '#185abc', defaultData: groupedData },
  { kind: 'categoryBar', label: 'Category Bar', group: 'bar', defaultTitle: 'Category Comparison', defaultSeriesLabel: 'Value', color: '#4285f4', defaultData: basicBarData },
  { kind: 'categoryHorizontalBar', label: 'Category H-Bar', group: 'bar', defaultTitle: 'Category Comparison', defaultSeriesLabel: 'Value', color: '#185abc', defaultData: basicBarData },
  { kind: 'stackedBar', label: 'Stacked Bar', group: 'bar', defaultTitle: 'Channel Breakdown', defaultSeriesLabel: 'Online', color: '#34a853', defaultData: stackedData },
  { kind: 'stackedHorizontalBar', label: 'Stacked H-Bar', group: 'bar', defaultTitle: 'Channel Breakdown', defaultSeriesLabel: 'Online', color: '#0f9d58', defaultData: stackedData },
  { kind: 'percentStackedBar', label: '100% Stacked Bar', group: 'bar', defaultTitle: 'Channel Share', defaultSeriesLabel: 'Online', color: '#fbbc04', defaultData: stackedData },
  { kind: 'percentStackedHorizontalBar', label: '100% Stacked H-Bar', group: 'bar', defaultTitle: 'Channel Share', defaultSeriesLabel: 'Online', color: '#f29900', defaultData: stackedData },
  { kind: 'divergingBar', label: 'Diverging Bar', group: 'bar', defaultTitle: 'Weekly Net Change', defaultSeriesLabel: 'Net Change', color: '#ea4335', defaultData: divergingData },
  { kind: 'waterfall', label: 'Waterfall', group: 'bar', defaultTitle: 'Living Expenses', defaultSeriesLabel: 'Amount', color: '#4285f4', defaultData: waterfallData },
  { kind: 'horizontalWaterfall', label: 'H-Waterfall', group: 'bar', defaultTitle: 'Living Expenses', defaultSeriesLabel: 'Amount', color: '#185abc', defaultData: waterfallData },
  // Line
  { kind: 'line', label: 'Basic Line', group: 'line', defaultTitle: 'Monthly Performance', defaultSeriesLabel: 'Growth', color: '#34a853', defaultData: basicBarData },
  { kind: 'multiLine', label: 'Multi Line', group: 'line', defaultTitle: 'Revenue vs Profit', defaultSeriesLabel: 'Revenue', color: '#0f9d58', defaultData: groupedData },
  { kind: 'area', label: 'Area', group: 'line', defaultTitle: 'Traffic Trend', defaultSeriesLabel: 'Visits', color: '#0891b2', defaultData: basicBarData },
  { kind: 'stackedArea', label: 'Stacked Area', group: 'line', defaultTitle: 'Channel Traffic', defaultSeriesLabel: 'Online', color: '#0e7490', defaultData: stackedData },
  // Pie
  { kind: 'pie', label: 'Basic Pie', group: 'pie', defaultTitle: 'Traffic Sources', defaultSeriesLabel: 'Share', color: '#7c3aed', defaultData: pieData },
  { kind: 'donut', label: 'Donut', group: 'pie', defaultTitle: 'Open Status Rate', defaultSeriesLabel: 'Rate', color: '#0891b2', defaultData: pieData },
  { kind: 'halfDonut', label: 'Half Donut', group: 'pie', defaultTitle: 'Budget Usage', defaultSeriesLabel: 'Share', color: '#6d28d9', defaultData: pieData },
  { kind: 'rose', label: 'Nightingale Rose', group: 'pie', defaultTitle: 'Category Distribution', defaultSeriesLabel: 'Share', color: '#ea4335', defaultData: pieData },
  // Scatter
  { kind: 'scatter', label: 'Basic Scatter', group: 'scatter', defaultTitle: 'Sales Distribution', defaultSeriesLabel: 'Sales', color: '#f97316', defaultData: scatterLinearData },
  { kind: 'bubble', label: 'Bubble', group: 'scatter', defaultTitle: 'Channel Mix', defaultSeriesLabel: 'Online', color: '#fb923c', defaultData: bubbleData },
  { kind: 'scatterExponential', label: 'Exponential Fit', group: 'scatter', defaultTitle: 'User Growth Fit', defaultSeriesLabel: 'Users', color: '#ea580c', defaultData: scatterExpData },
  { kind: 'scatterLinear', label: 'Linear Fit', group: 'scatter', defaultTitle: 'Sales Regression', defaultSeriesLabel: 'Sales', color: '#f97316', defaultData: scatterLinearData },
  { kind: 'scatterPolynomial', label: 'Polynomial Fit', group: 'scatter', defaultTitle: 'Cost Curve Fit', defaultSeriesLabel: 'Cost', color: '#c2410c', defaultData: scatterPolyData },
  // Heatmap
  { kind: 'heatmap', label: 'Cartesian Heatmap', group: 'heatmap', defaultTitle: 'Weekly Activity Heatmap', defaultSeriesLabel: 'Morning', color: '#dc2626', defaultData: heatmapData },
  { kind: 'calendarHeatmap', label: 'Calendar Heatmap', group: 'heatmap', defaultTitle: 'Daily Activity', defaultSeriesLabel: 'Activity', color: '#16a34a', defaultData: calendarData },
  { kind: 'verticalCalendarHeatmap', label: 'Vertical Calendar', group: 'heatmap', defaultTitle: 'Daily Activity', defaultSeriesLabel: 'Activity', color: '#15803d', defaultData: calendarData },
  // Relationship
  { kind: 'circularGraph', label: 'Circular Relationship', group: 'graph', defaultTitle: 'Collaboration Network', defaultSeriesLabel: 'Weight', color: '#1d4ed8', defaultData: circularGraphData },
  { kind: 'sankey', label: 'Sankey', group: 'graph', defaultTitle: 'Conversion Flow', defaultSeriesLabel: 'Flow', color: '#0891b2', defaultData: sankeyData },
  { kind: 'verticalSankey', label: 'Vertical Sankey', group: 'graph', defaultTitle: 'Conversion Flow', defaultSeriesLabel: 'Flow', color: '#0e7490', defaultData: sankeyData },
  { kind: 'graph', label: 'Basic Relationship', group: 'graph', defaultTitle: 'Collaboration Network', defaultSeriesLabel: 'Weight', color: '#2563eb', defaultData: basicGraphData },
  // Tree
  { kind: 'treeLR', label: 'Tree (L→R)', group: 'tree', defaultTitle: 'Org Structure', defaultSeriesLabel: 'Value', color: '#059669', defaultData: treeData },
  { kind: 'treemap', label: 'Treemap', group: 'tree', defaultTitle: 'Budget Allocation', defaultSeriesLabel: 'Value', color: '#0d9488', defaultData: treeData },
  { kind: 'treeTB', label: 'Tree (T→B)', group: 'tree', defaultTitle: 'Org Structure', defaultSeriesLabel: 'Value', color: '#059669', defaultData: treeData },
  { kind: 'treeRL', label: 'Tree (R→L)', group: 'tree', defaultTitle: 'Org Structure', defaultSeriesLabel: 'Value', color: '#047857', defaultData: treeData },
  { kind: 'treeBT', label: 'Tree (B→T)', group: 'tree', defaultTitle: 'Org Structure', defaultSeriesLabel: 'Value', color: '#047857', defaultData: treeData },
  { kind: 'radialTree', label: 'Radial Tree', group: 'tree', defaultTitle: 'Org Structure', defaultSeriesLabel: 'Value', color: '#10b981', defaultData: treeData },
  // Sunburst
  { kind: 'sunburst', label: 'Groups', group: 'sunburst', defaultTitle: 'Family Tree', defaultSeriesLabel: 'Value', color: '#14b8a6', defaultData: sunburstFamilyData },
  { kind: 'sunburstLevel', label: 'Levels', group: 'sunburst', defaultTitle: 'Flavor Lexicon', defaultSeriesLabel: 'Value', color: '#e11d48', defaultData: sunburstLevelData },
  // Map
  { kind: 'map', label: 'Area Map', group: 'map', defaultTitle: 'Regional Overview', defaultSeriesLabel: 'GDP Index', color: '#4f46e5', defaultData: mapAreaData },
  { kind: 'mapLines', label: 'Map Relations', group: 'map', defaultTitle: 'City Connections', defaultSeriesLabel: 'Flights', color: '#4338ca', defaultData: mapLinesData },
  { kind: 'mapScatter', label: 'Map Statistics', group: 'map', defaultTitle: 'City Orders', defaultSeriesLabel: 'Orders', color: '#6366f1', defaultData: mapScatterData },
  { kind: 'mapPie', label: 'Map Pies', group: 'map', defaultTitle: 'Channel Mix by City', defaultSeriesLabel: 'Online', color: '#818cf8', defaultData: mapPieData },
  // Other
  { kind: 'candlestick', label: 'Candlestick', group: 'other', defaultTitle: 'Stock Price', defaultSeriesLabel: 'Open', color: '#dc2626', defaultData: candlestickData },
  { kind: 'radar', label: 'Radar', group: 'other', defaultTitle: 'Budget vs Spending', defaultSeriesLabel: 'Budget', color: '#7c3aed', defaultData: radarData },
  { kind: 'funnel', label: 'Funnel', group: 'other', defaultTitle: 'Conversion Funnel', defaultSeriesLabel: 'Count', color: '#7c3aed', defaultData: funnelData },
  { kind: 'pyramid', label: 'Pyramid', group: 'other', defaultTitle: 'Org Pyramid', defaultSeriesLabel: 'Headcount', color: '#6d28d9', defaultData: pyramidData },
  { kind: 'gauge', label: 'Gauge', group: 'other', defaultTitle: 'Completion Rate', defaultSeriesLabel: 'Percent', color: '#0891b2', defaultData: gaugeData },
  { kind: 'gaugeRing', label: 'Score Ring', group: 'other', defaultTitle: 'Activity Score', defaultSeriesLabel: 'Score', color: '#0e7490', defaultData: gaugeRingData },
  { kind: 'progressBar', label: 'Progress Bar', group: 'other', defaultTitle: 'Completion Rate', defaultSeriesLabel: 'Percent', color: '#0891b2', defaultData: gaugeData },
  { kind: 'pictorialBar', label: 'Pictorial Bar', group: 'other', defaultTitle: 'Commute Habits', defaultSeriesLabel: 'Trips', color: '#f59e0b', defaultData: pictorialData },
];

/** All supported chart kinds in registry order */
export const CHART_KINDS = chartTypeDefs.map((def) => def.kind) as [ChartKind, ...ChartKind[]];

const defsByKind = new Map(chartTypeDefs.map((def) => [def.kind, def]));

export function getChartTypeDef(kind: ChartKind): ChartTypeDef {
  return defsByKind.get(kind) ?? chartTypeDefs[0];
}

export function getChartGroup(kind: ChartKind): ChartGroupId {
  return getChartTypeDef(kind).group;
}

export function getChartTypeLabel(kind: ChartKind): string {
  return getChartTypeDef(kind).label;
}

/** Charts driven by a single value column mapped over category rows */
export function isSingleValueChart(kind: ChartKind): boolean {
  const group = getChartGroup(kind);
  return (
    group === 'pie' ||
    kind === 'funnel' ||
    kind === 'pyramid' ||
    kind === 'gauge' ||
    kind === 'gaugeRing' ||
    kind === 'progressBar' ||
    kind === 'pictorialBar'
  );
}

/** Charts whose data table cannot add/remove rows. */
export function hasFixedDataTableRows(kind: ChartKind): boolean {
  return kind === 'gauge';
}

/** Charts whose data table cannot add/remove columns. */
export function hasFixedDataTableColumns(kind: ChartKind): boolean {
  return kind === 'gauge' || kind === 'gaugeRing' || kind === 'progressBar';
}

/** Charts rendered on a cartesian x/y grid (axis + gridline settings apply) */
export function isCartesianChart(kind: ChartKind): boolean {
  const group = getChartGroup(kind);
  return group === 'bar' || group === 'line' || group === 'scatter' || kind === 'heatmap' || kind === 'candlestick';
}

/** Charts using bar-like marks (bar width setting applies) */
export function isBarLikeChart(kind: ChartKind): boolean {
  return getChartGroup(kind) === 'bar' || kind === 'pictorialBar';
}

/** Charts using line strokes (line width setting applies) */
export function isLineLikeChart(kind: ChartKind): boolean {
  const group = getChartGroup(kind);
  return group === 'line' || kind === 'scatterExponential' || kind === 'scatterLinear' || kind === 'scatterPolynomial';
}

/** Charts requiring a registered geo map before rendering */
export function isMapChart(kind: ChartKind): boolean {
  return getChartGroup(kind) === 'map';
}

/**
 * Map kinds that plot points/links by lng-lat and therefore need geocoding.
 * Area maps (`map`) only fill regions by name, so they never hit the geocoder.
 */
export function isGeoCoordChart(kind: ChartKind): boolean {
  return kind === 'mapScatter' || kind === 'mapLines' || kind === 'mapPie';
}

/** Relationship charts (graph / sankey) use source/target/value edge rows. */
export function usesRelationshipEdges(kind: ChartKind): boolean {
  return getChartGroup(kind) === 'graph';
}

/** Orthogonal / radial node-link trees (not treemap / sunburst). */
export function isHierarchyTreeChart(kind: ChartKind): boolean {
  return (
    kind === 'treeLR' ||
    kind === 'treeRL' ||
    kind === 'treeTB' ||
    kind === 'treeBT' ||
    kind === 'radialTree'
  );
}

/** Sunburst ring charts (not node-link trees / treemap). */
export function isSunburstChart(kind: ChartKind): boolean {
  return getChartGroup(kind) === 'sunburst';
}

/** Leaf rows in hierarchy path data (category cells are "/" paths). */
export function countTreeDataLeaves(data: ChartData): number {
  return Math.max(1, data.xAxis.filter((label) => label.trim().length > 0).length);
}

/**
 * Frame size so sibling spacing stays readable for hierarchy trees.
 * ECharts packs leaves into the series box — larger perpendicular span = more gap.
 * One feedback pass accounts for Canva-style visual scale growing with the frame.
 */
export function estimateHierarchyTreeFrameSize(
  kind: ChartKind,
  leafCount: number,
): { width: number; height: number } {
  const leaves = Math.max(1, leafCount);
  const designGap = 28;
  const visualScale = (width: number, height: number) =>
    Math.min(4, Math.max(0.35, Math.sqrt((width / 420) * (height / 280))));

  if (kind === 'radialTree') {
    let side = Math.min(760, Math.max(520, Math.ceil(Math.sqrt(leaves) * 110)));
    const scale = visualScale(side, side);
    side = Math.min(760, Math.max(520, Math.ceil(Math.sqrt(leaves) * 110 * Math.sqrt(scale))));
    return { width: side, height: side };
  }
  if (kind === 'treeTB' || kind === 'treeBT') {
    let width = Math.min(960, Math.max(520, leaves * designGap + 140));
    const height = 540;
    const scale = visualScale(width, height);
    width = Math.min(960, Math.max(520, leaves * designGap * scale + 140));
    return { width: Math.round(width), height };
  }
  // Extra width for LR/RL leaf labels beyond the last node column.
  const width = 640;
  let height = Math.min(960, Math.max(360, leaves * designGap + 160));
  const scale = visualScale(width, height);
  height = Math.min(960, Math.max(360, leaves * designGap * scale + 160));
  return { width, height: Math.round(height) };
}

/**
 * Map and relationship charts need different data shapes than category/series tables.
 * Switching into those shapes therefore starts from the target kind's sample.
 */
export function shouldResetDataForChartTypeChange(
  previous: ChartKind,
  next: ChartKind,
): boolean {
  if (previous === next) {
    return false;
  }
  if (isMapChart(next)) {
    return true;
  }
  return usesRelationshipEdges(previous) !== usesRelationshipEdges(next);
}
