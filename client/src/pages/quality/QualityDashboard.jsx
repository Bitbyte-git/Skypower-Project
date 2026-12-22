import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api, { getFileUrl } from '../../api/client';
import { ENDPOINTS } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { ActionKpiCard } from '../../components/ActionKpiCard';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  CheckCircle2,
  ExternalLink,
  Compass,
  Clock,
  Layers,
  Save,
  PlayCircle,
  Send
} from 'lucide-react';

const QC_STATUS_BADGE = {
  'Pending Inspection': 'bg-amber-50 text-amber-700 border-amber-200',
  'Testing in Progress': 'bg-blue-50 text-blue-700 border-blue-200',
  'QC Passed & Released': 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

export const QualityDashboard = () => {
  const { isAdmin, isManager, isQualityTesting } = useAuth();
  const canInspect = isQualityTesting || isAdmin || isManager;

  const [inspections, setInspections] = useState([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, testing: 0, released: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [forms, setForms] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchInspections = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(ENDPOINTS.QUALITY.INSPECTIONS, {
        params: { status: statusFilter === 'ACTIVE' ? 'ALL' : statusFilter, search }
      });
      const list = res?.inspections || [];
      setInspections(list);
      if (res?.stats) setStats(res.stats);

      const initialForms = {};
      list.forEach((ins) => {
        const wfQc = ins.projectWorkflowId?.qcDetails;
        const currentSimple =
          wfQc?.status && wfQc.status !== 'Not Started'
            ? wfQc.status
            : ins.status === 'QC Passed & Released'
            ? 'Completed'
            : ins.status === 'Testing in Progress'
            ? 'In Progress'
            : 'Started';
        initialForms[ins._id] = {
          status: currentSimple,
          remarks: wfQc?.remarks || ''
        };
      });
      setForms(initialForms);
    } catch (err) {
      console.error('Failed to load quality inspections:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchInspections();
  }, [fetchInspections]);

  const handleSaveQC = async (insId) => {
    try {
      setSavingId(insId);
      const form = forms[insId] || { status: 'Started', remarks: '' };
      const res = await api.put(`/quality/inspections/${insId}/simple-status`, form);
      if (res.success) {
        showToast(res.message || `QC status updated to ${form.status}.`);
        await fetchInspections();
      }
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to update QC status.');
    } finally {
      setSavingId(null);
    }
  };

  const selectFilterAndScroll = (nextFilter) => {
    setStatusFilter(nextFilter);
    setTimeout(() => {
      document.getElementById('qc-jobs-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-md bg-teal-600 text-white text-[11px] font-black uppercase tracking-wider">
              Quality &amp; Testing
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Quality &amp; Testing Console
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Update QC inspection progress (Started, In Progress, Completed). Updates notify Assembly, Execution, and Admin.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchInspections}
          className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {toast && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <ActionKpiCard
          title="Active QC Jobs"
          count={(stats.pending || 0) + (stats.testing || 0)}
          subtitle="Pending & in testing"
          tone="blue"
          icon={Layers}
          active={statusFilter === 'ACTIVE'}
          onClick={() => selectFilterAndScroll('ACTIVE')}
        />
        <ActionKpiCard
          title="Pending Inspection"
          count={stats.pending || 0}
          subtitle="Awaiting start"
          needsAction={(stats.pending || 0) > 0}
          tone="amber"
          icon={Clock}
          active={statusFilter === 'Pending Inspection'}
          onClick={() => selectFilterAndScroll('Pending Inspection')}
        />
        <ActionKpiCard
          title="In Progress"
          count={stats.testing || 0}
          subtitle="Active testing"
          tone="indigo"
          icon={PlayCircle}
          active={statusFilter === 'Testing in Progress'}
          onClick={() => selectFilterAndScroll('Testing in Progress')}
        />
        <ActionKpiCard
          title="Completed"
          count={stats.released || 0}
          subtitle="QC passed"
          tone="emerald"
          icon={CheckCircle2}
          active={statusFilter === 'QC Passed & Released'}
          onClick={() => selectFilterAndScroll('QC Passed & Released')}
        />
      </div>

      {/* Search & Filter */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by QC Number (QC-2026-...) or Project ID (PRJ-2026-...)..."
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-teal-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl"
        >
          <option value="ACTIVE">Active QC Jobs</option>
          <option value="ALL">All Statuses</option>
          <option value="Pending Inspection">Pending Inspection</option>
          <option value="Testing in Progress">Testing in Progress</option>
          <option value="QC Passed & Released">Completed</option>
        </select>
      </div>

      {/* Inspections List */}
      <div id="qc-jobs-list">
      {(() => {
        const displayedInspections =
          statusFilter === 'ACTIVE'
            ? inspections.filter((ins) => {
                const wf = ins.projectWorkflowId || {};
                const selectFilterAndScroll = (nextFilter) => {
    setStatusFilter(nextFilter);
    setTimeout(() => {
      document.getElementById('qc-jobs-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  return (
                  ins.status !== 'QC Passed & Released' &&
                  wf.qcDetails?.status !== 'Completed' &&
                  wf.overallStatus !== 'Completed'
                );
              })
            : inspections;
        return loading && inspections.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-sm font-semibold text-slate-500">
          Loading Quality &amp; Testing inspections...
        </div>
      ) : displayedInspections.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <ShieldCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700">
            {statusFilter === 'ACTIVE' ? 'No Active QC Inspections Right Now' : 'No Projects in Quality & Testing Yet'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {statusFilter === 'ACTIVE'
              ? 'Click the Completed card above to view finished QC inspections.'
              : 'Projects submitted by Assembly Department will appear here automatically.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {displayedInspections.map((ins) => {
            const wf = ins.projectWorkflowId || {};
            const jobId = wf.jobId || '';
            const projectTitle = ins.enquiryId?.project?.projectName || 'Switchgear Panel Project';
            const form = forms[ins._id] || { status: 'Started', remarks: '' };
            const isCompleted = ins.status === 'QC Passed & Released' || wf.qcDetails?.status === 'Completed';

            const selectFilterAndScroll = (nextFilter) => {
    setStatusFilter(nextFilter);
    setTimeout(() => {
      document.getElementById('qc-jobs-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  return (
              <div key={ins._id} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {jobId && (
                        <span className="px-2.5 py-0.5 rounded-md text-xs font-black bg-indigo-600 text-white font-mono">
                          {jobId}
                        </span>
                      )}
                      <span className="px-2.5 py-0.5 rounded-md text-xs font-black bg-slate-900 text-white font-mono">
                        {ins.qcNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 font-mono">
                        {ins.projectTrackingId}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${QC_STATUS_BADGE[ins.status] || 'bg-slate-100'}`}>
                        {wf.qcDetails?.status && wf.qcDetails.status !== 'Not Started' ? wf.qcDetails.status : ins.status}
                      </span>
                    </div>
                    <h3 className="text-base font-black text-slate-900">{projectTitle}</h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {wf?.drawingOADetails?.drawingPdfUrl && (
                      <a
                        href={getFileUrl(wf.drawingOADetails.drawingPdfUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Drawing PDF</span>
                      </a>
                    )}
                    {wf?.executionDetails?.materialListPdfUrl && (
                      <a
                        href={getFileUrl(wf.executionDetails.materialListPdfUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Material List PDF</span>
                      </a>
                    )}
                    <Link
                      to={`/projects/tracking/${ins.projectTrackingId}`}
                      className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>Track</span>
                    </Link>
                  </div>
                </div>

                {/* Simple QC Status Dropdown (Started, In Progress, Completed) */}
                {canInspect && (
                  <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                    <select
                      disabled={isCompleted}
                      value={form.status}
                      onChange={(e) =>
                        setForms((prev) => ({
                          ...prev,
                          [ins._id]: { ...form, status: e.target.value }
                        }))
                      }
                      className="px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-teal-500 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <option value="Started">Started</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                    </select>

                    <input
                      type="text"
                      disabled={isCompleted}
                      value={form.remarks}
                      onChange={(e) =>
                        setForms((prev) => ({
                          ...prev,
                          [ins._id]: { ...form, remarks: e.target.value }
                        }))
                      }
                      placeholder="QC testing remarks or observations..."
                      className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-teal-500 disabled:opacity-60 disabled:cursor-not-allowed"
                    />

                    {isCompleted ? (
                      <span className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Locked • Submitted to Sales Dept</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={savingId === ins._id}
                        onClick={() => handleSaveQC(ins._id)}
                        className={`inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0 ${
                          form.status === 'Completed'
                            ? 'bg-emerald-600 hover:bg-emerald-700 shadow-xs'
                            : 'bg-slate-900 hover:bg-black'
                        }`}
                      >
                        {form.status === 'Completed' ? <Send className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                        <span>
                          {savingId === ins._id
                            ? 'Submitting...'
                            : form.status === 'Completed'
                            ? 'Submit to Sales Dept →'
                            : 'Update QC'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      );
      })()}
      </div>
    </div>
  );
};
