/**
 * Exports segmentations through the real Cornerstone3D adapter and dcmjs; only the viewer state
 * (image cache, metadata, OHIF services) is simulated.
 *
 * Set EXPORT_DIR to also write the generated objects to disk (see tests/validate_exports.py).
 */
import fs from 'fs';
import path from 'path';
import dcmjs from 'dcmjs';

const mockImages = new Map();
const mockMetadata = new Map();
let mockLabelmapImageIds: string[] = [];

jest.mock('@cornerstonejs/core', () => {
  // The value of each module name is irrelevant, as long as the mocked metadata uses the same one.
  const names = new Proxy(
    {},
    { get: (_, key) => (key === 'IMAGE_PLANE' ? 'imagePlaneModule' : String(key)) }
  );
  return {
    Enums: { MetadataModules: names, TransferSyntaxes: names, VoxelManagerEnum: names },
    utilities: { FrameRange: { imageIdToFrameStart: () => undefined } },
    cache: { getImage: id => mockImages.get(id) },
    metaData: {
      get: (module, id) =>
        module === 'instance' // Read by the adapter of OHIF 3.11
          ? Object.assign({}, ...['STUDY', 'SERIES', 'IMAGE'].map(m => mockMetadata.get(`${m}_DATA|${id}`)))
          : mockMetadata.get(`${module}|${id}`),
    },
  };
});
jest.mock('@cornerstonejs/tools', () => ({
  segmentation: {
    state: {
      getSegmentation: () => ({
        representationData: { Labelmap: { imageIds: mockLabelmapImageIds } },
      }),
    },
  },
}));
// Only the SEG adapter is loaded: the entry point of the package requires a browser.
jest.mock('@cornerstonejs/adapters', () => {
  const { dirname, join } = jest.requireActual('path');
  const root = dirname(require.resolve('@cornerstonejs/adapters'));
  const file = 'adapters/Cornerstone3D/Segmentation/generateSegmentation.js';
  return {
    adaptersSEG: { Cornerstone3D: { Segmentation: jest.requireActual(join(root, file)) } },
    helpers: { downloadDICOMData: jest.fn() },
  };
});

import { onSegmentationComplete } from '../onSegmentationComplete';
import { useCharacteristicStore } from '../../components/SegmentationTable/characteristicStore';

const adapterVersion = JSON.parse(
  fs.readFileSync(path.join(path.dirname(require.resolve('@cornerstonejs/adapters')), '../../package.json'), 'utf8')
).version;

const SIZE = 32;
const SLICES = 6;
const uid = () => dcmjs.data.DicomMetaDictionary.uid();
const study = { StudyInstanceUID: uid(), series: uid(), frameOfReference: uid() };

(globalThis as any).window = globalThis;
require('../../../../../examples/lung-cancer-screening.js');
const { characteristicOptionsList } = (window as any).config;
const [findingQuestion, siteQuestion, ...otherQuestions] = characteristicOptionsList;
const [SOLID, NON_SOLID, CYST] = findingQuestion.choices;

const keyOf = c => `${c.schemeDesignator}-${c.value}`;

// The answers of a finding, as the dialog returns them. The site identifies the segment in tests.
function answers(finding, site: number, comment?: string) {
  const isShown = ({ dependsOn }) =>
    dependsOn.some(([q, a]) => q === keyOf(findingQuestion.ConceptNameCodeSequence) && a === keyOf(finding));
  const answer = ({ ConceptNameCodeSequence, isSegmentationLabel }, characteristic) => ({
    ConceptNameCodeSequence,
    isSegmentationLabel,
    characteristic,
  });

  return [
    answer(findingQuestion, finding),
    answer(siteQuestion, siteQuestion.choices[site]),
    ...otherQuestions.filter(isShown).map(q => answer(q, q.choices[1])),
    ...(comment
      ? [
          {
            ConceptNameCodeSequence: { value: '121106', schemeDesignator: 'DCM', meaning: 'Comment' },
            characteristic: comment,
          },
        ]
      : []),
  ];
}

// Each drawn segment is a square on two slices; its area identifies it in the pixel data.
function draw(segmentIndices: number[], positions = [...Array(SLICES).keys()].map(i => -i * 2)) {
  mockImages.clear();
  mockMetadata.clear();
  mockLabelmapImageIds = [];

  for (let slice = 0; slice < SLICES; slice++) {
    const imageId = `ct:${slice}`;
    const labelmap = new Uint8Array(SIZE * SIZE);
    segmentIndices.forEach(index => {
      if (slice === index || slice === index + 1) {
        for (let row = 0; row <= index; row++) {
          labelmap.fill(index, (row + index * 5) * SIZE + 2, (row + index * 5) * SIZE + 2 + index + 1);
        }
      }
    });
    mockLabelmapImageIds.push(`seg:${slice}`);
    mockImages.set(`seg:${slice}`, {
      referencedImageId: imageId, rows: SIZE, columns: SIZE, getPixelData: () => labelmap,
    });
    mockImages.set(imageId, {
      imageId, voxelManager: { getScalarData: () => new Int16Array(SIZE * SIZE) },
    });

    const position = [-10, -10, positions[slice]];
    mockMetadata.set(`STUDY_DATA|${imageId}`, {
      StudyInstanceUID: study.StudyInstanceUID, StudyDate: '20260101', StudyTime: '120000',
      StudyID: 'No Study ID', AccessionNumber: '', ReferringPhysicianName: '',
      PatientName: 'TEST^PHANTOM', PatientID: 'PHANTOM', PatientBirthDate: '', PatientSex: 'O',
    });
    mockMetadata.set(`SERIES_DATA|${imageId}`, {
      SeriesInstanceUID: study.series, Modality: 'CT', SeriesNumber: '1',
      FrameOfReferenceUID: study.frameOfReference, PositionReferenceIndicator: '',
    });
    mockMetadata.set(`IMAGE_DATA|${imageId}`, {
      SOPClassUID: '1.2.840.10008.5.1.4.1.1.2', SOPInstanceUID: `${study.series}.${slice + 1}`,
      InstanceNumber: String(slice + 1), Rows: SIZE, Columns: SIZE, SamplesPerPixel: 1,
      PhotometricInterpretation: 'MONOCHROME2', BitsAllocated: 16, BitsStored: 16, HighBit: 15,
      PixelRepresentation: 1, PixelSpacing: [0.7, 0.7], SliceThickness: 2, SpacingBetweenSlices: 2,
      ImageOrientationPatient: [1, 0, 0, 0, 1, 0], ImagePositionPatient: position,
      RescaleSlope: 1, RescaleIntercept: 0, WindowCenter: 40, WindowWidth: 400,
    });
    mockMetadata.set(`imagePlaneModule|${imageId}`, {
      imagePositionPatient: position, imageOrientationPatient: [1, 0, 0, 0, 1, 0],
    });
  }
}

const labels = new Map<number, string>();
const store = () => useCharacteristicStore.getState();

function characterize(index: number, finding, comment?: string) {
  labels.set(index, finding.meaning);
  store().setSegmentCharacteristics('seg', String(index), answers(finding, index, comment) as any);
}

async function complete(name: string, segmentIndices: number[], refuse = (_dataset): boolean => false) {
  const stored = [];
  const show = jest.fn();
  const segments = Object.fromEntries(
    segmentIndices.map(i => [i, { segmentIndex: i, label: labels.get(i) ?? 'TODO' }])
  );

  await onSegmentationComplete(
    'seg',
    store().segmentations.find(s => s.segmentationId === 'seg'),
    {
      store: {
        dicom: async dataset => {
          if (refuse(dataset)) {
            throw new Error('Refused by the archive');
          }
          stored.push(dataset);
        },
      },
    },
    {
      services: {
        segmentationService: {
          getSegmentation: () => ({ segments }),
          getRepresentationsForSegmentation: () => [{ viewportId: 'viewport' }],
          getSegmentColor: () => [120, 240, 130, 255],
        },
        uiNotificationService: { show },
      },
    }
  );

  const files = stored.map(write);
  if (process.env.EXPORT_DIR) {
    const folder = path.join(process.env.EXPORT_DIR, adapterVersion);
    fs.mkdirSync(folder, { recursive: true });
    files.forEach((file, i) =>
      fs.writeFileSync(path.join(folder, `${name}-${i ? 'sr' : 'seg'}.dcm`), Buffer.from(file))
    );
  }
  const [seg, sr] = files.map(read);
  return { seg, sr, stored, message: show.mock.calls.at(-1)[0] };
}

// Same steps as the DICOMweb data source of OHIF
function write(dataset) {
  const { DicomMetaDictionary, DicomDict } = dcmjs.data;
  const meta = {
    FileMetaInformationVersion: dataset._meta?.FileMetaInformationVersion?.Value ?? new Uint8Array([0, 1]).buffer,
    MediaStorageSOPClassUID: dataset.SOPClassUID,
    MediaStorageSOPInstanceUID: dataset.SOPInstanceUID,
    TransferSyntaxUID: '1.2.840.10008.1.2.1',
    ImplementationClassUID: '2.25.270695996825855179949881587723571202391.2.0.0',
    ImplementationVersionName: 'OHIF-3.11.0',
  };
  const dict = new DicomDict(DicomMetaDictionary.denaturalizeDataset(meta));
  dict.dict = DicomMetaDictionary.denaturalizeDataset(dataset);
  return dict.write();
}

function read(buffer) {
  return dcmjs.data.DicomMetaDictionary.naturalizeDataset(dcmjs.data.DicomMessage.readFile(buffer).dict);
}

const list = value => (value === undefined ? [] : [value].flat());
const name = item => list(item.ConceptNameCodeSequence)[0].CodeMeaning;
const child = (item, meaning) => list(item.ContentSequence).find(i => name(i) === meaning);

// What the archive says about each segment: its area in the SEG and the answers in the SR
function findings({ seg, sr, message }) {
  expect(message).toEqual(expect.objectContaining({ type: 'success' }));
  const groups = list(child(sr, 'Imaging Measurements').ContentSequence);
  const bits = new Uint8Array(list(seg.PixelData)[0]);
  const area = frame => {
    let sum = 0;
    for (let i = frame * SIZE * SIZE; i < (frame + 1) * SIZE * SIZE; i++) {
      sum += (bits[i >> 3] >> (i & 7)) & 1;
    }
    return sum;
  };

  return groups.map(group => {
    const reference = list(child(group, 'Referenced Segment').ReferencedSOPSequence)[0];
    const segment = list(seg.SegmentSequence).find(
      s => Number(s.SegmentNumber) === Number(reference.ReferencedSegmentNumber)
    );
    const frame = list(seg.PerFrameFunctionalGroupsSequence).findIndex(
      f =>
        Number(list(f.SegmentIdentificationSequence)[0].ReferencedSegmentNumber) ===
        Number(segment.SegmentNumber)
    );
    const site = list(child(group, 'Finding Site').ConceptCodeSequence)[0].CodeValue;

    expect(reference.ReferencedSOPInstanceUID).toBe(seg.SOPInstanceUID);
    expect(child(group, 'Tracking Unique Identifier').UID).toBe(segment.TrackingUID);
    expect(child(group, 'Tracking Identifier').TextValue).toBe(segment.TrackingID);

    return {
      segmentNumber: Number(segment.SegmentNumber),
      label: segment.SegmentLabel,
      finding: list(child(group, 'Finding').ConceptCodeSequence)[0].CodeMeaning,
      drawnIndex: Math.sqrt(area(frame)) - 1,
      describedIndex: siteQuestion.choices.findIndex(c => c.value === site),
    };
  });
}

const expected = (segmentNumber, index, finding) => ({
  segmentNumber, label: finding.meaning, finding: finding.meaning, drawnIndex: index, describedIndex: index,
});

beforeEach(() => {
  store().clear();
  labels.clear();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

describe('references from the report to the segments', () => {
  it('describes segments characterized in order', async () => {
    draw([1, 2, 3]);
    characterize(1, SOLID, 'Free text comment');
    characterize(2, NON_SOLID);
    characterize(3, CYST);

    expect(findings(await complete('in-order', [1, 2, 3]))).toEqual([
      expected(1, 1, SOLID), expected(2, 2, NON_SOLID), expected(3, 3, CYST),
    ]);
  });

  it('describes segments characterized out of order, including two of the same type', async () => {
    draw([1, 2, 3]);
    characterize(3, SOLID);
    characterize(1, SOLID);
    characterize(2, CYST);

    expect(findings(await complete('out-of-order', [1, 2, 3]))).toEqual([
      expected(1, 1, SOLID), expected(2, 2, CYST), expected(3, 3, SOLID),
    ]);
  });

  it('describes the remaining segments after one was deleted (dcmjs issue 339)', async () => {
    draw([1, 3]);
    characterize(3, CYST);
    characterize(2, SOLID);
    characterize(1, SOLID);
    store().deleteSegmentCharacteristics('seg', '2');

    expect(findings(await complete('deleted', [1, 3]))).toEqual([expected(1, 1, SOLID), expected(2, 3, CYST)]);
  });

  it('ignores an empty segment that was not characterized', async () => {
    draw([2]);
    characterize(2, SOLID);

    expect(findings(await complete('empty', [1, 2]))).toEqual([expected(1, 2, SOLID)]);
  });

  it('gives the same references and tracking UIDs when exported twice', async () => {
    draw([1, 3]);
    characterize(3, CYST);
    characterize(1, SOLID);

    const first = await complete('first', [1, 3]);
    characterize(3, CYST, 'Edited after the first export');
    const second = await complete('second', [1, 3]);
    const trackingUIDs = ({ seg }) => list(seg.SegmentSequence).map(s => s.TrackingUID);

    expect(findings(first)).toEqual([expected(1, 1, SOLID), expected(2, 3, CYST)]);
    expect(findings(second)).toEqual(findings(first));
    expect(trackingUIDs(second)).toEqual(trackingUIDs(first));
    expect(second.seg.SOPInstanceUID).not.toBe(first.seg.SOPInstanceUID);
  });
});

describe('positions of the frames', () => {
  // A segment of index i is drawn on the slices i and i + 1 of the viewer.
  const drawnAt = ({ seg }, positions) =>
    list(seg.PerFrameFunctionalGroupsSequence).map(frame => {
      const number = Number(list(frame.SegmentIdentificationSequence)[0].ReferencedSegmentNumber);
      const z = Number(list(frame.PlanePositionSequence)[0].ImagePositionPatient[2]);
      return { number, slice: positions.indexOf(z) };
    });

  it.each([
    ['decreasing', [10, 8, 6, 4, 2, 0]],
    ['increasing', [0, 2, 4, 6, 8, 10]],
    ['increasing, with a missing slice', [0, 2, 4, 8, 10, 12]],
  ])('are those of the slices drawn when they are ordered by %s position', async (order, positions) => {
    draw([1, 3], positions);
    characterize(1, SOLID);
    characterize(3, CYST);
    const result = await complete(`positions-${order.replace(/\W+/g, '-')}`, [1, 3]);

    expect(result.message.type).toBe('success');
    expect(new Set(drawnAt(result, positions))).toEqual(
      new Set([
        { number: 1, slice: 1 }, { number: 1, slice: 2 },
        { number: 2, slice: 3 }, { number: 2, slice: 4 },
      ])
    );
  });
});

describe('segmentations that can not be exported', () => {
  it.each([
    ['a drawn segment is not characterized', [1, 2], [2], 'Segment 1 (TODO) is not characterized.'],
    ['a characterized segment is empty', [2], [1, 2], 'was not drawn.'],
    ['nothing is drawn', [], [], 'The segmentation is empty.'],
  ])('stores nothing when %s', async (_, drawn, characterized, message) => {
    draw(drawn);
    characterized.forEach(i => characterize(i, SOLID));
    const result = await complete('refused', [1, 2]);

    expect(result.stored).toEqual([]);
    expect(result.message.type).toBe('error');
    expect(result.message.message).toContain(message);
  });

  it('stores nothing when a label differs from the characterization', async () => {
    draw([1]);
    characterize(1, SOLID);
    labels.set(1, 'renamed');

    const result = await complete('refused', [1]);

    expect(result.stored).toEqual([]);
    expect(result.message.message).toContain('holds segments [1: renamed] instead of [1: solid pulmonary nodule]');
  });
});

describe('failures of the archive', () => {
  beforeEach(() => {
    draw([1]);
    characterize(1, SOLID);
  });

  it('are reported when the segmentation is refused, and the report is not sent', async () => {
    const result = await complete('refused', [1], ({ Modality }) => Modality === 'SEG');

    expect(result.stored).toEqual([]);
    expect(result.message).toMatchObject({ type: 'error', title: 'Segmentation not stored' });
  });

  it('are reported when only the report is refused', async () => {
    const result = await complete('refused', [1], ({ Modality }) => Modality === 'SR');

    expect(result.stored.map(({ Modality }) => Modality)).toEqual(['SEG']);
    expect(result.message).toMatchObject({ type: 'error', title: 'Report not stored' });
  });
});

it('writes the name and version of the software in both objects', async () => {
  draw([1]);
  characterize(1, SOLID);

  const { seg, sr } = await complete('software', [1]);

  for (const dataset of [seg, sr]) {
    expect(dataset).toMatchObject({
      Manufacturer: 'PARADIM',
      ManufacturerModelName: 'ohif-dicom-annotator',
      SoftwareVersions: require('../../../package.json').version,
    });
  }
});
