/**
 * Syncs Station Master Excel workbook to bundled JSON (`src/data/default-station-master.json`)
 * and mirrors updated workbooks into `public/data/` when a source path is supplied.
 *
 * Usage:
 *   npm run sync:stations
 *   npm run sync:stations -- "path/to/Telemetryu sites details all station (3).xlsx"
 */
import * as fs from 'fs';
import * as path from 'path';
import {
  parseStationMasterWorkbook,
  mergeStationMasterEntries,
} from '../src/lib/parser/station-master-parser';
import { StationMaster } from '../src/types/station-master';

const DEFAULT_EXCEL_DASHED = path.resolve('public/data/Telemetryu-sites-details-all-station.xlsx');
const DEFAULT_EXCEL_SPACED = path.resolve('public/data/Telemetryu sites details all station.xlsx');
const TARGET_JSON = path.resolve('src/data/default-station-master.json');

const args = process.argv.slice(2);
const mergeFlag = args.includes('--merge');
const cliPathArg = args.find((a) => !a.startsWith('--'));
const sourcePath = cliPathArg ? path.resolve(cliPathArg) : DEFAULT_EXCEL_DASHED;

if (!fs.existsSync(sourcePath)) {
  console.error(`Source Excel file not found: ${sourcePath}`);
  process.exit(1);
}

const fileBuf = fs.readFileSync(sourcePath);

// If an external workbook path was supplied without --merge, mirror it into public/data/
if (cliPathArg && !mergeFlag) {
  if (path.resolve(sourcePath) !== DEFAULT_EXCEL_DASHED) {
    fs.copyFileSync(sourcePath, DEFAULT_EXCEL_DASHED);
    console.log(`Copied to ${DEFAULT_EXCEL_DASHED}`);
  }
  if (path.resolve(sourcePath) !== DEFAULT_EXCEL_SPACED) {
    fs.copyFileSync(sourcePath, DEFAULT_EXCEL_SPACED);
    console.log(`Copied to ${DEFAULT_EXCEL_SPACED}`);
  }
}

const parsed = parseStationMasterWorkbook(
  new Uint8Array(fileBuf),
  path.basename(sourcePath)
);

const existingStations: StationMaster[] =
  mergeFlag && fs.existsSync(TARGET_JSON)
    ? (JSON.parse(fs.readFileSync(TARGET_JSON, 'utf-8')) as StationMaster[])
    : [];

const finalResult =
  mergeFlag && existingStations.length > 0
    ? mergeStationMasterEntries(existingStations, parsed)
    : parsed;

const { lookupMap, summary } = finalResult;

const orderedStations = Array.from(lookupMap.values()).map((st) => ({
  stationId: st.stationId,
  stationName: st.stationName,
  ...(st.stateName !== undefined ? { stateName: st.stateName } : {}),
  ...(st.organizationName !== undefined ? { organizationName: st.organizationName } : {}),
  ...(st.divisionOffice !== undefined ? { divisionOffice: st.divisionOffice } : {}),
  ...(st.district !== undefined ? { district: st.district } : {}),
  ...(st.riverName !== undefined ? { riverName: st.riverName } : {}),
  excelRowNumber: st.excelRowNumber,
  rawStationId: st.rawStationId,
}));

fs.writeFileSync(TARGET_JSON, JSON.stringify(orderedStations, null, 2) + '\n', 'utf-8');

console.log(`Synced Station Master from ${sourcePath}`);
console.log(`  Total rows in Excel : ${summary.totalRows}`);
console.log(`  Unique Station IDs  : ${summary.uniqueStationIds}`);
console.log(`  Duplicate IDs       : ${summary.duplicateCount}`);
console.log(`  Written JSON count  : ${orderedStations.length} -> ${TARGET_JSON}`);
