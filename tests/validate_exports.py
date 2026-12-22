"""Validates the DICOM objects written by the tests with two independent tools.

dciodvfy checks each object against the DICOM standard. highdicom then reads each report and
follows its references to the segments.

Usage: python validate_exports.py EXPORT_DIR
"""
import subprocess
import sys
from pathlib import Path

import highdicom as hd


def check_standard(path: Path) -> None:
    result = subprocess.run(['dciodvfy', str(path)], capture_output=True, text=True)
    lines = result.stderr.splitlines()
    errors = [line for line in lines if line.startswith('Error')]
    assert not errors, '\n'.join([str(path), *errors])
    # The type of the object is printed once it was recognized and checked.
    assert {'EnhancedSR', 'Segmentation'} & set(lines), f'{path} was not checked: {result.stderr}'


def check_references(sr_path: Path) -> int:
    seg = hd.seg.segread(sr_path.with_name(sr_path.name.replace('-sr.dcm', '-seg.dcm')))
    report = hd.sr.srread(sr_path)
    groups = report.content.get_volumetric_roi_measurement_groups()

    described = []
    for group in groups:
        reference = group.referenced_segment
        (number,) = reference.referenced_segment_numbers
        segment = seg.get_segment_description(number)

        assert reference.referenced_sop_instance_uid == seg.SOPInstanceUID
        assert group.tracking_uid == segment.tracking_uid
        assert group.tracking_identifier == segment.tracking_id
        assert group.finding_type.meaning == segment.segment_label
        described.append(number)

    assert described == list(seg.segment_numbers), 'every segment must be described once'
    return len(groups)


def main(folder: Path) -> None:
    reports = sorted(folder.glob('*/*-sr.dcm'))
    assert reports, f'no report in {folder}'

    for path in sorted(folder.glob('*/*.dcm')):
        check_standard(path)
    for path in reports:
        print(f'{path.relative_to(folder)}: {check_references(path)} segments')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
