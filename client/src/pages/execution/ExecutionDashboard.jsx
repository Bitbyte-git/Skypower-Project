import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api, { getFileUrl } from '../../api/client';
import { ActionKpiCard } from '../../components/ActionKpiCard';
import {
  PlayCircle,
  CheckCircle2,
  Clock,
  Layers,
  Search,
  RefreshCw,
  ChevronRight,
  Save,
  Cpu,
  Package,
  MapPin,
  FileText,
  ExternalLink,
  XCircle,
  ChevronDown,
  ChevronUp,
  Factory,
  Send,
  X
} from 'lucide-react';

const PHASE_META = {
  PO_INTAKE: {
    label: '1. PO Intake',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    hint: 'Before Drawing: Verify PO specs & send to Design Engineer'
  },
  AWAITING_DRAWING: {
    label: '2. With Drawing Engineer',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    hint: 'At Drawing Stage: Waiting for Design Engineer to submit Drawing PDF'
  },
  DRAWING_VERIFY: {
    label: '3. Verify & Send to Sales',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    hint: 'Action Required: Verify Drawing PDF & move approved drawing to Sales Team'
  },
  SENT_TO_SALES: {
    label: '4. Moved to Sales Team',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    hint: 'Approved Drawing moved to Sales Team for client & order coordination'
  },
  CUSTOMER_ACCEPTED: {
    label: '5. Checklist & Move to PO',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    hint: 'Customer Accepted Drawing: Complete 3-item checklist & move to PO Team'
  },
  POST_DRAWING: {
    label: '6. Moved to PO / Production',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    hint: 'Checklist & Drawing moved to PO Team • Moving through Production, QC & Delivery'
  },
  COMPLETED: {
    label: '7. Completed',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    hint: 'Project 100% Completed'
  }
};

const PHASE_STEPS = [
  { key: 'PO_INTAKE', label: '1. PO Intake' },
  { key: 'AWAITING_DRAWING', label: '2. Drawing Prep' },
  { key: 'DRAWING_VERIFY', label: '3. Verify PDF' },
  { key: 'SENT_TO_SALES', label: '4. Sent to Sales' },
  { key: 'CUSTOMER_ACCEPTED', label: '5. Checklist → PO' },
  { key: 'POST_DRAWING', label: '6. Production' }
];

const VIEW_HEADERS = {
  overview: {
    badge: 'Execution Department',
    title: 'Project Execution Console',
    subtitle: 'Overview of all active jobs across PO Intake, Drawing Verification, and Production.'
  },
  po_intake: {
    badge: 'Pre-Drawing',
    title: 'PO Intake & Technical Verification',
    subtitle: 'PO-approved jobs awaiting Execution verification before handoff to Drawing Engineer.'
  },
  drawing_verify: {
    badge: 'Drawing Review',
    title: 'Drawing PDF Verification & Sales Handoff',
    subtitle: 'Review Design Engineer Drawing PDFs, approve or request revision, and forward to Sales.'
  },
  production: {
    badge: 'Post-Drawing',
    title: 'Production, QC & Lifecycle Tracking',
    subtitle: 'Drawing-approved projects moving through CT/PT, Fabrication, Assembly, QC, Delivery & Installation.'
  }
};

const renderHighlightedRemark = (remark) => {
  if (!remark) return null;
  const match = remark.match(/^(Rejected by Sales\s*\(.+\)):\s*(.+)$/i) || remark.match(/^([^:]+):\s*(.+)$/);
  if (match && remark.toLowerCase().startsWith('rejected by sales')) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <span className="font-semibold text-rose-800">{match[1]}:</span>
        <span className="px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black border border-amber-400 shadow-2xs">
          {match[2]}
        </span>
      </span>
    );
  }
  return <span className="font-semibold">{remark}</span>;
};

export const ExecutionDashboard = ({ viewMode = 'overview' }) => {
  const [jobs, setJobs] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    poIntake: 0,
    awaitingDrawing: 0,
    drawingVerify: 0,
    sentToSales: 0,
    postDrawing: 0,
    completed: 0
  });
  const [loading, setLoading] = useState(true);
  const [phaseFilter, setPhaseFilter] = useState('ALL');
  const [showCompletedInSubView, setShowCompletedInSubView] = useState(false);
  const [search, setSearch] = useState('');
  const [forms, setForms] = useState({});
  const [drawingRemarks, setDrawingRemarks] = useState({});
  const [reassignRemarks, setReassignRemarks] = useState({});
  const [expandedSpecs, setExpandedSpecs] = useState({});
  const [verifyingId, setVerifyingId] = useState(null);
  const [reassigningId, setReassigningId] = useState(null);
  const [sendingToSalesId, setSendingToSalesId] = useState(null);
  const [sendingToPOId, setSendingToPOId] = useState(null);
  const [sendingToAssemblyId, setSendingToAssemblyId] = useState(null);
  const [assemblyRemarksMap, setAssemblyRemarksMap] = useState({});
  const [poChecklistMap, setPoChecklistMap] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [toast, setToast] = useState('');
  const [dismissedInstMap, setDismissedInstMap] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('skypower_exec_dismissed_inst_notes') || '{}');
    } catch {
      return {};
    }
  });
  const [dismissedRevMap, setDismissedRevMap] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('skypower_exec_dismissed_rev_notes') || '{}');
    } catch {
      return {};
    }
  });

  const dismissInstNote = (job) => {
    const key = String(job.installationDetails?.updatedAt || job.updatedAt || 'seen');
    setDismissedInstMap((prev) => {
      const next = { ...prev, [job._id]: key };
      localStorage.setItem('skypower_exec_dismissed_inst_notes', JSON.stringify(next));
      return next;
    });
  };

  const dismissAllInstNotes = (list) => {
    setDismissedInstMap((prev) => {
      const next = { ...prev };
      list.forEach((j) => {
        next[j._id] = String(j.installationDetails?.updatedAt || j.updatedAt || 'seen');
      });
      localStorage.setItem('skypower_exec_dismissed_inst_notes', JSON.stringify(next));
      return next;
    });
  };

  const dismissRevNote = (job) => {
    const key = String(job.drawingOADetails?.adminVerifiedAt || job.updatedAt || 'seen');
    setDismissedRevMap((prev) => {
      const next = { ...prev, [job._id]: key };
      localStorage.setItem('skypower_exec_dismissed_rev_notes', JSON.stringify(next));
      return next;
    });
  };

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  useEffect(() => {
    if (viewMode === 'po_intake') setPhaseFilter('PO_INTAKE');
    else if (viewMode === 'drawing_verify') setPhaseFilter('ALL');
    else if (viewMode === 'production') setPhaseFilter('ALL');
    else setPhaseFilter('ALL');
  }, [viewMode]);

  const fetchJobs = useCallback(async () => {
    try {
      setLoading(true);
      const queryPhase = viewMode === 'overview' ? phaseFilter : 'ALL';
      const res = await api.get('/execution/jobs', {
        params: { phase: queryPhase, search }
      });
      if (res.success) {
        const list = res.jobs || [];
        setJobs(list);
        setStats(
          res.stats || {
            total: list.length,
            poIntake: 0,
            awaitingDrawing: 0,
            drawingVerify: 0,
            postDrawing: 0,
            completed: 0
          }
        );
        const initialForms = {};
        list.forEach((j) => {
          initialForms[j._id] = {
            status: j.executionDetails?.status || 'Pending Execution',
            remarks: j.executionDetails?.remarks || ''
          };
        });
        setForms(initialForms);
      }
    } catch (err) {
      console.error('Failed to fetch execution jobs:', err);
    } finally {
      setLoading(false);
    }
  }, [phaseFilter, search, viewMode]);

  const isJobActionNeeded = (j) => {
    const p = j.executionPhase || 'PO_INTAKE';
    return (
      p === 'PO_INTAKE' ||
      p === 'DRAWING_VERIFY' ||
      p === 'CUSTOMER_ACCEPTED' ||
      (p === 'POST_DRAWING' && Boolean(j.executionDetails?.materialListSentToExecutionAt) && !j.assemblyDetails?.sentAt)
    );
  };

  const visibleJobs = jobs
    .filter((j) => {
      const p = j.executionPhase || 'PO_INTAKE';
      if (viewMode === 'po_intake') return p === 'PO_INTAKE';
      if (viewMode === 'drawing_verify') {
        if (showCompletedInSubView) return p === 'COMPLETED';
        return p === 'AWAITING_DRAWING' || p === 'DRAWING_VERIFY' || p === 'SENT_TO_SALES' || p === 'CUSTOMER_ACCEPTED';
      }
      if (viewMode === 'production') {
        return showCompletedInSubView ? p === 'COMPLETED' : p === 'POST_DRAWING';
      }
      return true;
    })
    .sort((a, b) => Number(isJobActionNeeded(b)) - Number(isJobActionNeeded(a)));

  const viewHeader = VIEW_HEADERS[viewMode] || VIEW_HEADERS.overview;

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const handleSave = async (jobId, overrideStatus = null) => {
    try {
      setSavingId(jobId);
      const form = forms[jobId] || {};
      const payload = overrideStatus ? { ...form, status: overrideStatus } : form;
      const res = await api.put(`/execution/jobs/${jobId}`, payload);
      if (res.success) {
        showToast(
          overrideStatus === 'Cleared'
            ? 'Project verified and moved to Drawing Engineer!'
            : res.message || 'Execution status updated.'
        );
        fetchJobs();
      }
    } catch (err) {
      alert(err.message || 'Failed to update execution status.');
    } finally {
      setSavingId(null);
    }
  };

  const handleVerifyDrawing = async (jobId, decision) => {
    try {
      setVerifyingId(jobId);
      const remarks = drawingRemarks[jobId] || '';
      const res = await api.post(`/execution/jobs/${jobId}/verify-drawing`, { decision, remarks });
      if (res.success) {
        showToast(res.message || (decision === 'approve' ? 'Drawing PDF verified & approved!' : 'Revision requested.'));
        await fetchJobs();
      }
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to verify drawing PDF.');
    } finally {
      setVerifyingId(null);
    }
  };

  const handleSendDrawingToSales = async (jobId) => {
    try {
      setSendingToSalesId(jobId);
      const res = await api.post(`/execution/jobs/${jobId}/send-drawing-to-sales`);
      if (res.success) {
        showToast(res.message || 'Approved Drawing PDF sent to Sales Module!');
        await fetchJobs();
      }
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to send drawing to Sales.');
    } finally {
      setSendingToSalesId(null);
    }
  };

  const handleReassignDrawing = async (jobId) => {
    try {
      setReassigningId(jobId);
      const remarks = (reassignRemarks[jobId] || '').trim();
      const res = await api.post(`/execution/jobs/${jobId}/reassign-drawing`, { remarks });
      if (res.success) {
        showToast(res.message || 'Revision work reassigned to Drawing Engineer!');
        await fetchJobs();
      }
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to reassign drawing work.');
    } finally {
      setReassigningId(null);
    }
  };

  const handleSendToPOAfterDrawing = async (jobId) => {
    const ck = poChecklistMap[jobId] || {};
    if (!ck.customerApprovedDrawing || !ck.receiptOfProject || !ck.mfc) {
      alert('Please check all 3 items (1. Customer Approved drawing, 2. Receipt of Project, 3. MFC) before moving to PO Team.');
      return;
    }
    try {
      setSendingToPOId(jobId);
      const res = await api.post(`/execution/jobs/${jobId}/send-to-po`, ck);
      if (res.success) {
        showToast(res.message || 'Project details & Drawing PDF moved to PO Team!');
        await fetchJobs();
      }
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to move to PO Team.');
    } finally {
      setSendingToPOId(null);
    }
  };

  const handleSendToAssembly = async (jobId) => {
    try {
      setSendingToAssemblyId(jobId);
      const remarks = assemblyRemarksMap[jobId] || '';
      const res = await api.post(`/execution/jobs/${jobId}/send-to-assembly`, { remarks });
      if (res.success) {
        showToast(res.message || 'Project details, Drawing PDF & Material List PDF sent to Assembly Department!');
        await fetchJobs();
      }
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to send to Assembly Department.');
    } finally {
      setSendingToAssemblyId(null);
    }
  };

  const revisionJobs = jobs.filter(
    (j) =>
      j.drawingOADetails?.adminVerificationStatus === 'Revision Required' &&
      dismissedRevMap[j._id] !== String(j.drawingOADetails?.adminVerifiedAt || j.updatedAt || 'seen')
  );
  const installationUpdatedJobs = jobs.filter(
    (j) =>
      j.installationDetails?.updatedAt &&
      dismissedInstMap[j._id] !== String(j.installationDetails?.updatedAt || j.updatedAt || 'seen')
  );

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-md bg-indigo-600 text-white text-[11px] font-black uppercase tracking-wider">
              {viewHeader.badge}
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {viewHeader.title}
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {viewHeader.subtitle}
          </p>
        </div>

        <div className="flex items-center space-x-2 self-start sm:self-auto">
          {(viewMode === 'drawing_verify' || viewMode === 'production') && (
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setShowCompletedInSubView(false)}
                className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                  !showCompletedInSubView ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Active Work
              </button>
              <button
                type="button"
                onClick={() => setShowCompletedInSubView(true)}
                className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                  showCompletedInSubView ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Completed ({stats.completed || 0})
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={fetchJobs}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {installationUpdatedJobs.length > 0 && (
        <div className="p-4 rounded-2xl bg-violet-50 border border-violet-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center space-x-2 text-violet-900 text-xs font-black uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4 text-violet-600 shrink-0" />
              <span>Installation &amp; Service Notes ({installationUpdatedJobs.length})</span>
            </div>
            <div className="flex items-center space-x-2 shrink-0">
              <Link
                to="/execution/production"
                className="px-3 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold"
              >
                Open Production &amp; Assembly &rarr;
              </Link>
              <button
                type="button"
                onClick={() => dismissAllInstNotes(installationUpdatedJobs)}
                className="p-1 rounded-lg text-violet-700 hover:bg-violet-200 cursor-pointer"
                title="Dismiss all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="space-y-1.5">
            {installationUpdatedJobs.map((j) => (
              <div key={j._id} className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-violet-200 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-black text-violet-800">{j.jobId || j.enquiryId?.jobId || j.projectTrackingId}</span>
                  <span className="font-bold text-slate-800">{j.enquiryId?.project?.projectName || 'Switchgear Project'}</span>
                  <span className="px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 font-bold text-[11px]">
                    {j.installationDetails?.status}
                  </span>
                  {j.installationDetails?.remarks && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black border border-amber-400">
                      {j.installationDetails.remarks}
                    </span>
                  )}
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-[11px] text-slate-500 font-semibold">
                    by {j.installationDetails?.updatedByName || 'Installation Dept'}
                  </span>
                  <button
                    type="button"
                    onClick={() => dismissInstNote(j)}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    title="Remove note"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {revisionJobs.length > 0 && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center space-x-2 text-rose-800 text-xs font-black uppercase tracking-wider">
              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Drawing Revision Required ({revisionJobs.length})</span>
            </div>
            <div className="flex items-center space-x-2 shrink-0">
              {viewMode !== 'drawing_verify' && (
                <Link
                  to="/execution/drawing-verification"
                  className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                >
                  Open Drawing Review →
                </Link>
              )}
              <button
                type="button"
                onClick={() => revisionJobs.forEach(dismissRevNote)}
                className="p-1 rounded-lg text-rose-700 hover:bg-rose-200 cursor-pointer"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="space-y-1.5">
            {revisionJobs.map((rj) => (
              <div key={rj._id} className="text-xs text-rose-900 bg-white/80 px-3 py-2 rounded-xl border border-rose-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-black text-indigo-700 mr-2">{rj.jobId || rj.projectTrackingId}</span>
                  <strong className="mr-2">{rj.enquiryId?.project?.projectName || 'Project'}</strong>
                  <span className="text-rose-700">{renderHighlightedRemark(rj.drawingOADetails?.adminVerificationRemarks || 'Revision required.')}</span>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">Returned to Design Engineer</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Highlighted & Blinking Pending Action Tasks Banner */}
      {viewMode === 'overview' && (() => {
        const actionTasks = jobs
          .map((j) => {
            const p = j.executionPhase || 'PO_INTAKE';
            if (p === 'PO_INTAKE') {
              return { job: j, label: 'Verify PO Intake & Move to Drawing Engineer', to: '/execution/po-intake', tone: 'amber' };
            }
            if (p === 'DRAWING_VERIFY') {
              return { job: j, label: 'Verify Drawing PDF & Send to Sales', to: '/execution/drawing-verification', tone: 'rose' };
            }
            if (p === 'CUSTOMER_ACCEPTED') {
              return { job: j, label: 'Complete 3-Item Checklist & Move to PO Team', to: '/execution/drawing-verification', tone: 'amber' };
            }
            if (p === 'POST_DRAWING' && j.executionDetails?.materialListSentToExecutionAt && !j.assemblyDetails?.sentAt) {
              return { job: j, label: 'Material List PDF Received — Send to Assembly Dept', to: '/execution/production', tone: 'indigo' };
            }
            return null;
          })
          .filter(Boolean);
        if (actionTasks.length === 0) return null;
        return (
          <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-400 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2 text-amber-950 text-xs font-black uppercase tracking-wider">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-rose-600 animate-ping" />
                <span>Action Required Now ({actionTasks.length} Pending Task{actionTasks.length > 1 ? 's' : ''})</span>
              </div>
              <span className="text-[11px] font-bold text-amber-800">Click any task below to work on it</span>
            </div>
            <div className="space-y-1.5">
              {actionTasks.map(({ job: tj, label, to }) => (
                <Link
                  key={`task-${tj._id}`}
                  to={to}
                  className="flex flex-wrap items-center justify-between gap-2 bg-white hover:bg-amber-100/60 px-3.5 py-2.5 rounded-xl border border-amber-300 text-xs transition-colors"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black uppercase animate-pulse">
                      Action
                    </span>
                    <span className="font-mono font-black text-indigo-700">
                      {tj.jobId || tj.enquiryId?.jobId || tj.projectTrackingId}
                    </span>
                    <span className="font-bold text-slate-900">
                      {tj.enquiryId?.project?.projectName || 'Switchgear Project'}
                    </span>
                    <span className="text-amber-900 font-bold">&bull; {label}</span>
                  </div>
                  <span className="inline-flex items-center px-3 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-black shrink-0">
                    Open &rarr;
                  </span>
                </Link>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Phase KPI Cards — Only on Overview Dashboard */}
      {viewMode === 'overview' && (
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <ActionKpiCard
          title="All Jobs"
          count={stats.total || 0}
          subtitle="Execution Control"
          tone="blue"
          icon={Layers}
          active={phaseFilter === 'ALL'}
          onClick={() => setPhaseFilter('ALL')}
        />
        <ActionKpiCard
          title="1. PO Intake"
          count={stats.poIntake || 0}
          subtitle="Before Drawing"
          needsAction={(stats.poIntake || 0) > 0}
          tone="amber"
          icon={Clock}
          active={phaseFilter === 'PO_INTAKE'}
          onClick={() => setPhaseFilter('PO_INTAKE')}
        />
        <ActionKpiCard
          title="2. Drawing"
          count={stats.awaitingDrawing || 0}
          subtitle="Awaiting PDF"
          tone="blue"
          icon={PlayCircle}
          active={phaseFilter === 'AWAITING_DRAWING'}
          onClick={() => setPhaseFilter('AWAITING_DRAWING')}
        />
        <ActionKpiCard
          title="3. Verify PDF"
          count={stats.drawingVerify || 0}
          subtitle="Approve / Send"
          needsAction={(stats.drawingVerify || 0) > 0}
          tone="rose"
          icon={FileText}
          active={phaseFilter === 'DRAWING_VERIFY'}
          onClick={() => setPhaseFilter('DRAWING_VERIFY')}
        />
        <ActionKpiCard
          title="4. Sent Sales"
          count={stats.sentToSales || 0}
          subtitle="Moved to Sales"
          tone="emerald"
          icon={Send}
          active={phaseFilter === 'SENT_TO_SALES'}
          onClick={() => setPhaseFilter('SENT_TO_SALES')}
        />
        <ActionKpiCard
          title="5. Production"
          count={(stats.postDrawing || 0) + (stats.completed || 0)}
          subtitle="Factory & Done"
          tone="indigo"
          icon={Factory}
          active={phaseFilter === 'POST_DRAWING'}
          onClick={() => setPhaseFilter('POST_DRAWING')}
        />
      </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Job ID (SP-JOB-...), PRJ ID, or Project Title..."
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Jobs List / Clean Overview Table */}
      {viewMode === 'overview' ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <h2 className="text-sm font-black text-slate-900">
              Active Execution Jobs ({visibleJobs.length})
            </h2>
            <span className="text-[11px] text-slate-500">
              Use the sidebar or click Open to work on a stage
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">Job ID &amp; PRJ ID</th>
                  <th className="py-3 px-4">Project &amp; Order</th>
                  <th className="py-3 px-4">Current Work / Phase</th>
                  <th className="py-3 px-4">Lifecycle Stage</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      Loading execution queue...
                    </td>
                  </tr>
                ) : visibleJobs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      No projects matching this filter.
                    </td>
                  </tr>
                ) : (
                  visibleJobs.map((job) => {
                    const enq = job.enquiryId || {};
                    const jobId = job.jobId || enq.jobId || '';
                    const phase = job.executionPhase || 'PO_INTAKE';
                    const phaseMeta = PHASE_META[phase] || PHASE_META.PO_INTAKE;
                    const workspacePath =
                      phase === 'PO_INTAKE'
                        ? '/execution/po-intake'
                        : phase === 'AWAITING_DRAWING' || phase === 'DRAWING_VERIFY' || phase === 'SENT_TO_SALES' || phase === 'CUSTOMER_ACCEPTED'
                        ? '/execution/drawing-verification'
                        : '/execution/production';

                    const revisionJobs = jobs.filter(
    (j) =>
      j.drawingOADetails?.adminVerificationStatus === 'Revision Required' &&
      dismissedRevMap[j._id] !== String(j.drawingOADetails?.adminVerifiedAt || j.updatedAt || 'seen')
  );
  const installationUpdatedJobs = jobs.filter(
    (j) =>
      j.installationDetails?.updatedAt &&
      dismissedInstMap[j._id] !== String(j.installationDetails?.updatedAt || j.updatedAt || 'seen')
  );

                    const needsActionRow =
                      phase === 'PO_INTAKE' ||
                      phase === 'DRAWING_VERIFY' ||
                      phase === 'CUSTOMER_ACCEPTED' ||
                      (phase === 'POST_DRAWING' && job.executionDetails?.materialListSentToExecutionAt && !job.assemblyDetails?.sentAt);

  return (
                      <tr key={job._id} className={needsActionRow ? 'bg-amber-50/70 hover:bg-amber-100/60 transition-colors' : 'hover:bg-slate-50/80 transition-colors'}>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {needsActionRow && (
                            <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 mb-1 rounded bg-rose-600 text-white text-[9px] font-black uppercase animate-pulse">
                              <span>Action Needed</span>
                            </span>
                          )}
                          <div className="flex flex-col items-start gap-1">
                            {jobId && (
                              <span className="px-2 py-0.5 rounded bg-indigo-600 text-white font-mono font-black text-[11px]">
                                {jobId}
                              </span>
                            )}
                            <span className="font-mono text-[11px] font-bold text-slate-600">
                              {job.projectTrackingId}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-black text-slate-900">
                            {enq.project?.projectName || 'Switchgear Project'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {job.orderNumber ? `Order: ${job.orderNumber}` : ''}
                            {enq.ern ? ` • ${enq.ern}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {job.drawingOADetails?.adminVerificationStatus === 'Revision Required' ? (
                            <>
                              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-rose-50 text-rose-800 border-rose-200">
                                {job.drawingOADetails?.adminVerificationRemarks?.startsWith('Rejected by Sales')
                                  ? 'Rejected by Sales • Revision Required'
                                  : 'Revision Required'}
                              </span>
                              <div className="text-[11px] text-rose-700 mt-1 font-medium">
                                {renderHighlightedRemark(job.drawingOADetails?.adminVerificationRemarks || 'Returned to Design Engineer for revision.')}
                              </div>
                            </>
                          ) : (
                            <>
                              <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${phaseMeta.badgeClass}`}>
                                {phaseMeta.label}
                              </span>
                              <div className="text-[11px] text-slate-500 mt-1">{phaseMeta.hint}</div>
                              {job.assemblyDetails?.sentAt && (
                                <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded-lg bg-orange-50 border border-orange-200 text-[11px] text-orange-900">
                                  <span className="font-black">Assembly: {job.assemblyDetails.status || 'Pending Assembly'}</span>
                                  {job.assemblyDetails.remarks && (
                                    <span className="text-slate-700">• "{job.assemblyDetails.remarks}"</span>
                                  )}
                                </div>
                              )}
                              {job.qcDetails?.updatedAt && (
                                <div className="mt-1 inline-flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded-lg bg-teal-50 border border-teal-200 text-[11px] text-teal-900 ml-1.5">
                                  <span className="font-black">QC: {job.qcDetails.status}</span>
                                  {job.qcDetails.remarks && (
                                    <span className="text-slate-700">• "{job.qcDetails.remarks}"</span>
                                  )}
                                </div>
                              )}
                              {job.installationDetails?.updatedAt && (
                                <div className="mt-1 inline-flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded-lg bg-violet-50 border border-violet-200 text-[11px] text-violet-900 ml-1.5">
                                  <span className="font-black">Installation: {job.installationDetails.status}</span>
                                  {job.installationDetails.remarks && (
                                    <span className="text-slate-700">• "{job.installationDetails.remarks}"</span>
                                  )}
                                </div>
                              )}
                            </>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px] font-bold text-indigo-700">
                          {job.overallStatus === 'Completed'
                            ? 'Stage 10/10 • COMPLETED'
                            : `Stage ${job.currentDepartmentSequence || 2}/10 • ${job.currentDepartmentCode || 'EXECUTION'}`}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <Link
                              to={workspacePath}
                              className="inline-flex items-center px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                            >
                              <span>Open</span>
                              <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                            </Link>
                            <Link
                              to={`/projects/tracking/${job.projectTrackingId}`}
                              className="inline-flex items-center px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold"
                            >
                              Track
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
      <div className="space-y-4">
        {loading ? (
          <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-400 text-xs">
            Loading execution queue...
          </div>
        ) : visibleJobs.length === 0 ? (
          <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-2">
            <PlayCircle className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">No projects in this queue right now.</p>
            <p className="text-xs text-slate-500">Check the Execution Console overview for jobs in other phases.</p>
          </div>
        ) : (
          visibleJobs.map((job) => {
            const enq = job.enquiryId || {};
            const jobId = job.jobId || enq.jobId || '';
            const execStatus = job.executionDetails?.status || 'Pending Execution';
            const phase = job.executionPhase || 'PO_INTAKE';
            const phaseMeta = PHASE_META[phase] || PHASE_META.PO_INTAKE;
            const phaseIdx = PHASE_STEPS.findIndex((s) => s.key === phase);
            const isSpecsOpen = Boolean(expandedSpecs[job._id]);
            const form = forms[job._id] || { status: execStatus, remarks: job.executionDetails?.remarks || '' };
            const products = (job.salesOrderProducts && job.salesOrderProducts.length > 0)
              ? job.salesOrderProducts
              : (enq.products || []);

            const revisionJobs = jobs.filter(
    (j) =>
      j.drawingOADetails?.adminVerificationStatus === 'Revision Required' &&
      dismissedRevMap[j._id] !== String(j.drawingOADetails?.adminVerifiedAt || j.updatedAt || 'seen')
  );
  const installationUpdatedJobs = jobs.filter(
    (j) =>
      j.installationDetails?.updatedAt &&
      dismissedInstMap[j._id] !== String(j.installationDetails?.updatedAt || j.updatedAt || 'seen')
  );

  return (
              <div
                key={job._id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {jobId && (
                        <span className="px-2.5 py-0.5 rounded-md bg-indigo-600 text-white font-mono font-black text-xs">
                          {jobId}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-mono font-bold text-xs border border-slate-200">
                        {job.projectTrackingId}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${phaseMeta.badgeClass}`}>
                        {phaseMeta.label}
                      </span>
                    </div>
                    <h3 className="text-base font-black text-slate-900">
                      {enq.project?.projectName || 'Switchgear Execution Project'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {job.orderNumber && (<span>Order: <strong className="font-mono text-slate-700">{job.orderNumber}</strong> • </span>)}
                      {enq.ern && (<span>ERN: <strong className="font-mono text-slate-700">{enq.ern}</strong> • </span>)}
                      {job.customerPONumber && (<span>Customer PO: <strong className="font-mono text-slate-700">{job.customerPONumber}</strong> • </span>)}
                      Segment: <strong>{enq.project?.segment || 'N/A'}</strong> ({enq.project?.subSegment || 'Standard'})
                      {job.executionDetails?.assignedByName && (
                        <span> • Forwarded by: <strong>{job.executionDetails.assignedByName}</strong></span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedSpecs((prev) => ({ ...prev, [job._id]: !prev[job._id] }))}
                      className="inline-flex items-center space-x-1 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      <Package className="w-3.5 h-3.5 text-blue-600" />
                      <span>Technical Specs ({products.length})</span>
                      {isSpecsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    <Link
                      to={`/projects/tracking/${job.projectTrackingId}`}
                      className="inline-flex items-center px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold shrink-0"
                    >
                      <span>Track Timeline</span>
                      <ChevronRight className="w-3.5 h-3.5 ml-1" />
                    </Link>
                  </div>
                </div>

                {/* 5-Phase Execution Stepper — Before vs After Drawing Clarity */}
                <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-800">{phaseMeta.hint}</span>
                    <span className="font-mono text-[11px] font-bold text-indigo-700">
                      {job.overallStatus === 'Completed'
                        ? 'Stage 10/10 • COMPLETED'
                        : `Stage ${job.currentDepartmentSequence || 2}/10 • ${job.currentDepartmentCode || 'EXECUTION'}`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-1.5">
                    {PHASE_STEPS.map((step, i) => {
                      const isDone = i < phaseIdx || phase === 'COMPLETED';
                      const isCurrent = i === phaseIdx && phase !== 'COMPLETED';
                      const revisionJobs = jobs.filter(
    (j) =>
      j.drawingOADetails?.adminVerificationStatus === 'Revision Required' &&
      dismissedRevMap[j._id] !== String(j.drawingOADetails?.adminVerifiedAt || j.updatedAt || 'seen')
  );
  const installationUpdatedJobs = jobs.filter(
    (j) =>
      j.installationDetails?.updatedAt &&
      dismissedInstMap[j._id] !== String(j.installationDetails?.updatedAt || j.updatedAt || 'seen')
  );

  return (
                        <div
                          key={step.key}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border text-center truncate ${
                            isCurrent
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                              : isDone
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-white text-slate-400 border-slate-200'
                          }`}
                        >
                          {isDone ? `✓ ${step.label}` : step.label}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Project Scope & Technical Specifications (Collapsible, matching Engineering Display) */}
                {isSpecsOpen && (
                <div className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                        <Cpu className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-slate-900">Project Scope &amp; Technical Specifications</h4>
                        <p className="text-[11px] text-slate-500">Ordered switchgear panels, electrical ratings, CT/PT/Relay &amp; site requirements</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 self-start sm:self-auto">
                      Standards: IEC 62271-200 / IEC 62271-100 / IS 13118 / IS 3427
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center space-x-1.5 text-[11px] font-black text-slate-700 uppercase tracking-wider">
                      <Package className="w-3.5 h-3.5 text-blue-600" />
                      <span>Ordered Switchgear Panels ({products.length})</span>
                    </div>

                    {products.length > 0 ? (
                      <div className="grid grid-cols-1 gap-2.5">
                        {products.map((item, idx) => (
                          <div key={item._id || idx} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center space-x-2">
                                <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-blue-600 text-white">
                                  #{idx + 1}
                                </span>
                                <span className="text-sm font-black text-slate-900">
                                  {item.productName || enq.project?.projectName || 'Switchgear Panel'}
                                </span>
                              </div>
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-white border border-slate-200 text-slate-800">
                                Qty: {item.quantity || 1} {item.unit || 'Nos'}
                              </span>
                            </div>

                            {item.productDescription && (
                              <p className="text-xs text-slate-700 font-medium">{item.productDescription}</p>
                            )}

                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-1 text-[11px]">
                              <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                                <span className="text-slate-400 block">Voltage</span>
                                <strong className="text-slate-800">{item.voltageRating || item.kilovolt || '11 kV'}</strong>
                              </div>
                              <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                                <span className="text-slate-400 block">Current</span>
                                <strong className="text-slate-800">{item.currentRating || item.ampere || '630 A'}</strong>
                              </div>
                              <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                                <span className="text-slate-400 block">Breaking Cap.</span>
                                <strong className="text-slate-800">{item.breakingCapacity || item.kiloampere || '26.3 kA'}</strong>
                              </div>
                              <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                                <span className="text-slate-400 block">Duration</span>
                                <strong className="text-slate-800">{item.durationSec || 'For 3 Sec'}</strong>
                              </div>
                              <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                                <span className="text-slate-400 block">Usage</span>
                                <strong className="text-slate-800">{item.usage || 'Indoor'}</strong>
                              </div>
                              <div className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                                <span className="text-slate-400 block">EB Metering</span>
                                <strong className="text-slate-800">{item.ebMetering || '—'}</strong>
                              </div>
                            </div>

                            {(item.panelType || item.ctSpecification || item.ptSpecification || item.relaySpecification || item.technicalSpecifications) && (
                              <div className="text-[11px] text-slate-600 pt-1 flex flex-wrap gap-x-4 gap-y-1">
                                {item.panelType && <span><strong>Panel:</strong> {item.panelType}</span>}
                                {item.ctSpecification && <span><strong>CT:</strong> {item.ctSpecification}</span>}
                                {item.ptSpecification && <span><strong>PT:</strong> {item.ptSpecification}</span>}
                                {item.relaySpecification && <span><strong>Relay:</strong> {item.relaySpecification}</span>}
                                {item.technicalSpecifications && <span><strong>Notes:</strong> {item.technicalSpecifications}</span>}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 italic">No switchgear panels recorded on this job.</p>
                    )}

                    {(enq.technicalNotes || enq.enquiryRemarks) && (
                      <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200/80 space-y-1 text-xs">
                        <div className="flex items-center space-x-1.5 font-bold text-blue-900">
                          <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>Technical Remarks</span>
                        </div>
                        <p className="text-slate-700">
                          {[enq.technicalNotes, enq.enquiryRemarks].filter(Boolean).join(' • ')}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
                )}

                {/* Live End-to-End Lifecycle Progress (Execution Control up to Completion) */}
                <div className="space-y-1.5 bg-slate-50/80 p-3 rounded-xl border border-slate-100">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-slate-700">
                      Live Lifecycle Stage:{' '}
                      <span className="text-indigo-700">
                        {job.overallStatus === 'Completed'
                          ? 'Completed (100%)'
                          : `Stage ${job.currentDepartmentSequence || 2}/10 • ${job.currentDepartmentCode || 'EXECUTION'}`}
                      </span>
                    </span>
                    <span className="font-mono text-slate-900">
                      {job.overallStatus === 'Completed' ? 100 : (job.completionPercentage || 25)}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        job.overallStatus === 'Completed' ? 'bg-emerald-500' : 'bg-indigo-600'
                      }`}
                      style={{ width: `${job.overallStatus === 'Completed' ? 100 : (job.completionPercentage || 25)}%` }}
                    />
                  </div>
                </div>

                {/* Drawing PDF Verification (Uploaded & Submitted by Design Engineer) */}
                {job.drawingOADetails?.drawingPdfUrl &&
                  !['Pending Upload', 'Uploaded (Draft)'].includes(job.drawingOADetails.adminVerificationStatus) &&
                  (() => {
                  const draw = job.drawingOADetails;
                  const drawStatus = draw.adminVerificationStatus || 'Pending Execution Verification';
                  const isPendingVerify = ['Pending Execution Verification', 'Pending Admin Verification'].includes(drawStatus);
                  const isApproved = ['Verified & Approved', 'Sent to Stock Admin'].includes(drawStatus);
                  const revisionJobs = jobs.filter(
    (j) =>
      j.drawingOADetails?.adminVerificationStatus === 'Revision Required' &&
      dismissedRevMap[j._id] !== String(j.drawingOADetails?.adminVerifiedAt || j.updatedAt || 'seen')
  );
  const installationUpdatedJobs = jobs.filter(
    (j) =>
      j.installationDetails?.updatedAt &&
      dismissedInstMap[j._id] !== String(j.installationDetails?.updatedAt || j.updatedAt || 'seen')
  );

  return (
                    <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center space-x-2.5">
                          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-xs font-black text-slate-900">
                              Drawing PDF Verification (From Design Engineer)
                            </h4>
                            <p className="text-[11px] text-slate-600">
                              File: <strong>{draw.drawingPdfName || 'Drawing.pdf'}</strong>
                              {draw.drawingPdfUploadedByName && <span> • Uploaded by: <strong>{draw.drawingPdfUploadedByName}</strong></span>}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            isApproved
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : drawStatus === 'Revision Required'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}>
                            {drawStatus}
                          </span>
                          <a
                            href={getFileUrl(draw.drawingPdfUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>View Drawing PDF</span>
                          </a>
                        </div>
                      </div>

                      {isPendingVerify ? (
                        <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center pt-1">
                          <input
                            type="text"
                            value={drawingRemarks[job._id] || ''}
                            onChange={(e) => setDrawingRemarks((prev) => ({ ...prev, [job._id]: e.target.value }))}
                            placeholder="Drawing verification remarks or revision instructions..."
                            className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                          />
                          <button
                            type="button"
                            disabled={verifyingId === job._id}
                            onClick={() => handleVerifyDrawing(job._id, 'approve')}
                            className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{verifyingId === job._id ? 'Processing...' : 'Verify & Approve Drawing'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={verifyingId === job._id}
                            onClick={() => handleVerifyDrawing(job._id, 'reject')}
                            className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Request Revision</span>
                          </button>
                        </div>
                      ) : drawStatus === 'Revision Required' ? (
                        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-2.5">
                          <div>
                            <div className="font-black text-rose-800">
                              Drawing Revision Required — Returned to Design Engineer
                            </div>
                            <div className="mt-1">{renderHighlightedRemark(draw.adminVerificationRemarks || 'Revision required.')}</div>
                          </div>

                          {draw.reassignedAt ? (
                            <div className="p-2.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-black">✓ Reassigned to Drawing Engineer</span>
                                {draw.reassignedByName && <span>by <strong>{draw.reassignedByName}</strong>:</span>}
                                {draw.reassignedNote && (
                                  <span className="px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black border border-amber-400">
                                    {draw.reassignedNote}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] font-semibold text-indigo-700">Awaiting revised PDF</span>
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center pt-1">
                              <input
                                type="text"
                                value={reassignRemarks[job._id] || ''}
                                onChange={(e) => setReassignRemarks((prev) => ({ ...prev, [job._id]: e.target.value }))}
                                placeholder="Instructions for Drawing Engineer (optional)..."
                                className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-rose-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                              />
                              <button
                                type="button"
                                disabled={reassigningId === job._id}
                                onClick={() => handleReassignDrawing(job._id)}
                                className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0 shadow-xs"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>{reassigningId === job._id ? 'Reassigning...' : 'Reassign Work to Drawing Engineer'}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2 pt-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-[11px] text-slate-600">
                              {draw.adminVerifiedByName && <span>Reviewed by: <strong>{draw.adminVerifiedByName}</strong> • </span>}
                              <span>{draw.adminVerificationRemarks || 'Processed.'}</span>
                            </div>
                            {isApproved && (
                              draw.sentToSalesAt ? (
                                <span className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Sent to Sales Module</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={sendingToSalesId === job._id}
                                  onClick={() => handleSendDrawingToSales(job._id)}
                                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shadow-xs"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  <span>{sendingToSalesId === job._id ? 'Sending...' : 'Send Approved Drawing to Sales →'}</span>
                                </button>
                              )
                            )}
                          </div>
                          {draw.customerAcceptedAt && (() => {
                            const ck = poChecklistMap[job._id] || {
                              customerApprovedDrawing: false,
                              receiptOfProject: false,
                              mfc: false,
                              remarks: ''
                            };
                            const allChecked = ck.customerApprovedDrawing && ck.receiptOfProject && ck.mfc;
                            const sentToPO = Boolean(job.executionDetails?.sentToPOAfterDrawingAt);
                            return (
                              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                  <span className="font-black text-emerald-800">
                                    Customer Accepted ({draw.customerAcceptedByName || 'Sales'}):
                                  </span>
                                  {draw.customerAcceptanceNotes && (
                                    <span className="px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black border border-amber-400">
                                      {draw.customerAcceptanceNotes}
                                    </span>
                                  )}
                                </div>

                                {sentToPO ? (
                                  <div className="p-2.5 rounded-lg bg-white border border-emerald-300 space-y-2">
                                    <div className="font-black text-emerald-800 flex flex-wrap items-center justify-between gap-2">
                                      <span>✓ Moved Project Details &amp; Drawing PDF to PO Team</span>
                                      <span className="text-[11px] font-semibold text-slate-500">
                                        by {job.executionDetails?.sentToPOAfterDrawingByName || 'Execution'}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap gap-2 text-[11px] font-bold text-emerald-700">
                                      <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200">✓ 1. Customer Approved drawing</span>
                                      <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200">✓ 2. Receipt of Project</span>
                                      <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200">✓ 3. MFC</span>
                                    </div>
                                    {job.executionDetails?.materialListSentToExecutionAt && (
                                      <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 space-y-2.5">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div className="space-y-0.5">
                                            <div className="font-black text-indigo-900 text-xs">
                                              Material List PDF Received (From PO Team)
                                            </div>
                                            <div className="text-[11px] text-indigo-700">
                                              File: <strong>{job.executionDetails.materialListPdfName || 'MaterialList.pdf'}</strong>
                                              {job.executionDetails.materialListSentToExecutionByName && (
                                                <span> • Sent by: <strong>{job.executionDetails.materialListSentToExecutionByName}</strong></span>
                                              )}
                                            </div>
                                            {job.executionDetails.materialListRemarks && (
                                              <div className="text-[11px] text-indigo-800 italic">
                                                "{job.executionDetails.materialListRemarks}"
                                              </div>
                                            )}
                                          </div>
                                          {job.executionDetails.materialListPdfUrl && (
                                            <a
                                              href={getFileUrl(job.executionDetails.materialListPdfUrl)}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0"
                                            >
                                              <ExternalLink className="w-3.5 h-3.5" />
                                              <span>View Material List PDF</span>
                                            </a>
                                          )}
                                        </div>

                                        {job.assemblyDetails?.sentAt ? (
                                          <div className="p-2.5 rounded-lg bg-white border border-orange-200 text-xs text-orange-900 space-y-1">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                              <span className="font-black text-orange-800 flex items-center space-x-1">
                                                <CheckCircle2 className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                                                <span>Assembly Dept: {job.assemblyDetails.status || 'Pending Assembly'}</span>
                                              </span>
                                              <span className="text-[11px] text-slate-500">
                                                {job.assemblyDetails.submittedToQCAt
                                                  ? `Submitted to QC by ${job.assemblyDetails.submittedToQCByName || 'Assembly'}`
                                                  : job.assemblyDetails.updatedByName
                                                  ? `Updated by ${job.assemblyDetails.updatedByName}`
                                                  : `Sent by ${job.assemblyDetails.sentByName || 'Execution'}`}
                                              </span>
                                            </div>
                                            {job.assemblyDetails.remarks && (
                                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                                <span className="font-semibold text-slate-600">Assembly Update:</span>
                                                <span className="px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black border border-amber-400">
                                                  {job.assemblyDetails.remarks}
                                                </span>
                                              </div>
                                            )}
                                            {job.qcDetails?.updatedAt && (
                                              <div className="mt-1.5 p-2 rounded-lg bg-teal-50 border border-teal-200 text-[11px] text-teal-900 flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                  <span className="font-black text-teal-800">QC Dept: {job.qcDetails.status}</span>
                                                  {job.qcDetails.remarks && (
                                                    <span className="px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black border border-amber-400">
                                                      {job.qcDetails.remarks}
                                                    </span>
                                                  )}
                                                </div>
                                                <span className="text-teal-700 font-semibold">
                                                  by {job.qcDetails.updatedByName || 'QC Dept'}
                                                </span>
                                              </div>
                                            )}
                                            {job.installationDetails?.updatedAt && (
                                              <div className="mt-1.5 p-2 rounded-lg bg-violet-50 border border-violet-200 text-[11px] text-violet-900 flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                  <span className="font-black text-violet-800">Installation Dept: {job.installationDetails.status}</span>
                                                  {job.installationDetails.remarks && (
                                                    <span className="px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black border border-amber-400">
                                                      {job.installationDetails.remarks}
                                                    </span>
                                                  )}
                                                </div>
                                                <span className="text-violet-700 font-semibold">
                                                  by {job.installationDetails.updatedByName || 'Installation Dept'}
                                                </span>
                                              </div>
                                            )}
                                          </div>
                                        ) : (
                                          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center pt-1 border-t border-indigo-200/80">
                                            <input
                                              type="text"
                                              value={assemblyRemarksMap[job._id] || ''}
                                              onChange={(e) => setAssemblyRemarksMap((prev) => ({ ...prev, [job._id]: e.target.value }))}
                                              placeholder="Assembly instructions (optional)..."
                                              className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-white border border-indigo-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-orange-500"
                                            />
                                            <button
                                              type="button"
                                              disabled={sendingToAssemblyId === job._id}
                                              onClick={() => handleSendToAssembly(job._id)}
                                              className="inline-flex items-center justify-center space-x-1.5 px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                                            >
                                              <Send className="w-3.5 h-3.5" />
                                              <span>{sendingToAssemblyId === job._id ? 'Sending...' : 'Move Project, Drawing & Material PDF to Assembly Dept →'}</span>
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="p-3 rounded-lg bg-white border border-emerald-200 space-y-2.5">
                                    <div className="font-black text-slate-800 text-xs">
                                      Execution Pre-PO Checklist (Required before moving to PO Team):
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                      {[
                                        { key: 'customerApprovedDrawing', label: '1. Customer Approved drawing' },
                                        { key: 'receiptOfProject', label: '2. Receipt of Project' },
                                        { key: 'mfc', label: '3. MFC' }
                                      ].map((item) => (
                                        <label
                                          key={item.key}
                                          className={`flex items-center space-x-2 px-3 py-2 rounded-lg border cursor-pointer text-xs font-bold transition-colors ${
                                            ck[item.key]
                                              ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                                          }`}
                                        >
                                          <input
                                            type="checkbox"
                                            checked={Boolean(ck[item.key])}
                                            onChange={(e) =>
                                              setPoChecklistMap((prev) => ({
                                                ...prev,
                                                [job._id]: { ...ck, [item.key]: e.target.checked }
                                              }))
                                            }
                                            className="w-4 h-4 accent-emerald-600 rounded"
                                          />
                                          <span>{item.label}</span>
                                        </label>
                                      ))}
                                    </div>

                                    <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center pt-1">
                                      <input
                                        type="text"
                                        value={ck.remarks || ''}
                                        onChange={(e) =>
                                          setPoChecklistMap((prev) => ({
                                            ...prev,
                                            [job._id]: { ...ck, remarks: e.target.value }
                                          }))
                                        }
                                        placeholder="PO handoff notes (optional)..."
                                        className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                                      />
                                      <button
                                        type="button"
                                        disabled={!allChecked || sendingToPOId === job._id}
                                        onClick={() => handleSendToPOAfterDrawing(job._id)}
                                        className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 shadow-xs"
                                      >
                                        <Send className="w-3.5 h-3.5" />
                                        <span>{sendingToPOId === job._id ? 'Moving...' : 'Move Project & Drawing PDF to PO Team →'}</span>
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Execution Status Update Controls */}
                {(() => {
                  const isMovedToNext = execStatus === 'Cleared' || (job.currentDepartmentSequence || 2) >= 4;
                  return (
                    <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                      <select
                        disabled={isMovedToNext}
                        value={form.status}
                        onChange={(e) =>
                          setForms((prev) => ({
                            ...prev,
                            [job._id]: { ...form, status: e.target.value }
                          }))
                        }
                        className="px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <option value="Pending Execution">Pending Execution</option>
                        <option value="In Execution">In Execution</option>
                        <option value="Cleared">Verified &amp; Moved to Drawing</option>
                        <option value="Returned">Returned</option>
                      </select>

                      <input
                        type="text"
                        disabled={isMovedToNext}
                        value={form.remarks}
                        onChange={(e) =>
                          setForms((prev) => ({
                            ...prev,
                            [job._id]: { ...form, remarks: e.target.value }
                          }))
                        }
                        placeholder="Execution remarks, schedule notes, or coordination updates..."
                        className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed"
                      />

                      {isMovedToNext ? (
                        <span className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Locked • Moved to Drawing</span>
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={savingId === job._id}
                            onClick={() => handleSave(job._id)}
                            className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-black text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{savingId === job._id ? 'Saving...' : 'Update'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={savingId === job._id}
                            onClick={() => handleSave(job._id, 'Cleared')}
                            className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0 shadow-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Verify &amp; Move to Drawing Engineer</span>
                          </button>
                        </>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })
        )}
      </div>
      )}
    </div>
  );
};
