import { validateCharacteristicOptionsList } from '../segment';

jest.mock('../../utils/characteristicsDialog', () => ({ characteristicsDialog: jest.fn() }));

(globalThis as any).window = globalThis;
require('../../../../../examples/lung-cancer-screening.js');
const { characteristicOptionsList } = (window as any).config;

describe('questionnaire configuration', () => {
  it('accepts the example questionnaire', () => {
    expect(() => validateCharacteristicOptionsList(characteristicOptionsList)).not.toThrow();
  });

  it('rejects a scheme designator over 16 characters', () => {
    const choices = [{ value: '1', schemeDesignator: 'ParadimLungScreening2025', meaning: 'a' }];
    expect(() =>
      validateCharacteristicOptionsList([{ ...characteristicOptionsList[0], choices }])
    ).toThrow('exceeds the DICOM limits');
  });
});
