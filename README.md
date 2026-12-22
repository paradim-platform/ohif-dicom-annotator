# OHIF DICOM Annotator

An [OHIF Viewer](https://ohif.org/) extension + mode that lets a reader draw segmentations and, for
each segment, answer a list of pre-defined questions. When the reader is done, the tool
produces **two DICOM objects**:

- a **DICOM SEG** (`Segmentation`) containing the labelmap;
- a **DICOM SR** (`Structured Report`) containing the answers, each one linked back to the segment
  it describes.

The questions, their allowed answers, their semantic codes (SCT / RadLex / a local scheme) and their
conditional display rules are entirely configurable: they live in the OHIF app config, so a new
annotation protocol can be deployed by editing a config file — no rebuild of the extension needed.

The app was built for annotation of a lung cancer screening image collection (CT nodule/cyst characterization), but the tool can be configured easily for other use-cases. It was deployed on the PARADIM platform (https://doi.org/10.1007/s10278-025-01554-y).

Developed and tested against **OHIF 3.11.1** (peer dependencies `^3.10.2`).

---

## What it does

- Replaces OHIF's stock segmentation panel with one that shows the patient name/ID (with copy
  buttons), the usual segmentation toolbox (brush, eraser, threshold, shapes, interpolation,
  bidirectional, etc.), and an enhanced segmentation table.
- New segmentations and segments start with the placeholder label `TODO`, so un-annotated segments
  are easy to spot.

  <img src="images/fig-segmentation-panel.png" alt="Segmentation panel with a drawn segment labeled 'solid pulmonary nodule'" width="500">

- Clicking **Edit** on a segment opens a questionnaire dialog built from your configuration: one
  dropdown per question, an optional free-text comment, and questions that can conditionally
  show/hide based on previous answers. Re-opening a segment restores its previously saved answers.

  <img src="images/fig-characteristics-form.png" alt="Edit Segmentation Characteristics dialog with a list of coded questions" width="400">

- One designated question drives the segment's **label** and **color** automatically, so the same
  finding type always looks the same across readers and cases.
- The segmentation menu gains two actions:
  - **Complete Segmentation** — sends the SEG and SR to the connected PACS/server.
  - **Complete and Download** — saves both files locally.
- The mode restricts itself to studies that contain a CT or MR series.

---

## The DICOM output

- The **SEG** contains the labelmap, with each segment's label and display color taken from the
  panel, and its category and type (e.g. *Nodule*) from the configuration.
- The **SR** is an Enhanced SR following TID 1500 (*Measurement Report*), with one TID 1411 group per
  segment. Each group references its segment in the SEG and records the finding and every answered
  question, plus the free-text comment if one was entered. It contains no measurement.
- A segment has the same tracking identifier and tracking UID in both objects.
- Nothing is exported while a drawn segment is not characterized, or a characterized segment is not
  drawn.
- If your OHIF deployment has an OIDC/SSO login configured, the logged-in user's name is recorded
  as the report's author; otherwise the report is stored anonymously (still valid DICOM).

---

## Configuration

Everything the reader is asked lives in your OHIF app config (e.g. `public/config/default.js` or
your deployed `app-config.js`). The questionnaire used on PARADIM for lung cancer screening is
provided in [`examples/lung-cancer-screening.js`](examples/lung-cancer-screening.js).

```js
window.config = {
  // ...
  institutionName: 'CRIUCPQ',            // recorded as the report's institution
  characteristicOptionsList: [ /* see below */ ],
};
```

### `characteristicOptionsList`

An ordered array of questions. Each entry:

| Field | Required | Description |
| --- | --- | --- |
| `ConceptNameCodeSequence` | yes | The question, as a coded concept: `{ value, schemeDesignator, meaning }`. `meaning` is what the reader sees. |
| `choices` | yes (non-empty) | The allowed answers, each `{ value, schemeDesignator, meaning }`, plus the optional fields below on the `isSegmentationLabel` question. |
| `isSegmentationLabel` | one question only | Marks the question whose answer becomes the segment's label and color. |
| `dependsOn` | no | Array of `[questionKey, answerKey]` pairs. The question is shown when **any** pair matches the current selection. |

Keys used by `dependsOn` are `"<schemeDesignator>-<value>"` — of the *question* for the first
element, of the *answer* for the second.

The choices of the `isSegmentationLabel` question also accept:

- `rgbValues`: the color of the segment, `[r, g, b]` in 0–255 (the former spelling `rbgValues` still works).
- `segmentedPropertyCategory` and `segmentedPropertyType`: the coded concepts written to the DICOM
  SEG, e.g. *Morphologically Abnormal Structure* and *Nodule*. By default, the category is *Tissue*
  and the type is the answer itself.

Coding schemes must use their DICOM designators (`DCM`, `SCT`, `RADLEX`, ...), and the designator of
a local scheme must begin with `99`. DICOM limits designators and code values to 16 characters, and
meanings to 64.

```js
characteristicOptionsList: [
  {
    isSegmentationLabel: true,
    ConceptNameCodeSequence: { value: '121071', schemeDesignator: 'DCM', meaning: 'Finding' },
    choices: [
      { value: 'RID50151', schemeDesignator: 'RADLEX', meaning: 'solid pulmonary nodule',     rgbValues: [120, 240, 130] },
      { value: 'RID50153', schemeDesignator: 'RADLEX', meaning: 'non-solid pulmonary nodule', rgbValues: [120, 230, 230] },
      { value: '107', schemeDesignator: '99PARADIM', meaning: 'atypical cyst', rgbValues: [230, 75, 50] },
    ],
  },
  {
    // Only asked when the Finding is a solid or non-solid pulmonary nodule.
    dependsOn: [
      ['DCM-121071', 'RADLEX-RID50151'],
      ['DCM-121071', 'RADLEX-RID50153'],
    ],
    ConceptNameCodeSequence: {
      value: 'RID50152', schemeDesignator: 'RADLEX', meaning: 'part-solid pulmonary nodule',
    },
    choices: [
      { value: 'RID28475', schemeDesignator: 'RADLEX', meaning: 'no' },
      { value: 'RID28474', schemeDesignator: 'RADLEX', meaning: 'yes' },
      { value: '100', schemeDesignator: '99PARADIM', meaning: 'N/A' },
    ],
  },
]
```

A configuration is invalid (and will throw when the dialog opens) if any question has no choices,
if no question is marked `isSegmentationLabel: true`, or if a concept exceeds the DICOM limits.

The first choice of a visible question is auto-selected, so a question left untouched is saved with
its first choice. Put a "not answered" option first where a deliberate answer must be told apart from
a default one. The example does so for the location, while its other questions default to "no".

---

## Installation

The extension and the mode are consumed as local packages of an OHIF monorepo checkout.

```bash
# from the root of your OHIF Viewers checkout
git clone <this-repo> custom

yarn cli link-extension ./extensions/segmentation-workflow
yarn cli link-mode      ./modes/seg-workflow
```

This adds the two packages to `platform/app/pluginConfig.json`:

```jsonc
{
  "extensions": [
    // ...
    { "packageName": "segmentation-workflow", "version": "1.0.0" }
  ],
  "modes": [
    // ...
    { "packageName": "seg-workflow", "version": "1.0.0" }
  ]
}
```

Then run or build the viewer as usual (`yarn dev`, `yarn build`). In a Docker build, do the linking
after the sources are copied and before `build`:

```dockerfile
RUN bun cli link-extension ./extensions/segmentation-workflow
RUN bun cli link-mode ./modes/seg-workflow
RUN bun run build
```

Finally, make sure the config you serve defines `characteristicOptionsList` (and, optionally,
`institutionName` and `oidc`).

---

## Tests

The tests export segmentations with the SEG adapters of OHIF 3.11 and 3.13, the viewer itself being
simulated:

```bash
cd tests
npm ci --ignore-scripts
npm test
```

The exported objects are written to `EXPORT_DIR` when it is set, and can then be validated with
[dciodvfy](https://www.dclunie.com/dicom3tools/dciodvfy.html) and
[highdicom](https://highdicom.readthedocs.io):

```bash
pip install -r requirements.txt
python validate_exports.py "$EXPORT_DIR"
```

Both steps run on every pull request.

---

## Known limitations

- The mode and extension must stay siblings in the same checkout; they are not independently
  publishable as-is.
- Answers are not persisted across a page reload, and re-opening an already-stored SEG does not
  reload its SR answers into the panel — completing again produces new SEG/SR instances rather than
  updating the previous ones.
- The mode only applies to studies containing a CT or MR series.
- The example coding scheme `99PARADIM` is a local, non-registered designator used
  for concepts with no SCT/RadLex equivalent. Replace it with your own registered scheme if the
  data leaves your institution.

---
## How to cite

https://doi.org/10.5281/zenodo.23215514

## License

MIT — see the `LICENSE` file in each package.

Author: Gabriel Couture.
