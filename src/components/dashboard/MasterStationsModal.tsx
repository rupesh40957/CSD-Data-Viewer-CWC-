'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/store/use-app-store';
import { downloadCsvWithBom, escapeCsvCell } from '@/lib/export/csv-export';
import {
  X,
  Search,
  Database,
  Upload,
  Download,
  CheckCircle2,
  Radio,
  Info,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
} from 'lucide-react';

const PAGE_SIZE = 50;

export function MasterStationsModal() {
  const router = useRouter();
  const {
    isMasterDirectoryOpen,
    setIsMasterDirectoryOpen,
    stationMasterList,
    stationMasterSummary,
    hasCustomStationMaster,
    parseStationMasterBuffer,
    stationMasterError,
    file,
    selectSingleStation,
    setSelectedStationIdForDetails,
  } = useAppStore();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'reporting' | 'offline'>('all');
  const [page, setPage] = useState(1);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const liveStationRecordCountMap = useMemo(() => {
    const map = new Map<string, number>();
    if (file?.stations) {
      for (const st of file.stations) {
        map.set(st.stationId.trim().toUpperCase(), st.totalRecords);
      }
    }
    return map;
  }, [file]);

  // Unique master stations ordered by Excel row number
  const uniqueMasterList = useMemo(() => {
    const seen = new Set<string>();
    const list = [];
    for (const st of stationMasterList) {
      const norm = st.stationId.trim().toUpperCase();
      if (!seen.has(norm)) {
        seen.add(norm);
        list.push(st);
      }
    }
    return list;
  }, [stationMasterList]);

  const reportingMasterCount = useMemo(() => {
    if (!file) return 0;
    let count = 0;
    for (const st of uniqueMasterList) {
      if ((liveStationRecordCountMap.get(st.stationId.trim().toUpperCase()) || 0) > 0) {
        count++;
      }
    }
    return count;
  }, [file, uniqueMasterList, liveStationRecordCountMap]);

  const filteredStations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return uniqueMasterList.filter((st) => {
      const recCount = liveStationRecordCountMap.get(st.stationId.trim().toUpperCase()) || 0;
      if (statusFilter === 'reporting' && recCount === 0) return false;
      if (statusFilter === 'offline' && recCount > 0) return false;

      if (!q) return true;
      return (
        st.stationId.toLowerCase().includes(q) ||
        st.stationName.toLowerCase().includes(q) ||
        (st.stateName && st.stateName.toLowerCase().includes(q)) ||
        (st.organizationName && st.organizationName.toLowerCase().includes(q)) ||
        (st.divisionOffice && st.divisionOffice.toLowerCase().includes(q)) ||
        (st.district && st.district.toLowerCase().includes(q)) ||
        (st.riverName && st.riverName.toLowerCase().includes(q))
      );
    });
  }, [uniqueMasterList, liveStationRecordCountMap, statusFilter, search]);

  if (!isMasterDirectoryOpen) return null;

  const totalPages = Math.max(1, Math.ceil(filteredStations.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filteredStations.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleUploadMasterXlsx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploadSuccessMsg(null);
    try {
      const buf = await f.arrayBuffer();
      const prevCount = uniqueMasterList.length;
      const res = parseStationMasterBuffer(buf, f.name, true, true);
      if (res) {
        const added = Math.max(0, res.summary.uniqueStationIds - prevCount);
        setUploadSuccessMsg(
          added > 0
            ? `Merged "${f.name}": ${added.toLocaleString()} new stations added (${res.summary.uniqueStationIds.toLocaleString()} total with all previous stations kept)`
            : `Synced "${f.name}": all ${res.summary.uniqueStationIds.toLocaleString()} stations (existing + uploaded) verified`
        );
        setPage(1);
      }
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadMasterCsv = () => {
    const headers = [
      'S No',
      'Station_Name',
      'Station ID',
      'State Name',
      'Organization Name',
      'Division Office',
      'District',
      'River Name',
      'Stream Status',
      'Stream Records',
    ];
    const lines = [headers.map(escapeCsvCell).join(',')];
    filteredStations.forEach((st, idx) => {
      const recs = liveStationRecordCountMap.get(st.stationId.trim().toUpperCase()) || 0;
      const status = file ? (recs > 0 ? 'Reporting' : 'Not Reporting') : 'Master Catalog';
      lines.push(
        [
          idx + 1,
          st.stationName,
          st.stationId,
          st.stateName || '',
          st.organizationName || '',
          st.divisionOffice || '',
          st.district || '',
          st.riverName || '',
          status,
          recs,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    });
    downloadCsvWithBom(lines.join('\r\n'), 'cwc_master_stations_directory.csv');
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(3, 7, 18, 0.78)',
        backdropFilter: 'blur(8px)',
        zIndex: 115,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
      onClick={() => setIsMasterDirectoryOpen(false)}
    >
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '1080px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 55px rgba(0, 0, 0, 0.65)',
          border: '1px solid rgba(16, 185, 129, 0.4)',
          borderRadius: 'var(--radius-lg)',
          background: 'var(--bg-card)',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Hidden Master Excel Picker */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          style={{ display: 'none' }}
          onChange={handleUploadMasterXlsx}
        />

        {/* Header */}
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            background: 'var(--bg-surface)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(16, 185, 129, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid rgba(16, 185, 129, 0.35)',
              }}
            >
              <Database size={19} color="var(--quality-good)" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '1.04rem', fontWeight: 700, margin: 0 }}>
                  Master Station Directory
                </h3>
                <span
                  className="mono-font"
                  style={{
                    fontSize: '0.68rem',
                    padding: '2px 8px',
                    borderRadius: 'var(--radius-full)',
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: 'var(--quality-good)',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    fontWeight: 700,
                  }}
                >
                  {uniqueMasterList.length.toLocaleString()} Registered Stations
                </span>
                {hasCustomStationMaster && (
                  <span
                    style={{
                      fontSize: '0.66rem',
                      padding: '2px 7px',
                      borderRadius: '4px',
                      background: 'rgba(56, 189, 248, 0.15)',
                      color: 'var(--primary-light)',
                      fontWeight: 600,
                    }}
                  >
                    Custom XLSX Active
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <FileSpreadsheet size={12} />
                <span className="mono-font">
                  {stationMasterSummary?.workbookName || 'Telemetryu-sites-details-all-station.xlsx'}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="btn-secondary"
              style={{
                padding: '6px 12px',
                fontSize: '0.76rem',
                borderColor: 'rgba(16, 185, 129, 0.35)',
                color: 'var(--quality-good)',
              }}
              title="Upload updated Station Master .xlsx file"
            >
              <Upload size={13} />
              <span>Upload Master XLSX</span>
            </button>

            <button
              onClick={handleDownloadMasterCsv}
              className="btn-secondary"
              style={{ padding: '6px 12px', fontSize: '0.76rem' }}
              title="Download filtered Master stations as CSV"
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>

            <button
              onClick={() => setIsMasterDirectoryOpen(false)}
              className="btn-secondary"
              style={{ padding: '6px', borderRadius: '50%' }}
              title="Close directory"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Notifications */}
        {(uploadSuccessMsg || stationMasterError) && (
          <div
            style={{
              padding: '10px 24px',
              background: stationMasterError ? 'var(--quality-bad-bg)' : 'rgba(16, 185, 129, 0.12)',
              borderBottom: '1px solid var(--border)',
              color: stationMasterError ? 'var(--quality-bad)' : 'var(--quality-good)',
              fontSize: '0.78rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <CheckCircle2 size={14} />
            <span>{stationMasterError || uploadSuccessMsg}</span>
          </div>
        )}

        {/* Filter & Search Toolbar */}
        <div
          style={{
            padding: '12px 24px',
            background: 'var(--bg-subtle)',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: `All Master (${uniqueMasterList.length.toLocaleString()})` },
              ...(file
                ? [
                    { id: 'reporting', label: `Reporting (${reportingMasterCount.toLocaleString()})` },
                    {
                      id: 'offline',
                      label: `Not Reporting (${(uniqueMasterList.length - reportingMasterCount).toLocaleString()})`,
                    },
                  ]
                : []),
            ].map((pill) => {
              const active = statusFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  onClick={() => {
                    setStatusFilter(pill.id as typeof statusFilter);
                    setPage(1);
                  }}
                  style={{
                    padding: '4px 10px',
                    fontSize: '0.73rem',
                    borderRadius: 'var(--radius-sm)',
                    border: active ? '1px solid var(--quality-good)' : '1px solid var(--border)',
                    background: active ? 'rgba(16, 185, 129, 0.16)' : 'var(--bg-surface)',
                    color: active ? 'var(--quality-good)' : 'var(--text-muted)',
                    fontWeight: active ? 600 : 500,
                    cursor: 'pointer',
                  }}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div style={{ position: 'relative', width: '320px', maxWidth: '100%' }}>
            <Search
              size={14}
              color="var(--text-dim)"
              style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              placeholder="Search Name, ID, State, Org, River..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="text-input"
              style={{
                width: '100%',
                paddingLeft: '32px',
                fontSize: '0.78rem',
                paddingTop: '6px',
                paddingBottom: '6px',
              }}
            />
          </div>
        </div>

        {/* Table Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 24px 16px' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '0.78rem',
              textAlign: 'left',
              marginTop: '12px',
            }}
          >
            <thead>
              <tr
                style={{
                  borderBottom: '1px solid var(--border)',
                  color: 'var(--text-dim)',
                  fontSize: '0.69rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                <th style={{ padding: '8px 10px' }}>#</th>
                <th style={{ padding: '8px 10px' }}>Station Name</th>
                <th style={{ padding: '8px 10px' }}>Station ID</th>
                <th style={{ padding: '8px 10px' }}>Organization / Division</th>
                <th style={{ padding: '8px 10px' }}>State / District</th>
                <th style={{ padding: '8px 10px' }}>River</th>
                <th style={{ padding: '8px 10px', textAlign: 'right' }}>Status</th>
                <th style={{ padding: '8px 10px', textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-dim)' }}>
                    No master stations match your filter criteria
                  </td>
                </tr>
              ) : (
                pageItems.map((st, idx) => {
                  const rowNum = (currentPage - 1) * PAGE_SIZE + idx + 1;
                  const recCount = liveStationRecordCountMap.get(st.stationId.trim().toUpperCase()) || 0;
                  return (
                    <tr
                      key={st.stationId}
                      style={{
                        borderBottom: '1px solid var(--border)',
                        transition: 'background 0.12s ease',
                      }}
                      onMouseEnter={(e) => {
                        (e.currentTarget as HTMLElement).style.background = 'var(--bg-surface-hover)';
                      }}
                      onMouseLeave={(e) => {
                        (e.currentTarget as HTMLElement).style.background = 'transparent';
                      }}
                    >
                      <td className="mono-font" style={{ padding: '8px 10px', color: 'var(--text-dim)' }}>
                        {rowNum}
                      </td>
                      <td style={{ padding: '8px 10px', fontWeight: 600, color: 'var(--text-main)' }}>
                        {st.stationName || st.stationId}
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <span
                          className="mono-font"
                          style={{
                            fontWeight: 600,
                            color: 'var(--primary-light)',
                            background: 'var(--bg-surface)',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            border: '1px solid var(--border)',
                            fontSize: '0.73rem',
                          }}
                        >
                          {st.stationId}
                        </span>
                      </td>
                      <td style={{ padding: '8px 10px', color: 'var(--text-muted)' }}>
                        <div>{st.organizationName || '--'}</div>
                        {st.divisionOffice && (
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>{st.divisionOffice}</div>
                        )}
                      </td>
                      <td style={{ padding: '8px 10px', color: 'var(--text-muted)' }}>
                        <div>{st.stateName || '--'}</div>
                        {st.district && (
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>{st.district}</div>
                        )}
                      </td>
                      <td style={{ padding: '8px 10px', color: 'var(--text-muted)' }}>
                        {st.riverName || '--'}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                        {!file ? (
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>Catalog</span>
                        ) : recCount > 0 ? (
                          <span
                            className="mono-font"
                            style={{
                              fontSize: '0.69rem',
                              padding: '2px 7px',
                              borderRadius: '4px',
                              background: 'rgba(16, 185, 129, 0.14)',
                              color: 'var(--quality-good)',
                              fontWeight: 600,
                            }}
                          >
                            Active ({recCount})
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.69rem', color: 'var(--text-dim)' }}>No signal</span>
                        )}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '4px' }}>
                          <button
                            onClick={() => setSelectedStationIdForDetails(st.stationId)}
                            className="btn-secondary"
                            style={{ padding: '3px 8px', fontSize: '0.7rem' }}
                            title="View station details"
                          >
                            <Info size={12} />
                            <span>Info</span>
                          </button>
                          {recCount > 0 && (
                            <button
                              onClick={() => {
                                selectSingleStation(st.stationId);
                                setIsMasterDirectoryOpen(false);
                                router.push('/table');
                              }}
                              className="btn-secondary"
                              style={{ padding: '3px 8px', fontSize: '0.7rem', color: 'var(--primary-light)' }}
                              title="Open records in Data Table"
                            >
                              <Radio size={11} />
                              <span>Data</span>
                              <ArrowRight size={11} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Pagination */}
        <div
          style={{
            padding: '10px 24px',
            borderTop: '1px solid var(--border)',
            background: 'var(--bg-surface)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.76rem',
            color: 'var(--text-muted)',
          }}
        >
          <span>
            Showing{' '}
            <strong style={{ color: 'var(--text-main)' }}>
              {filteredStations.length > 0 ? (currentPage - 1) * PAGE_SIZE + 1 : 0}
            </strong>{' '}
            to{' '}
            <strong style={{ color: 'var(--text-main)' }}>
              {Math.min(currentPage * PAGE_SIZE, filteredStations.length)}
            </strong>{' '}
            of <strong style={{ color: 'var(--text-main)' }}>{filteredStations.length}</strong> master sites
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="btn-secondary"
              style={{ padding: '4px 10px', fontSize: '0.74rem', opacity: currentPage <= 1 ? 0.5 : 1 }}
            >
              <ChevronLeft size={13} />
              <span>Prev</span>
            </button>
            <span className="mono-font" style={{ fontSize: '0.74rem' }}>
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="btn-secondary"
              style={{ padding: '4px 10px', fontSize: '0.74rem', opacity: currentPage >= totalPages ? 0.5 : 1 }}
            >
              <span>Next</span>
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
