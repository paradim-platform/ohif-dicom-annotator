import { SegmentCharacteristics } from '../../components/SegmentationTable/characteristicStore';

/**
 * Links each characterized segment to the SegmentNumber it carries in the DICOM SEG.
 *
 * OHIF identifies a segment by its segmentIndex, which may have gaps (e.g. 1 and 3 once segment 2
 * is deleted), whereas DICOM requires SegmentNumber to start at 1 and increase by 1. dcmjs closes
 * the gaps when it writes the SEG (https://github.com/dcmjs-org/dcmjs/issues/339), but the frames
 * written by recent versions of the Cornerstone3D adapter keep the original segmentIndex. The
 * segments are therefore numbered here, before the SEG is generated, and this numbering is the only
 * one used by the SEG and the SR.
 */

export interface ExportedSegment {
  segmentIndex: number;
  segmentNumber: number;
  trackingID: string;
  trackingUID: string;
  characteristics: SegmentCharacteristics['characteristics'];
}

export type ViewerSegment = { segmentIndex: number; label: string };

export function getFinding(segment: Pick<SegmentCharacteristics, 'characteristics'>) {
  const finding = segment.characteristics.find(c => c.isSegmentationLabel)?.characteristic;
  return finding && typeof finding !== 'string' ? finding : undefined;
}

/**
 * Lists the reasons why a segmentation can not be exported, as messages for the annotator.
 * An empty segment that was never characterized is ignored: it is written to neither object.
 */
export function findExportProblems(
  viewerSegments: ViewerSegment[],
  segmentIndicesWithVoxels: number[],
  characterizedSegments: SegmentCharacteristics[]
): string[] {
  const withVoxels = new Set(segmentIndicesWithVoxels);
  const characterized = new Map(characterizedSegments.map(s => [Number(s.segmentId), s]));
  const known = new Set(viewerSegments.map(s => s.segmentIndex));
  const problems: string[] = [];

  if (withVoxels.size === 0) {
    problems.push('The segmentation is empty.');
  }

  viewerSegments.forEach(({ segmentIndex, label }) => {
    const segment = characterized.get(segmentIndex);
    const isCharacterized = segment !== undefined && getFinding(segment) !== undefined;

    if (withVoxels.has(segmentIndex) && !isCharacterized) {
      problems.push(`Segment ${segmentIndex} (${label}) is not characterized.`);
    } else if (!withVoxels.has(segmentIndex) && isCharacterized) {
      problems.push(`Segment ${segmentIndex} (${label}) is characterized but was not drawn.`);
    }
  });

  [...withVoxels]
    .filter(segmentIndex => !known.has(segmentIndex))
    .forEach(segmentIndex => problems.push(`Segment ${segmentIndex} is drawn but not listed.`));

  return problems;
}

/**
 * Numbers the segments that contain voxels from 1, by ascending segmentIndex.
 */
export function numberSegments(
  segmentIndicesWithVoxels: number[],
  characterizedSegments: SegmentCharacteristics[]
): ExportedSegment[] {
  return [...segmentIndicesWithVoxels]
    .sort((a, b) => a - b)
    .map((segmentIndex, position) => {
      const { trackingUID, characteristics } = characterizedSegments.find(
        s => Number(s.segmentId) === segmentIndex
      );
      const segmentNumber = position + 1;
      const label = getFinding({ characteristics }).meaning;

      return {
        segmentIndex,
        segmentNumber,
        trackingID: `${label} ${segmentNumber}`,
        trackingUID,
        characteristics,
      };
    });
}

/**
 * Checks that the generated SEG holds the expected segments, under the expected numbers and labels,
 * and that its frames refer to them. Throws otherwise, in which case nothing must be exported.
 */
export function assertSegmentsMatch(segDataset, exportedSegments: ExportedSegment[]) {
  const written = segDataset.SegmentSequence.map(s => `${Number(s.SegmentNumber)}: ${s.SegmentLabel}`);
  const expected = exportedSegments.map(s => `${s.segmentNumber}: ${getFinding(s).meaning}`);

  if (written.join() !== expected.join()) {
    throw new Error(`The DICOM SEG holds segments [${written}] instead of [${expected}].`);
  }

  const inFrames = new Set(
    segDataset.PerFrameFunctionalGroupsSequence.map(({ SegmentIdentificationSequence }) =>
      Number([SegmentIdentificationSequence].flat()[0].ReferencedSegmentNumber)
    )
  );
  if (
    inFrames.size !== exportedSegments.length ||
    exportedSegments.some(({ segmentNumber }) => !inFrames.has(segmentNumber))
  ) {
    throw new Error(`The frames of the DICOM SEG refer to segments [${[...inFrames]}].`);
  }
}
