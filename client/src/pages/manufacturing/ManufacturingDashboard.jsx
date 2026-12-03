import React, { useState, useEffect, useCallback } from 'react';
import api, { getFileUrl } from '../../api/client';
import { ENDPOINTS } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { ManufacturingTeamNotesBanner } from '../../components/ManufacturingTeamNotesBanner';
import { ActionKpiCard } from '../../components/ActionKpiCard';
import {
  Factory,
  FileText,
  Download,
  CheckCircle2,
  Clock,
  AlertTriangle,
  PackageCheck,
  MessageSquarePlus,
  Search,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Send,
  Check,
  Wrench,
  Layers,
  ExternalLink
} from 'lucide-react';

const STATUS_BADGE = {
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  'PDF Downloaded': 'bg-sky-50 text-sky-700 border-sky-200',
  'In Production': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'On Hold': 'bg-rose-50 text-rose-700 border-rose-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Dispatched to QC': 'bg-teal-50 text-teal-700 border-teal-200'
};

const MATERIAL_BADGE = {
  Pending: 'bg-slate-100 text-slate-700 border-slate-200',
  'Partially Received': 'bg-amber-50 text-amber-700 border-amber-200',
  'Fully Received': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Issue Reported': 'bg-rose-50 text-rose-700 border-rose-200'
};

const TEAM_LABELS = {
  STOCK_ADMIN: 'Stock Admin / Stores',
  ACCOUNTANT: 'Accountant / Finance',
  ENGINEERING: 'Engineering & Drawing',
  ADMIN: 'Executive Admin',
  GENERAL: 'General / All Teams'
};

const PRIORITY_BADGE = {
  Low: 'bg-slate-100 text-slate-600',
  Normal: 'bg-blue-50 text-blue-700',
  High: 'bg-amber-50 text-amber-700',
  Urgent: 'bg-rose-100 text-rose-700 font-bold'
};

export const ManufacturingDashboard = () => {
  const { user, isAdmin, isManager, isManufacturing } = useAuth();
  const canEditManufacturing = isManufacturing || isAdmin || isManager;

  const [jobs, setJobs] = useState([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, inProduction: 0, onHold: 0, completed: 0, openIssues: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [expandedJobId, setExpandedJobId] = useState(null);

  // Per-job local state for material receipt & new note
  const [materialForms, setMaterialForms] = useState({});
  const [noteForms, setNoteForms] = useState({});
  const [handoverMessages, setHandoverMessages] = useState({});
  const [savingId, setSavingId] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchJobs = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.get(ENDPOINTS.MANUFACTURING.JOBS, {
        params: { status: statusFilter, search }
      });
      const fetchedJobs = res?.jobs || res?.data?.jobs || [];
      setJobs(fetchedJobs);
      if (res?.stats || res?.data?.stats) setStats(res?.stats || res?.data?.stats);

      const matInit = {};
      const noteInit = {};
      fetchedJobs.forEach((j) => {
        matInit[j._id] = {
          materialsReceived: j.materialsReceived || 'Pending',
          materialsRemarks: j.materialsRemarks || ''
        };
        noteInit[j._id] = {
          content: '',
          targetTeam: 'STOCK_ADMIN',
          priority: 'Normal'
        };
      });
      setMaterialForms(matInit);
      setNoteForms(noteInit);

      if (fetchedJobs.length > 0 && !expandedJobId) {
        setExpandedJobId(fetchedJobs[0]._id);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load manufacturing jobs.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const handleDownloadPdf = async (job) => {
    try {
      const res = await api.post(ENDPOINTS.MANUFACTURING.DOWNLOAD_PDF(job._id));
      const pdfUrl = res?.stockAuditPdfUrl || res?.data?.stockAuditPdfUrl || job.stockAuditPdfUrl;
      if (pdfUrl) {
        window.open(getFileUrl(pdfUrl), '_blank', 'noopener,noreferrer');
      }
      showToast(`PDF downloaded for ${job.jobNumber}. Ready to start production.`);
      fetchJobs();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to record PDF download.');
    }
  };

  const handleSaveMaterials = async (jobId) => {
    try {
      setSavingId(jobId);
      const form = materialForms[jobId] || {};
      await api.put(ENDPOINTS.MANUFACTURING.UPDATE_MATERIALS(jobId), form);
      showToast('Material receipt status updated.');
      fetchJobs();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update material receipt.');
    } finally {
      setSavingId(null);
    }
  };

  const handleStageUpdate = async (jobId, stageCode, updates) => {
    try {
      setSavingId(`${jobId}-${stageCode}`);
      await api.put(ENDPOINTS.MANUFACTURING.UPDATE_WORK_TRACKING(jobId), {
        stageCode,
        ...updates
      });
      showToast('Work stage tracking updated.');
      fetchJobs();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update work stage.');
    } finally {
      setSavingId(null);
    }
  };

  const handleAddNote = async (e, jobId) => {
    e.preventDefault();
    const form = noteForms[jobId];
    if (!form?.content?.trim()) return;
    try {
      setSavingId(`note-${jobId}`);
      await api.post(ENDPOINTS.MANUFACTURING.ADD_NOTE(jobId), form);
      showToast(`Note sent to ${TEAM_LABELS[form.targetTeam] || form.targetTeam}.`);
      setNoteForms((prev) => ({
        ...prev,
        [jobId]: { ...prev[jobId], content: '' }
      }));
      fetchJobs();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to send note.');
    } finally {
      setSavingId(null);
    }
  };

  const handleResolveNote = async (jobId, noteId) => {
    try {
      await api.put(ENDPOINTS.MANUFACTURING.RESOLVE_NOTE(jobId, noteId));
      showToast('Note marked as resolved.');
      fetchJobs();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to resolve note.');
    }
  };

  const handleSendToQC = async (jobId) => {
    try {
      setSavingId(`qc-${jobId}`);
      const res = await api.post(ENDPOINTS.MANUFACTURING.SEND_TO_QC(jobId), {
        handoverMessage: handoverMessages[jobId] || ''
      });
      showToast(res?.message || 'Completed & sent to 07. Quality & Testing!');
      fetchJobs();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to send to Quality & Testing.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <ManufacturingTeamNotesBanner />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
            <Factory className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              06. Manufacturing & Production
            </h1>
            <p className="text-xs font-medium text-slate-500 mt-0.5">
              Download Accountant-approved Stock PDFs, confirm material receipt, update production work tracking & report team issues
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchJobs}
          className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {toast && (
        <div className="flex items-center space-x-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center space-x-2 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <ActionKpiCard
          title="Total Jobs"
          count={stats.total}
          subtitle="All work orders"
          actionHint="Show all manufacturing jobs"
          tone="slate"
          active={statusFilter === 'ALL'}
          onClick={() => setStatusFilter('ALL')}
        />
        <ActionKpiCard
          title="Pending / Ready"
          count={stats.pending}
          subtitle="Start production"
          actionHint="Begin fabrication & wiring"
          needsAction
          tone="amber"
          active={statusFilter === 'Pending'}
          onClick={() => setStatusFilter('Pending')}
        />
        <ActionKpiCard
          title="In Production"
          count={stats.inProduction}
          subtitle="Active build"
          actionHint="Update progress & send to QC"
          needsAction
          tone="indigo"
          active={statusFilter === 'In Progress'}
          onClick={() => setStatusFilter('In Progress')}
        />
        <ActionKpiCard
          title="Completed"
          count={stats.completed}
          subtitle="Sent to QC"
          actionHint="View completed jobs"
          tone="emerald"
          active={statusFilter === 'Completed'}
          onClick={() => setStatusFilter('Completed')}
        />
        <ActionKpiCard
          title="Open Team Notes"
          count={stats.openIssues}
          subtitle="Needs attention"
          actionHint="Review & resolve open notes"
          needsAction
          tone="rose"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Job Number (JOB-2026-...) or Project ID (PRJ-2026-...)..."
            className="w-full pl-10 pr-4 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
        >
          <option value="ALL">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="PDF Downloaded">PDF Downloaded</option>
          <option value="In Production">In Production</option>
          <option value="On Hold">On Hold</option>
          <option value="Completed">Completed</option>
        </select>
      </div>

      {/* Jobs List */}
      {loading && jobs.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-sm font-semibold text-slate-500">
          Loading manufacturing jobs...
        </div>
      ) : jobs.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <Factory className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700">No Manufacturing Jobs Dispatched Yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Jobs appear here automatically once the Accountant accepts the Stock Audit PDF from Stock Admin and dispatches it to Manufacturing & Production.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => {
            const isExpanded = expandedJobId === job._id;
            const isLocked = job.status === 'Dispatched to QC';
            const canEditJob = canEditManufacturing && !isLocked;
            const matForm = materialForms[job._id] || { materialsReceived: job.materialsReceived, materialsRemarks: job.materialsRemarks };
            const noteForm = noteForms[job._id] || { content: '', targetTeam: 'STOCK_ADMIN', priority: 'Normal' };
            const openNotesCount = (job.notes || []).filter((n) => !n.isResolved).length;
            const projectTitle = job.enquiryId?.project?.projectName || job.enquiryId?.project?.title || 'Switchgear Panel Project';
            const panelProduct = job.enquiryId?.products?.[0]?.productName || '';

            return (
              <div key={job._id} className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {/* Summary Row */}
                <div
                  onClick={() => setExpandedJobId(isExpanded ? null : job._id)}
                  className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 cursor-pointer hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-slate-900 text-white">
                        {job.jobNumber}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        {job.projectTrackingId}
                      </span>
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${STATUS_BADGE[job.status] || 'bg-slate-100 text-slate-700'}`}>
                        {job.status}
                      </span>
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${MATERIAL_BADGE[job.materialsReceived] || 'bg-slate-100 text-slate-700'}`}>
                        Materials: {job.materialsReceived}
                      </span>
                      {openNotesCount > 0 && (
                        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-100 text-rose-700">
                          {openNotesCount} Open Note{openNotesCount > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {projectTitle} {panelProduct ? `• ${panelProduct}` : ''}
                    </div>
                    <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                      <span>Dispatched by Accountant: <strong>{job.stockAuditPdfDispatchedBy || 'Accountant'}</strong></span>
                      {job.pdfDownloadedAt ? (
                        <span className="text-emerald-700 font-semibold">
                          ✓ PDF Downloaded ({new Date(job.pdfDownloadedAt).toLocaleString()})
                        </span>
                      ) : (
                        <span className="text-amber-700 font-semibold">• PDF Not Yet Downloaded</span>
                      )}
                      {job.enquiryId?.clientId?.companyName && (isAdmin || isManager || user?.role === 'ACCOUNTANT') && (
                        <span>Customer: <strong>{job.enquiryId.clientId.companyName}</strong></span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center space-x-4 shrink-0">
                    {/* Overall Progress */}
                    <div className="w-36">
                      <div className="flex items-center justify-between text-xs font-bold mb-1">
                        <span className="text-slate-500">Progress</span>
                        <span className="text-slate-900">{job.overallProgressPercent || 0}%</span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all duration-300"
                          style={{ width: `${job.overallProgressPercent || 0}%` }}
                        />
                      </div>
                    </div>

                    {job.projectWorkflowId?.drawingOADetails?.drawingPdfUrl && (
                      <a
                        href={getFileUrl(job.projectWorkflowId.drawingOADetails.drawingPdfUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 shadow-xs cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Drawing PDF</span>
                      </a>
                    )}

                    {job.stockAuditPdfUrl && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadPdf(job);
                        }}
                        className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>Stock PDF</span>
                      </button>
                    )}

                    <div className="text-slate-400">
                      {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                    </div>
                  </div>
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="border-t border-slate-200 p-5 bg-slate-50/50 space-y-6">
                    {/* 1. Engineering Drawing PDF & Accepted Stock Audit PDF */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Engineering Drawing PDF Card */}
                      <div className="bg-white p-4 rounded-xl border border-indigo-200 space-y-3 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-black uppercase tracking-wider text-indigo-700 flex items-center space-x-1.5">
                            <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                            <span>Engineering Drawing PDF</span>
                          </h3>
                          {job.projectWorkflowId?.drawingOADetails?.drawingPdfUrl && (
                            <span className="text-[11px] font-bold text-indigo-600 shrink-0">Approved</span>
                          )}
                        </div>
                        <div className="p-3 rounded-lg bg-indigo-50/40 border border-indigo-100 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">
                              {job.projectWorkflowId?.drawingOADetails?.drawingPdfName || 'Engineering_Drawing.pdf'}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                              {job.projectWorkflowId?.drawingOADetails?.gaDrawingNumber
                                ? `GA: ${job.projectWorkflowId.drawingOADetails.gaDrawingNumber}`
                                : job.projectWorkflowId?.drawingOADetails?.drawingPdfUploadedAt
                                  ? `Uploaded: ${new Date(job.projectWorkflowId.drawingOADetails.drawingPdfUploadedAt).toLocaleString()}`
                                  : 'From Design & Engineering'}
                            </p>
                          </div>
                          {job.projectWorkflowId?.drawingOADetails?.drawingPdfUrl ? (
                            <a
                              href={getFileUrl(job.projectWorkflowId.drawingOADetails.drawingPdfUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shrink-0 cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>View Drawing</span>
                            </a>
                          ) : (
                            <span className="text-xs text-amber-600 font-semibold shrink-0">No Drawing PDF</span>
                          )}
                        </div>
                      </div>

                      {/* Accepted Stock Audit PDF Card */}
                      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center space-x-1.5">
                            <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                            <span>Accountant-Accepted Stock Audit PDF</span>
                          </h3>
                          {job.pdfDownloadedAt && (
                            <span className="text-[11px] font-bold text-emerald-600 shrink-0">Downloaded</span>
                          )}
                        </div>
                        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">
                              {job.stockAuditPdfName || 'Stock_Audit_Report.pdf'}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                              Dispatched: {job.stockAuditPdfDispatchedAt ? new Date(job.stockAuditPdfDispatchedAt).toLocaleString() : '—'}
                            </p>
                          </div>
                          {job.stockAuditPdfUrl ? (
                            <button
                              type="button"
                              onClick={() => handleDownloadPdf(job)}
                              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shrink-0 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download & Start</span>
                            </button>
                          ) : (
                            <span className="text-xs text-rose-600 font-semibold shrink-0">No PDF</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 2. Material Receipt Confirmation Card */}
                    <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                        <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center space-x-1.5">
                          <PackageCheck className="w-4 h-4 text-emerald-600" />
                          <span>Material Receipt Confirmation</span>
                        </h3>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <select
                            disabled={!canEditJob}
                            value={matForm.materialsReceived}
                            onChange={(e) =>
                              setMaterialForms((prev) => ({
                                ...prev,
                                [job._id]: { ...matForm, materialsReceived: e.target.value }
                              }))
                            }
                            className="px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 disabled:opacity-60"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Partially Received">Partially Received</option>
                            <option value="Fully Received">Fully Received</option>
                            <option value="Issue Reported">Issue Reported</option>
                          </select>
                          <input
                            type="text"
                            disabled={!canEditJob}
                            value={matForm.materialsRemarks}
                            onChange={(e) =>
                              setMaterialForms((prev) => ({
                                ...prev,
                                [job._id]: { ...matForm, materialsRemarks: e.target.value }
                              }))
                            }
                            placeholder="Material remarks (e.g. Busbars received, MCB pending)..."
                            className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 disabled:opacity-60"
                          />
                          {canEditJob && (
                            <button
                              type="button"
                              disabled={savingId === job._id}
                              onClick={() => handleSaveMaterials(job._id)}
                              className="px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50 shrink-0"
                            >
                              {savingId === job._id ? 'Saving...' : 'Update'}
                            </button>
                          )}
                        </div>
                        {job.materialsReceivedBy && (
                          <p className="text-[11px] text-slate-500">
                            Last updated by <strong>{job.materialsReceivedBy}</strong> on{' '}
                            {new Date(job.materialsReceivedAt).toLocaleString()}
                          </p>
                        )}
                      </div>

                    {/* 2. Work Tracking Stages (Visible to Admin) */}
                    <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center space-x-1.5">
                          <Wrench className="w-4 h-4 text-indigo-600" />
                          <span>Production Work Tracking (Live Visible to Admin)</span>
                        </h3>
                        <span className="text-xs font-bold text-indigo-700">
                          Current: {job.currentStage} ({job.overallProgressPercent || 0}%)
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                              <th className="py-2 pr-3">Stage</th>
                              <th className="py-2 px-3">Status</th>
                              <th className="py-2 px-3 w-36">Progress %</th>
                              <th className="py-2 px-3">Remarks</th>
                              <th className="py-2 pl-3 text-right">Quick Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs">
                            {(job.workStages || []).map((stage) => (
                              <tr key={stage.stageCode} className="hover:bg-slate-50/60">
                                <td className="py-2.5 pr-3 font-bold text-slate-800">{stage.stageName}</td>
                                <td className="py-2.5 px-3">
                                  <select
                                    disabled={!canEditJob}
                                    value={stage.status}
                                    onChange={(e) =>
                                      handleStageUpdate(job._id, stage.stageCode, {
                                        stageStatus: e.target.value,
                                        stageProgress: e.target.value === 'Completed' ? 100 : e.target.value === 'In Progress' ? Math.max(stage.progressPercent || 25, 25) : 0
                                      })
                                    }
                                    className="px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-200 bg-white"
                                  >
                                    <option value="Not Started">Not Started</option>
                                    <option value="In Progress">In Progress</option>
                                    <option value="Completed">Completed</option>
                                    <option value="On Hold">On Hold</option>
                                    <option value="Skipped">Skipped</option>
                                  </select>
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center space-x-2">
                                    <input
                                      type="range"
                                      min="0"
                                      max="100"
                                      step="25"
                                      disabled={!canEditJob}
                                      value={stage.progressPercent || 0}
                                      onChange={(e) =>
                                        handleStageUpdate(job._id, stage.stageCode, {
                                          stageProgress: Number(e.target.value),
                                          stageStatus: Number(e.target.value) === 100 ? 'Completed' : Number(e.target.value) > 0 ? 'In Progress' : 'Not Started'
                                        })
                                      }
                                      className="w-20 accent-indigo-600 cursor-pointer"
                                    />
                                    <span className="font-bold text-slate-700 w-9">{stage.progressPercent || 0}%</span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="text"
                                    disabled={!canEditJob}
                                    defaultValue={stage.remarks || ''}
                                    onBlur={(e) => {
                                      if (e.target.value !== (stage.remarks || '')) {
                                        handleStageUpdate(job._id, stage.stageCode, { stageRemarks: e.target.value });
                                      }
                                    }}
                                    placeholder="Stage remarks..."
                                    className="w-full px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
                                  />
                                </td>
                                <td className="py-2.5 pl-3 text-right">
                                  {canEditJob && stage.status !== 'Completed' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleStageUpdate(job._id, stage.stageCode, {
                                          stageStatus: 'Completed',
                                          stageProgress: 100
                                        })
                                      }
                                      className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>Complete</span>
                                    </button>
                                  )}
                                  {stage.status === 'Completed' && (
                                    <span className="text-[11px] font-bold text-emerald-600">✓ Done</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* 3. Notes / Issues to Particular Team */}
                    <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-4">
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center space-x-1.5">
                        <MessageSquarePlus className="w-4 h-4 text-rose-600" />
                        <span>Notes & PDF / Material Issues (Directed to Specific Team & Visible to Admin)</span>
                      </h3>

                      {isLocked ? (
                        <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs font-bold text-teal-800">
                          ✓ Dispatched to 07. Quality &amp; Testing — Manufacturing edits are locked unless QC reassigns work back.
                        </div>
                      ) : (
                        <form onSubmit={(e) => handleAddNote(e, job._id)} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <select
                          value={noteForm.targetTeam}
                          onChange={(e) =>
                            setNoteForms((prev) => ({
                              ...prev,
                              [job._id]: { ...noteForm, targetTeam: e.target.value }
                            }))
                          }
                          className="sm:col-span-3 px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-lg"
                        >
                          <option value="STOCK_ADMIN">To: Stock Admin / Stores</option>
                          <option value="ACCOUNTANT">To: Accountant / Finance</option>
                          <option value="ENGINEERING">To: Engineering & Drawing</option>
                          <option value="ADMIN">To: Executive Admin</option>
                          <option value="GENERAL">To: General / All Teams</option>
                        </select>
                        <select
                          value={noteForm.priority}
                          onChange={(e) =>
                            setNoteForms((prev) => ({
                              ...prev,
                              [job._id]: { ...noteForm, priority: e.target.value }
                            }))
                          }
                          className="sm:col-span-2 px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-lg"
                        >
                          <option value="Low">Low</option>
                          <option value="Normal">Normal</option>
                          <option value="High">High</option>
                          <option value="Urgent">Urgent</option>
                        </select>
                        <input
                          type="text"
                          required
                          value={noteForm.content}
                          onChange={(e) =>
                            setNoteForms((prev) => ({
                              ...prev,
                              [job._id]: { ...noteForm, content: e.target.value }
                            }))
                          }
                          placeholder="Describe any PDF discrepancy, missing material, or team note..."
                          className="sm:col-span-5 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
                        />
                        <button
                          type="submit"
                          disabled={savingId === `note-${job._id}`}
                          className="sm:col-span-2 inline-flex items-center justify-center space-x-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send Note</span>
                        </button>
                      </form>
                      )}

                      {(job.notes || []).length > 0 && (
                        <div className="space-y-2 pt-1">
                          {job.notes.slice().reverse().map((note) => (
                            <div
                              key={note._id}
                              className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                                note.isResolved ? 'bg-slate-50 border-slate-200 opacity-75' : 'bg-rose-50/40 border-rose-200'
                              }`}
                            >
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-800 text-white">
                                    To: {TEAM_LABELS[note.targetTeam] || note.targetTeam}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-md text-[11px] ${PRIORITY_BADGE[note.priority] || 'bg-slate-100'}`}>
                                    {note.priority}
                                  </span>
                                  <span className="text-[11px] text-slate-500">
                                    by <strong>{note.addedByName}</strong> • {new Date(note.addedAt).toLocaleString()}
                                  </span>
                                  {note.isResolved && (
                                    <span className="text-[11px] font-bold text-emerald-700">
                                      ✓ Resolved by {note.resolvedBy}
                                    </span>
                                  )}
                                </div>
                                <p className="text-slate-800 font-medium">{note.content}</p>
                              </div>
                              {!note.isResolved && (
                                <button
                                  type="button"
                                  onClick={() => handleResolveNote(job._id, note._id)}
                                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 cursor-pointer self-start sm:self-center"
                                >
                                  Mark Resolved
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 4. Complete Project & Send to 07. Quality & Testing */}
                    {canEditManufacturing && job.status !== 'Dispatched to QC' && (
                      <div className="bg-teal-50/70 p-4 rounded-xl border border-teal-200 flex flex-col sm:flex-row sm:items-center gap-3">
                        <input
                          type="text"
                          value={handoverMessages[job._id] || ''}
                          onChange={(e) =>
                            setHandoverMessages((prev) => ({ ...prev, [job._id]: e.target.value }))
                          }
                          placeholder="Completion message to 07. Quality & Testing (e.g. Panel wired & ready for HV/IR testing)..."
                          className="flex-1 px-3 py-2 text-xs bg-white border border-teal-200 rounded-lg focus:outline-none focus:border-teal-500"
                        />
                        <button
                          type="button"
                          disabled={savingId === `qc-${job._id}`}
                          onClick={() => handleSendToQC(job._id)}
                          className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-4 h-4" />
                          <span>{savingId === `qc-${job._id}` ? 'Sending...' : 'Complete & Send to Quality & Testing →'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
