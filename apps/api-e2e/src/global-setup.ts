import { prepareE2EDatabase } from '../../../scripts/ensure-e2e-db.mjs';

export default async function globalSetup(): Promise<void> {
  await prepareE2EDatabase();
}
