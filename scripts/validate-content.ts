import { data, validatePublicData } from '../src/data/index';
import { validateMediaCollections } from '../src/lib/media';
import { validateBenefits } from '../src/lib/benefits';

const errors = [...validatePublicData(data),...validateMediaCollections(),...validateBenefits()];
if (errors.length) {
  for (const error of errors) console.error(error);
  process.exitCode = 1;
} else console.log(`Validated ${data.events.length} events and ${data.media.length} media records`);
