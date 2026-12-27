// Every screen's name and web address. The menu, the welcome page and the routes all read from here.
export const GROUPS = [
  {
    name: 'Financial performance',
    screens: [
      { path: '/overview', name: 'Overview', about: 'Revenue, profit and costs on one screen, with a what-if test.' },
      { path: '/profit-and-loss', name: 'Profit and loss', about: 'How revenue becomes net profit, line by line.' },
      { path: '/compare', name: 'Compare', about: 'Segments, regions and quarters side by side across two years.' },
    ],
  },
  {
    name: 'Data management',
    screens: [
      { path: '/data-import', name: 'Data import', about: 'Add a CSV or Excel ledger and check how it was read.' },
      { path: '/data-quality', name: 'Data quality', about: 'Decide how duplicates, gaps and odd values are treated.' },
      { path: '/statistics', name: 'Statistics', about: 'Correlations, unusual entries and the spread of each account.' },
    ],
  },
  {
    name: 'Reporting',
    screens: [{ path: '/report', name: 'Report', about: 'Choose the period and sections, then preview the report.' }],
  },
]
