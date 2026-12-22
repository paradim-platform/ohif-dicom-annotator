import { helpers } from '@cornerstonejs/adapters';
import { createDicomSEG, ExportNotAllowedError } from './dicom/seg';
import { createDicomSRForSegmentation } from './dicom/sr';
import { SegmentationCharacteristics } from '../components/SegmentationTable/characteristicStore';
import { retrieveUserName, toDICOMPN } from './dicom/utils';
import { version } from '../id';

const { downloadDICOMData } = helpers;

// Identifies the software, and its version, which wrote the objects.
const EQUIPMENT = {
  Manufacturer: 'PARADIM',
  ManufacturerModelName: 'ohif-dicom-annotator',
  SoftwareVersions: version,
};

export async function onSegmentationComplete(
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

    Object.assign(segDataset, EQUIPMENT);
    Object.assign(srDataset, EQUIPMENT);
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
    uiNotificationService.show({
      title: 'Segmentation being stored',
      message: 'Wait for the confirmation before leaving the page.',
      type: 'info',
    });

    // The report is only sent once its segmentation is stored, so that it never refers to a
    // missing object.
    let isSegStored = false;
    try {
      await activeDatasource.store.dicom(segDataset);
      isSegStored = true;
      await activeDatasource.store.dicom(srDataset);
    } catch (error) {
      console.error('Segmentation storage failed:', error);
      uiNotificationService.show({
        title: isSegStored ? 'Report not stored' : 'Segmentation not stored',
        message: isSegStored
          ? 'The segmentation was stored, but the archive did not confirm its report. Complete the segmentation again to store both.'
          : 'The archive did not confirm the storage. Complete the segmentation again.',
        type: 'error',
      });
      return;
    }
  }

  uiNotificationService.show({
    title: 'On Segmentation Complete',
    message: 'Segmentation complete',
    type: 'success',
  });
}
