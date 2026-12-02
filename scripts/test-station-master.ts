import * as fs from 'fs';
import * as path from 'path';
import {
  parseStationMasterWorkbook,
  isStationMasterWorkbook,
  mergeStationMasterEntries,
} from '../src/lib/parser/station-master-parser';
import {
  isValidStationId,
  isAuthenticStationId,
  parseCsdContent,
} from '../src/lib/parser/csd-parser';
import { buildMatrixReportFromRecords } from '../src/lib/export/matrix-builder';
import { buildStationHierarchy } from '../src/lib/utils/station-hierarchy';
import { decodeCsdBuffer } from '../src/lib/parser/csd-parser';

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (cond) {
    console.log(`  ✓ PASS: ${msg}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${msg}`);
    failed++;
  }
}

console.log('======================================================');
console.log('   STATION MASTER (1,054 SITES) INTEGRATION SUITE');
console.log('======================================================\n');

const excelPath = path.resolve('public/data/Telemetryu-sites-details-all-station.xlsx');
const excelBuf = fs.readFileSync(excelPath);
const excelU8 = new Uint8Array(excelBuf);

assert(isStationMasterWorkbook(excelU8), 'Detects Station Master workbook positively');

const sampleMatrixPath = path.resolve('public/demo/verified_cwc_telemetry.xlsx');
if (fs.existsSync(sampleMatrixPath)) {
  const matU8 = new Uint8Array(fs.readFileSync(sampleMatrixPath));
  assert(!isStationMasterWorkbook(matU8), 'Does NOT misclassify CWC Telemetry Matrix workbook as Station Master');
}

const parsedMaster = parseStationMasterWorkbook(excelU8, 'Telemetryu-sites-details-all-station.xlsx');
assert(parsedMaster.summary.uniqueStationIds === 1054, `Parsed exactly 1,054 unique stations (got ${parsedMaster.summary.uniqueStationIds})`);
assert(parsedMaster.lookupMap.has('7393AEOE'), 'Lookup map contains non-hex station 7393AEOE (Nonglamoraghat)');
assert(
  parsedMaster.lookupMap.get('7393AEOE')?.stationName === 'Nonglamoraghat',
  'Resolves 7393AEOE name as Nonglamoraghat'
);

assert(isValidStationId('7393AEOE', parsedMaster.lookupMap), 'isValidStationId accepts 7393AEOE with stationLookup');
assert(isAuthenticStationId('7393AEOE', false, parsedMaster.lookupMap), 'isAuthenticStationId accepts 7393AEOE with stationLookup');
assert(!isValidStationId('$$CORRUPT$$', parsedMaster.lookupMap), 'isValidStationId still rejects corrupt markers');

const syntheticCsdLine =
  '»7393AEOE¸29/09/2026 00:00:00.000¸05:00¸L¸c1:123¸c2:0¸c3:135¸0256¸s00:475¸s01:0¸s02:0¸s03:0¸s04:0¸s05:0¸s06:0¸s07:0¸s08:10¸s09:200¸s16:10.200¸08P47NG!CA89¸G';
const syntheticParsed = parseCsdContent(syntheticCsdLine, 'synthetic.csd', syntheticCsdLine.length, parsedMaster.lookupMap);
assert(syntheticParsed.records.length === 1, 'Synthetic CSD frame with 7393AEOE parsed cleanly');
assert(syntheticParsed.records[0].stationId === '7393AEOE', 'Synthetic CSD record retains stationId 7393AEOE');
assert(
  syntheticParsed.records[0].stationName === 'Nonglamoraghat',
  'Synthetic CSD record enriched with Nonglamoraghat'
);

// Check matrix builder fallback lookup even if stationName is omitted from records
const unenrichedRec = {
  ...syntheticParsed.records[0],
  stationName: null,
  stationMetadata: undefined,
};
const matrix = buildMatrixReportFromRecords(
  [unenrichedRec],
  undefined,
  0,
  ['Nonglamoraghat'],
  undefined,
  undefined,
  parsedMaster.lookupMap
);
assert(matrix.stationGroups.length === 1, 'Matrix builder filters and retains 7393AEOE using fallback stationMasterMap');
assert(
  matrix.stationGroups[0].stationName === 'Nonglamoraghat',
  'Matrix builder resolves Nonglamoraghat station name via fallback lookup'
);
assert(
  matrix.stationGroups[0].wimsCode === 'Sibsagar',
  'Matrix builder resolves District / WIMS code Sibsagar via fallback lookup'
);

// Check full 1,054 master hierarchy alongside demo CSD file
const demoPath = path.resolve('public/demo/20260929.csd');
const demoBuf = fs.readFileSync(demoPath);
const demoAb = demoBuf.buffer.slice(demoBuf.byteOffset, demoBuf.byteOffset + demoBuf.byteLength);
const demoParsed = parseCsdContent(decodeCsdBuffer(demoAb), '20260929.csd', demoBuf.byteLength, parsedMaster.lookupMap);

const masterTree = buildStationHierarchy(demoParsed.stations, parsedMaster.lookupMap, {
  filterMode: 'master',
});
assert(
  masterTree.totalStations === 1054,
  `Master hierarchy mode contains all 1,054 master stations (got ${masterTree.totalStations})`
);
assert(
  masterTree.mappedStations === 1054,
  `Master hierarchy marks all 1,054 sites as mapped (got ${masterTree.mappedStations})`
);

// Verify mergeStationMasterEntries preserves previous 1,054 stations while adding new ones
const incomingNewMap = new Map(parsedMaster.lookupMap.entries());
incomingNewMap.clear();
const newSite = {
  stationId: 'AABBCCDD',
  stationName: 'New Test Station',
  stateName: 'Delhi',
  organizationName: 'YBO New Delhi',
  divisionOffice: 'Test Division',
  district: 'New Delhi',
  riverName: 'Yamuna',
  rawStationId: 'AABBCCDD',
  excelRowNumber: 2,
};
incomingNewMap.set('AABBCCDD', newSite);
const mergedRes = mergeStationMasterEntries(parsedMaster.stations, {
  stations: [newSite],
  lookupMap: incomingNewMap,
  summary: {
    ...parsedMaster.summary,
    totalRows: 1,
    uniqueStationIds: 1,
  },
});
assert(mergedRes.lookupMap.size === 1055, `Merge keeps all 1,054 previous stations + adds 1 new (got ${mergedRes.lookupMap.size})`);
assert(mergedRes.lookupMap.has('7D800868'), 'Previous station 7D800868 preserved after merge');
assert(mergedRes.lookupMap.has('AABBCCDD'), 'New station AABBCCDD added after merge');

console.log(`\n======================================================`);
console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log('======================================================');

if (failed > 0) process.exit(1);
