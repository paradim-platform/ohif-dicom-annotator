/**
 * Questionnaire used on PARADIM for the annotation of lung cancer screening CT studies.
 *
 * Only the keys read by the extension are given here. Add them to the app config of your OHIF
 * deployment, next to its data sources and authentication settings.
 *
 * Coding schemes: DCM (DICOM), SCT (SNOMED CT), RADLEX (RadLex), and 99PARADIM, a local scheme for
 * the concepts without a published equivalent. DICOM requires the designator of a local scheme to
 * begin with "99".
 */
const ABNORMAL_STRUCTURE = {
  value: '49755003',
  schemeDesignator: 'SCT',
  meaning: 'Morphologically Abnormal Structure',
};
const NODULE = { value: '27925004', schemeDesignator: 'SCT', meaning: 'Nodule' };
const CYST = { value: '367643001', schemeDesignator: 'SCT', meaning: 'Cyst' };

window.config = {
  ...window.config,
  institutionName: 'CRIUCPQ',
  characteristicOptionsList: [
    {
      isSegmentationLabel: true, // The answer becomes the label of the segment.
      ConceptNameCodeSequence: { value: '121071', schemeDesignator: 'DCM', meaning: 'Finding' },
      choices: [
        {
          value: 'RID50151',
          schemeDesignator: 'RADLEX',
          meaning: 'solid pulmonary nodule',
          rgbValues: [120, 240, 130],
          segmentedPropertyCategory: ABNORMAL_STRUCTURE,
          segmentedPropertyType: NODULE,
        },
        {
          value: 'RID50153',
          schemeDesignator: 'RADLEX',
          meaning: 'non-solid pulmonary nodule',
          rgbValues: [120, 230, 230],
          segmentedPropertyCategory: ABNORMAL_STRUCTURE,
          segmentedPropertyType: NODULE,
        },
        {
          value: '107',
          schemeDesignator: '99PARADIM',
          meaning: 'atypical cyst',
          rgbValues: [230, 75, 50],
          segmentedPropertyCategory: ABNORMAL_STRUCTURE,
          segmentedPropertyType: CYST,
        },
      ],
    },
    {
      ConceptNameCodeSequence: { value: '363698007', schemeDesignator: 'SCT', meaning: 'Finding Site' },
      choices: [
        { value: '115', schemeDesignator: '99PARADIM', meaning: 'not answered' },
        { value: 'RID1304', schemeDesignator: 'RADLEX', meaning: 'apical segment of upper lobe of right lung' },
        { value: 'RID1306', schemeDesignator: 'RADLEX', meaning: 'posterior segment of upper lobe of right lung' },
        { value: 'RID1308', schemeDesignator: 'RADLEX', meaning: 'anterior segment of upper lobe of right lung' },
        { value: 'RID1311', schemeDesignator: 'RADLEX', meaning: 'lateral segment of middle lobe of right lung' },
        { value: 'RID1313', schemeDesignator: 'RADLEX', meaning: 'medial segment of middle lobe of right lung' },
        { value: 'RID1316', schemeDesignator: 'RADLEX', meaning: 'superior segment of lower lobe of right lung' },
        { value: 'RID1318', schemeDesignator: 'RADLEX', meaning: 'medial basal segment of lower lobe of right lung' },
        { value: 'RID1320', schemeDesignator: 'RADLEX', meaning: 'anterior basal segment of lower lobe of right lung' },
        { value: 'RID1322', schemeDesignator: 'RADLEX', meaning: 'lateral basal segment of lower lobe of right lung' },
        { value: 'RID1324', schemeDesignator: 'RADLEX', meaning: 'posterior basal segment of lower lobe of right lung' },
        { value: 'RID1329', schemeDesignator: 'RADLEX', meaning: 'apicoposterior segment of upper lobe of left lung' },
        { value: 'RID1331', schemeDesignator: 'RADLEX', meaning: 'anterior segment of upper lobe of left lung' },
        { value: 'RID1328', schemeDesignator: 'RADLEX', meaning: 'superior division of upper lobe of left lung' },
        { value: 'RID1334', schemeDesignator: 'RADLEX', meaning: 'inferior segment of lingula' },
        { value: 'RID1339', schemeDesignator: 'RADLEX', meaning: 'superior segment of lower lobe of left lung' },
        { value: 'RID1341', schemeDesignator: 'RADLEX', meaning: 'anteromedial basal segment of lower lobe of left lung' },
        { value: 'RID1343', schemeDesignator: 'RADLEX', meaning: 'lateral basal segment of lower lobe of left lung' },
        { value: 'RID1345', schemeDesignator: 'RADLEX', meaning: 'posterior basal segment of lower lobe of left lung' },
      ],
    },
    {
      dependsOn: [
        ['DCM-121071', 'RADLEX-RID50151'],
        ['DCM-121071', 'RADLEX-RID50153'],
      ],
      ConceptNameCodeSequence: { value: 'RID50152', schemeDesignator: 'RADLEX', meaning: 'part-solid pulmonary nodule' },
      choices: [
        { value: 'RID28475', schemeDesignator: 'RADLEX', meaning: 'no' },
        { value: 'RID28474', schemeDesignator: 'RADLEX', meaning: 'yes' },
        { value: '100', schemeDesignator: '99PARADIM', meaning: 'N/A' },
      ],
    },
    {
      dependsOn: [['DCM-121071', 'RADLEX-RID50151']],
      ConceptNameCodeSequence: { value: '101', schemeDesignator: '99PARADIM', meaning: 'Complete, central, popcorn, or concentric ring calcifications' },
      choices: [
        { value: 'RID28475', schemeDesignator: 'RADLEX', meaning: 'no' },
        { value: 'RID28474', schemeDesignator: 'RADLEX', meaning: 'yes' },
        { value: '100', schemeDesignator: '99PARADIM', meaning: 'N/A' },
      ],
    },
    {
      dependsOn: [['DCM-121071', 'RADLEX-RID50151']],
      ConceptNameCodeSequence: { value: '102', schemeDesignator: '99PARADIM', meaning: 'Fat-containing nodule' },
      choices: [
        { value: 'RID28475', schemeDesignator: 'RADLEX', meaning: 'no' },
        { value: 'RID28474', schemeDesignator: 'RADLEX', meaning: 'yes' },
        { value: '100', schemeDesignator: '99PARADIM', meaning: 'N/A' },
      ],
    },
    {
      dependsOn: [['DCM-121071', 'RADLEX-RID50151']],
      ConceptNameCodeSequence: { value: '104', schemeDesignator: '99PARADIM', meaning: 'Juxtapleural, smooth margins, oval, lentiform, or triangular' },
      choices: [
        { value: 'RID28475', schemeDesignator: 'RADLEX', meaning: 'no' },
        { value: 'RID28474', schemeDesignator: 'RADLEX', meaning: 'yes' },
        { value: '100', schemeDesignator: '99PARADIM', meaning: 'N/A' },
      ],
    },
    {
      dependsOn: [['DCM-121071', 'RADLEX-RID50151']],
      ConceptNameCodeSequence: { value: '105', schemeDesignator: '99PARADIM', meaning: 'Airway nodule: Subsegmental' },
      choices: [
        { value: 'RID28475', schemeDesignator: 'RADLEX', meaning: 'no' },
        { value: 'RID28474', schemeDesignator: 'RADLEX', meaning: 'yes' },
        { value: '100', schemeDesignator: '99PARADIM', meaning: 'N/A' },
      ],
    },
    {
      dependsOn: [['DCM-121071', 'RADLEX-RID50151']],
      ConceptNameCodeSequence: { value: '113', schemeDesignator: '99PARADIM', meaning: 'Airway nodule: Segmental or more proximal' },
      choices: [
        { value: 'RID28475', schemeDesignator: 'RADLEX', meaning: 'no' },
        { value: 'RID28474', schemeDesignator: 'RADLEX', meaning: 'yes' },
        { value: '100', schemeDesignator: '99PARADIM', meaning: 'N/A' },
      ],
    },
    {
      dependsOn: [['DCM-121071', 'RADLEX-RID50151']],
      ConceptNameCodeSequence: { value: '114', schemeDesignator: '99PARADIM', meaning: 'spiculation' },
      choices: [
        { value: 'RID28475', schemeDesignator: 'RADLEX', meaning: 'no' },
        { value: 'RID28474', schemeDesignator: 'RADLEX', meaning: 'yes' },
        { value: '100', schemeDesignator: '99PARADIM', meaning: 'N/A' },
      ],
    },
    {
      dependsOn: [['DCM-121071', '99PARADIM-107']],
      ConceptNameCodeSequence: { value: '108', schemeDesignator: '99PARADIM', meaning: 'Thick-walled cyst (>=2mm - symmetric, asymmetric, or nodular)' },
      choices: [
        { value: 'RID28475', schemeDesignator: 'RADLEX', meaning: 'no' },
        { value: 'RID28474', schemeDesignator: 'RADLEX', meaning: 'yes' },
        { value: '100', schemeDesignator: '99PARADIM', meaning: 'N/A' },
      ],
    },
    {
      dependsOn: [['DCM-121071', '99PARADIM-107']],
      ConceptNameCodeSequence: { value: '109', schemeDesignator: '99PARADIM', meaning: 'Thin-walled cyst (uniform wall thickness < 2 mm)' },
      choices: [
        { value: 'RID28475', schemeDesignator: 'RADLEX', meaning: 'no' },
        { value: 'RID28474', schemeDesignator: 'RADLEX', meaning: 'yes' },
        { value: '100', schemeDesignator: '99PARADIM', meaning: 'N/A' },
      ],
    },
    {
      dependsOn: [['DCM-121071', '99PARADIM-107']],
      ConceptNameCodeSequence: { value: '110', schemeDesignator: '99PARADIM', meaning: 'Unilocular cyst' },
      choices: [
        { value: 'RID28475', schemeDesignator: 'RADLEX', meaning: 'no' },
        { value: 'RID28474', schemeDesignator: 'RADLEX', meaning: 'yes' },
        { value: '100', schemeDesignator: '99PARADIM', meaning: 'N/A' },
      ],
    },
    {
      dependsOn: [['DCM-121071', '99PARADIM-107']],
      ConceptNameCodeSequence: { value: '111', schemeDesignator: '99PARADIM', meaning: 'Multilocular cyst' },
      choices: [
        { value: 'RID28475', schemeDesignator: 'RADLEX', meaning: 'no' },
        { value: 'RID28474', schemeDesignator: 'RADLEX', meaning: 'yes' },
        { value: '100', schemeDesignator: '99PARADIM', meaning: 'N/A' },
      ],
    },
    {
      dependsOn: [['DCM-121071', '99PARADIM-107']],
      ConceptNameCodeSequence: { value: '112', schemeDesignator: '99PARADIM', meaning: 'Cyst with opacity (nodular, ground glass, or consolidation)' },
      choices: [
        { value: 'RID28475', schemeDesignator: 'RADLEX', meaning: 'no' },
        { value: 'RID28474', schemeDesignator: 'RADLEX', meaning: 'yes' },
        { value: '100', schemeDesignator: '99PARADIM', meaning: 'N/A' },
      ],
    },
  ],
};
