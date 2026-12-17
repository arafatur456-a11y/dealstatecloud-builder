/** npm run start -w @dsb/mock-erp -- [--port 4180] */
import { startMockErp } from './index';

const args = process.argv.slice(2);
const portIndex = args.indexOf('--port');
const erp = await startMockErp({ port: portIndex >= 0 ? Number(args[portIndex + 1]) : 4180, log: true });
console.log(`Mock ERP: ${erp.url}  (state: ${erp.url}/__mock/state)`);
