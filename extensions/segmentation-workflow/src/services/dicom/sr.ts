import dcmjs from 'dcmjs';
import { ExportedSegment } from './segmentReferences';

const { CodedConcept } = dcmjs.sr.coding;
const {
  CodeContentItem,
  ContainerContentItem,
  RelationshipTypes,
  TextContentItem,
  ImageContentItem,
  PNameContentItem,
  UIDRefContentItem,
} = dcmjs.sr.valueTypes;
const { StructuredReport } = dcmjs.derivations;

const dcm = (value: string, meaning: string) =>
  new CodedConcept({ value, schemeDesignator: 'DCM', meaning });

const toConcept = ({ value, schemeDesignator, meaning }) =>
  new CodedConcept({ value, schemeDesignator, meaning });

/**
 * Generates the report of a DICOM SEG: an Enhanced SR following TID 1500 (Measurement Report),
 * with one TID 1411 group (Volumetric ROI Measurements and Qualitative Evaluations) per segment.
 * The groups only carry qualitative evaluations; measurements are optional in TID 1411.
 */
export function createDicomSRForSegmentation(
  segDataset,
  exportedSegments: ExportedSegment[],
  authorName: string
) {
  const sr = new StructuredReport([segDataset]);

  sr.dataset.SeriesDescription = 'Characteristics';
  sr.dataset.InstanceNumber = '1';
  sr.dataset.CompletionFlag = 'COMPLETE';
  sr.dataset.VerificationFlag = 'UNVERIFIED';
  sr.dataset.ReferencedPerformedProcedureStepSequence = [];
  sr.dataset.PerformedProcedureCodeSequence = [];
  // Set by dcmjs on every derived object, but not an attribute of structured reports.
  delete sr.dataset.ImageComments;

  sr.dataset.AuthorObserverSequence = [
    {
      InstitutionName: window.config?.['institutionName'] || '',
      InstitutionCodeSequence: [],
      ObserverType: 'PSN',
      PersonName: authorName,
      PersonIdentificationCodeSequence: [],
    },
  ];

  sr.dataset.CurrentRequestedProcedureEvidenceSequence = [
    {
      StudyInstanceUID: segDataset.StudyInstanceUID,
      ReferencedSeriesSequence: [
        {
          SeriesInstanceUID: segDataset.SeriesInstanceUID,
          ReferencedSOPSequence: [
            {
              ReferencedSOPClassUID: segDataset.SOPClassUID,
              ReferencedSOPInstanceUID: segDataset.SOPInstanceUID,
            },
          ],
        },
      ],
    },
  ];

  if (typeof sr.dataset.SpecificCharacterSet === 'undefined') {
    sr.dataset.SpecificCharacterSet = 'ISO_IR 192';
  }

  Object.assign(sr.dataset, makeRootContainer(segDataset, exportedSegments, authorName));

  return sr;
}

// TID 1500 - Measurement Report
function makeRootContainer(segDataset, exportedSegments: ExportedSegment[], authorName: string) {
  const root = new ContainerContentItem({
    name: dcm('126000', 'Imaging Measurement Report'),
    templateID: '1500',
  });

  const imagingMeasurements = new ContainerContentItem({
    name: dcm('126010', 'Imaging Measurements'),
    relationshipType: RelationshipTypes.CONTAINS,
  });
  const sourceSeriesUID = getSourceSeriesUID(segDataset);
  imagingMeasurements.ContentSequence = exportedSegments.map(segment =>
    makeMeasurementGroup(segDataset, sourceSeriesUID, segment)
  );

  root.ContentSequence = [
    // TID 1001 - Observation Context
    new CodeContentItem({
      name: dcm('121005', 'Observer Type'),
      value: dcm('121006', 'Person'),
      relationshipType: RelationshipTypes.HAS_OBS_CONTEXT,
    }),
    new PNameContentItem({
      name: dcm('121008', 'Person Observer Name'),
      value: authorName,
      relationshipType: RelationshipTypes.HAS_OBS_CONTEXT,
    }),
    imagingMeasurements,
  ];

  return root;
}

// TID 1411 - Volumetric ROI Measurements and Qualitative Evaluations
function makeMeasurementGroup(segDataset, sourceSeriesUID: string, segment: ExportedSegment) {
  const group = new ContainerContentItem({
    name: dcm('125007', 'Measurement Group'),
    relationshipType: RelationshipTypes.CONTAINS,
    templateID: '1411',
  });

  const referencedSegment = new ImageContentItem({
    name: dcm('121191', 'Referenced Segment'),
    relationshipType: RelationshipTypes.CONTAINS,
    referencedSOPClassUID: segDataset.SOPClassUID,
    referencedSOPInstanceUID: segDataset.SOPInstanceUID,
  });
  // The dcmjs ImageContentItem constructor does not write the ReferencedSegmentNumber.
  referencedSegment.ReferencedSOPSequence[0].ReferencedSegmentNumber = segment.segmentNumber;

  group.ContentSequence = [
    // The tracking identifiers are those of the segment in the DICOM SEG.
    new TextContentItem({
      name: dcm('112039', 'Tracking Identifier'),
      value: segment.trackingID,
      relationshipType: RelationshipTypes.HAS_OBS_CONTEXT,
    }),
    new UIDRefContentItem({
      name: dcm('112040', 'Tracking Unique Identifier'),
      value: segment.trackingUID,
      relationshipType: RelationshipTypes.HAS_OBS_CONTEXT,
    }),
    ...segment.characteristics.filter(c => c.isSegmentationLabel).map(makeFinding),
    referencedSegment,
    new UIDRefContentItem({
      name: dcm('121232', 'Source series for segmentation'),
      value: sourceSeriesUID,
      relationshipType: RelationshipTypes.CONTAINS,
    }),
    ...segment.characteristics.filter(c => !c.isSegmentationLabel).map(makeEvaluation),
  ];

  return group;
}

const makeFinding = ({ characteristic }) =>
  new CodeContentItem({
    name: dcm('121071', 'Finding'),
    value: toConcept(characteristic),
    relationshipType: RelationshipTypes.CONTAINS,
  });

// A qualitative evaluation: a coded answer, or a text for the comment.
function makeEvaluation({ ConceptNameCodeSequence, characteristic }) {
  const name = toConcept(ConceptNameCodeSequence);
  const relationshipType = RelationshipTypes.CONTAINS;

  return typeof characteristic === 'string'
    ? new TextContentItem({ name, value: characteristic, relationshipType })
    : new CodeContentItem({ name, value: toConcept(characteristic), relationshipType });
}

function getSourceSeriesUID(segDataset): string {
  const [series] = [segDataset.ReferencedSeriesSequence].flat();

  if (!series?.SeriesInstanceUID) {
    throw new Error('The DICOM SEG does not reference its source series.');
  }
  return series.SeriesInstanceUID;
}
