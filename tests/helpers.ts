import { createSampleSetups } from '../src/data/samples';
import type { SavedSetup } from '../src/types';

export function computeBalanceSetupForTest(): SavedSetup {
  return createSampleSetups()[0];
}
