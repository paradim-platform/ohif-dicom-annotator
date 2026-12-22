import { adaptersSEG } from '@cornerstonejs/adapters';
import { segmentation as cornerstoneToolsSegmentation } from '@cornerstonejs/tools';
import { cache, metaData } from '@cornerstonejs/core';
import dcmjs from 'dcmjs';
import { SegmentCharacteristics } from '../../components/SegmentationTable/characteristicStore';
import { assertFramePositionsMatch, sortByPosition } from './slicePositions';
import {
  ExportedSegment,
  ViewerSegment,
  assertSegmentsMatch,
  findExportProblems,
  getFinding,
  numberSegments,
} from './segmentReferences';

const { generateSegmentation } = adaptersSEG.Cornerstone3D.Segmentation;

const TISSUE = { value: '85756007', schemeDesignator: 'SCT', meaning: 'Tissue' };

const toCodeSequence = ({ value, schemeDesignator, meaning }) => ({
  CodeValue: value,
  CodingSchemeDesignator: schemeDesignator,
  CodeMeaning: meaning,
});

export class ExportNotAllowedError extends Error {}

/**
 * Generates the DICOM SEG, and returns it with the segments it holds and their SegmentNumber.
 */
export function createDicomSEG(
  segmentationId: string,
  options: object,
  segmentationService,
  characterizedSegments: SegmentCharacteristics[]
) {
  const segmentation = cornerstoneToolsSegmentation.state.getSegmentation(segmentationId);

  const { imageIds } = segmentation.representationData.Labelmap;

  const segImages = sortByPosition(imageIds.map(imageId => cache.getImage(imageId)));
  const referencedImages = segImages.map(image => cache.getImage(image.referencedImageId));
  const labelmaps2D = [];

  let z = 0;

  for (const segImage of segImages) {
    const segmentsOnLabelmap = new Set();
    const pixelData = segImage.getPixelData();
    const { rows, columns } = segImage;

    // Use a single pass through the pixel data
    for (let i = 0; i < pixelData.length; i++) {
      const segment = pixelData[i];
      if (segment !== 0) {
        segmentsOnLabelmap.add(segment);
      }
    }

    labelmaps2D[z++] = {
      segmentsOnLabelmap: Array.from(segmentsOnLabelmap),
      pixelData,
      rows,
      columns,
    };
  }

  const allSegmentsOnLabelmap = labelmaps2D.map(labelmap => labelmap.segmentsOnLabelmap);

  const labelmap3D = {
    segmentsOnLabelmap: Array.from(new Set(allSegmentsOnLabelmap.flat())),
    metadata: [],
    labelmaps2D,
  };

  const segmentationInOHIF = segmentationService.getSegmentation(segmentationId);
  const representations = segmentationService.getRepresentationsForSegmentation(segmentationId);

  const problems = findExportProblems(
    Object.values<ViewerSegment>(segmentationInOHIF.segments).filter(Boolean),
    labelmap3D.segmentsOnLabelmap,
    characterizedSegments
  );
  if (problems.length > 0) {
    throw new ExportNotAllowedError(problems.join(' '));
  }

  const exportedSegments = numberSegments(labelmap3D.segmentsOnLabelmap, characterizedSegments);
  renumberLabelmap(labelmap3D, exportedSegments);

  exportedSegments.forEach(exportedSegment => {
    const { segmentIndex, segmentNumber } = exportedSegment;
    const segment = segmentationInOHIF.segments[segmentIndex];
    const { label } = segment;
    const finding = getFinding(exportedSegment);

    const firstRepresentation = representations[0];
    const color = segmentationService.getSegmentColor(
      firstRepresentation.viewportId,
      segmentationId,
      segmentIndex
    );

    const RecommendedDisplayCIELabValue = dcmjs.data.Colors.rgb2DICOMLAB(
      color.slice(0, 3).map(value => value / 255)
    ).map(value => Math.round(value));

    const segmentMetadata = {
      SegmentNumber: segmentNumber.toString(),
      SegmentLabel: label,
      SegmentAlgorithmType: segment?.algorithmType || 'MANUAL',
      SegmentAlgorithmName: segment?.algorithmName || 'OHIF Brush',
      RecommendedDisplayCIELabValue,
      // Declared with the answer in the configuration. By default, the answer itself is the type.
      SegmentedPropertyCategoryCodeSequence: toCodeSequence(
        finding.segmentedPropertyCategory ?? TISSUE
      ),
      SegmentedPropertyTypeCodeSequence: toCodeSequence(finding.segmentedPropertyType ?? finding),
    };
    labelmap3D.metadata[segmentNumber] = segmentMetadata;
  });

  const generatedSegmentation = generateSegmentation(
    referencedImages,
    labelmap3D,
    metaData,
    options
  );

  const { SegmentSequence } = generatedSegmentation.dataset;
  assertSegmentsMatch(generatedSegmentation.dataset, exportedSegments);
  assertFramePositionsMatch(generatedSegmentation.dataset, labelmap3D.labelmaps2D, segImages);

  // dcmjs only copies the attributes it knows when it renumbers the segments, so the tracking
  // identifiers have to be added afterwards.
  exportedSegments.forEach(({ trackingID, trackingUID }, position) => {
    SegmentSequence[position].TrackingID = trackingID;
    SegmentSequence[position].TrackingUID = trackingUID;
  });

  completeSourceImageReferences(generatedSegmentation.dataset);

  return { segmentation: generatedSegmentation, exportedSegments };
}

// Recent versions of the adapter reference the source image of each frame without the class of the
// image nor the codes stating the purpose of the reference, all of which are required.
function completeSourceImageReferences(dataset) {
  const asArray = value => (value ? [value].flat() : []);
  const sopClassUIDs = new Map(
    asArray(dataset.ReferencedSeriesSequence)
      .flatMap(series => asArray(series.ReferencedInstanceSequence))
      .map(image => [image.ReferencedSOPInstanceUID, image.ReferencedSOPClassUID])
  );

  asArray(dataset.PerFrameFunctionalGroupsSequence)
    .flatMap(frame => asArray(frame.DerivationImageSequence))
    .forEach(derivation => {
      derivation.DerivationCodeSequence ??= toCodeSequence({
        value: '113076',
        schemeDesignator: 'DCM',
        meaning: 'Segmentation',
      });
      asArray(derivation.SourceImageSequence).forEach(image => {
        image.ReferencedSOPClassUID ??= sopClassUIDs.get(image.ReferencedSOPInstanceUID);
        image.PurposeOfReferenceCodeSequence ??= toCodeSequence({
          value: '121322',
          schemeDesignator: 'DCM',
          meaning: 'Source image for image processing operation',
        });
      });
    });
}

// Replaces each segmentIndex by its SegmentNumber, in copies of the pixel data of the viewer.
function renumberLabelmap(labelmap3D, exportedSegments: ExportedSegment[]) {
  const numbers = new Map(exportedSegments.map(s => [s.segmentIndex, s.segmentNumber]));

  labelmap3D.segmentsOnLabelmap = exportedSegments.map(s => s.segmentNumber);
  labelmap3D.labelmaps2D = labelmap3D.labelmaps2D.map(labelmap2D => ({
    ...labelmap2D,
    segmentsOnLabelmap: labelmap2D.segmentsOnLabelmap.map(index => numbers.get(index)),
    pixelData: labelmap2D.pixelData.map(index => numbers.get(index) ?? 0),
  }));
}
