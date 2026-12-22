import { metaData } from '@cornerstonejs/core';

/**
 * Keeps the frames of the DICOM SEG at the position of the slices they were drawn on.
 *
 * dcmjs sorts the source images by decreasing position along the scan axis, then gives the
 * position of the n-th sorted image to the n-th slice of the labelmap. OHIF orders most series the
 * same way, but falls back to the instance number when the slices are not evenly spaced. The masks
 * are then mirrored along the scan axis if the instance numbers follow the opposite direction. The
 * slices are therefore sorted here, as dcmjs does, before the SEG is generated.
 */

type LabelmapImage = { referencedImageId?: string };

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: number[], b: number[]) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

function getPlane({ referencedImageId }: LabelmapImage) {
  const { imagePositionPatient, imageOrientationPatient } =
    metaData.get('imagePlaneModule', referencedImageId) ?? {};

  if (!imagePositionPatient || !imageOrientationPatient) {
    throw new Error('The position of the source images is unknown.');
  }
  return {
    position: Array.from<number>(imagePositionPatient),
    orientation: Array.from<number>(imageOrientationPatient),
  };
}

export function sortByPosition<T extends LabelmapImage>(images: T[]): T[] {
  const { orientation } = getPlane(images[0]);
  const scanAxis = cross(orientation.slice(0, 3), orientation.slice(3, 6));

  return images
    .map(image => ({ image, distance: dot(getPlane(image).position, scanAxis) }))
    .sort((a, b) => b.distance - a.distance)
    .map(({ image }) => image);
}

/**
 * Checks that each frame of the generated SEG has the position of the slice it was drawn on.
 * Throws otherwise, in which case nothing must be exported.
 */
export function assertFramePositionsMatch(
  segDataset,
  labelmaps2D: { segmentsOnLabelmap: number[] }[],
  images: LabelmapImage[]
) {
  const first = value => [value].flat()[0];
  const slicesDrawn = new Map<number, number[]>();
  labelmaps2D.forEach(({ segmentsOnLabelmap }, slice) =>
    segmentsOnLabelmap.forEach(segmentNumber =>
      slicesDrawn.set(segmentNumber, [...(slicesDrawn.get(segmentNumber) ?? []), slice])
    )
  );

  // The frames of a segment are written in the order of the slices.
  segDataset.PerFrameFunctionalGroupsSequence.forEach(frame => {
    const segmentNumber = Number(first(frame.SegmentIdentificationSequence).ReferencedSegmentNumber);
    const slice = slicesDrawn.get(segmentNumber)?.shift();
    const written = first(frame.PlanePositionSequence).ImagePositionPatient.map(Number);
    const expected = slice === undefined ? undefined : getPlane(images[slice]).position;

    if (!expected || expected.some((value, axis) => Math.abs(value - written[axis]) > 0.01)) {
      throw new Error(
        `A frame of segment ${segmentNumber} is at position [${written}] instead of [${expected}].`
      );
    }
  });

  if ([...slicesDrawn.values()].some(slices => slices.length > 0)) {
    throw new Error('Slices are missing from the DICOM SEG.');
  }
}
