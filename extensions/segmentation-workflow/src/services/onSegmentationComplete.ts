import { helpers } from '@cornerstonejs/adapters';
import { createDicomSEG, ExportNotAllowedError } from './dicom/seg';
import { createDicomSRForSegmentation } from './dicom/sr';
import { SegmentationCharacteristics } from '../components/SegmentationTable/characteristicStore';
import { retrieveUserName, toDICOMPN } from './dicom/utils';

const { downloadDICOMData } = helpers;

export function onSegmentationComplete(
  segmentationId: string,
  segmentationCharacteristics: SegmentationCharacteristics | undefined,
  activeDatasource,
  serviceManager,
  download: boolean = false
) {
  const { segmentationService, uiNotificationService } = serviceManager.services;
  const authorName = toDICOMPN(retrieveUserName()) || 'UNKNOWN^AUTHOR';

  let segDataset;
  let srDataset;

  // Both objects are generated before any of them is stored: if the report can not be linked to
  // the segments with certainty, nothing is exported.
  try {
    const { segmentation, exportedSegments } = createDicomSEG(
      segmentationId,
      {},
      segmentationService,
      segmentationCharacteristics?.segments ?? []
    );
    segDataset = segmentation.dataset;
    segDataset.SeriesDescription = 'Segmentation';

    srDataset = createDicomSRForSegmentation(segDataset, exportedSegments, authorName).dataset;
  } catch (error) {
    console.error('Segmentation export cancelled:', error);
    uiNotificationService.show({
      title: 'Segmentation not exported',
      message:
        error instanceof ExportNotAllowedError
          ? error.message
          : `The DICOM objects could not be generated. ${error.message}`,
      type: 'error',
    });
    return;
  }

  // If the CT StudyID==='', ohif add "No Study ID". This revert to the original value.
  // ---------------------------------------------
  if (segDataset.StudyID === 'No Study ID') {
    segDataset.StudyID = '';
  }
  if (srDataset.StudyID === 'No Study ID') {
    srDataset.StudyID = '';
  }

  segDataset.ContentCreatorName = authorName;

  // Store SEG and SR
  // ------------
  if (download) {
    const timestamp = new Date().toISOString().slice(0, 10);

    downloadDICOMData(segDataset, `seg_${timestamp}.dcm`);
    downloadDICOMData(srDataset, `sr_${timestamp}.dcm`);
  } else {
    activeDatasource.store.dicom(segDataset);
    activeDatasource.store.dicom(srDataset);
  }

  uiNotificationService.show({
    title: 'On Segmentation Complete',
    message: 'Segmentation complete',
    type: 'success',
  });
}
