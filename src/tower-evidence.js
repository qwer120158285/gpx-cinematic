export const towerEvidence = {
  dimensions: {
    totalHeightM: 600, mainHeightM: 454, mastHeightM: 146,
    waistHeightM: 280, baseAxesM: [50, 80], waistAxesM: [20.65, 27.5],
    topAxesM: [41, 55], outerColumns: 24, coreAxesM: [14, 17]
  },
  sources: [
    { title: 'PolyU structural monitoring study', url: 'https://ira.lib.polyu.edu.hk/bitstream/10397/91321/1/1-s2.0-S0888327021005276-main.pdf', license: 'Copyright publisher; dimensions are factual references, no figures copied', scope: 'Main height, waist and cross-sections (rounded in study)' },
    { title: 'Guangzhou University', url: 'https://english.gzhu.edu.cn/info/1029/1721.htm', license: 'Copyright website; factual dimensions only', scope: '600 m total, 454 m main, 146 m mast, core' },
    { title: 'Structural monitoring methodology', url: 'https://journals.sagepub.com/doi/10.1177/1475921718794953', license: 'Copyright publisher; factual dimensions only', scope: '24 columns, base and waist axes' }
  ],
  estimates: [
    'Intermediate cross-sections, orientation, column thickness and ring spacing are visual estimates.',
    'Mast taper, platforms, materials and lighting are simplified; no engineering or survey accuracy is claimed.',
    'Published waist axes vary with rounding and measurement convention. Axes represent column centerlines approximately.'
  ],
  review: { status: 'pending', contour: 'Compare waist and mast silhouette', proportions: 'Compare base, waist and crown', structure: 'Compare columns, rings and braces' }
};
