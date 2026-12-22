import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api, { getFileUrl } from '../../api/client';
import { ActionKpiCard } from '../../components/ActionKpiCard';
import {
  Wrench,
  CheckCircle2,
  Clock,
  Layers,
  Search,
  RefreshCw,
  ChevronRight,
  ExternalLink,
  Download,
  Package,
  FileText,
  Save,
  PlayCircle,
  Send
} from 'lucide-react';

const STATUS_BADGE = {
  'Pending Assembly': 'bg-amber-50 text-amber-800 border-amber-200',
  'In Assembly': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200'
};

export const AssemblyDashboard = () => {
  const [jobs, setJobs] = useState([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, inAssembly: 0, completed: 0 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [search, setSearch] = useState('');
  const [forms, setForms] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const fetchJobs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/assembly/jobs', {
        params: { status: statusFilter === 'ACTIVE' ? 'ALL' : statusFilter, search }
      });
      if (res.success) {
        const list = res.jobs || [];
        setJobs(list);
        setStats(res.stats || { total: list.length, pending: 0, inAssembly: 0, completed: 0 });
        const initialForms = {};
        list.forEach((j) => {
          initialForms[j._id] = {
            status: j.assemblyDetails?.status || 'Pending Assembly',
            remarks: j.assemblyDetails?.remarks || ''
          };
        });
        setForms(initialForms);
      }
    } catch (err) {
      console.error('Failed to fetch assembly jobs:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const handleSave = async (jobId) => {
    try {
      setSavingId(jobId);
      const form = forms[jobId] || {};
      const res = await api.put(`/assembly/jobs/${jobId}`, form);
      if (res.success) {
        showToast(res.message || 'Assembly status updated.');
        await fetchJobs();
      }
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Failed to update assembly status.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-md bg-orange-600 text-white text-[11px] font-black uppercase tracking-wider">
              Assembly Department
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Switchgear Assembly Console
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Projects, approved Drawing PDFs, and Material List PDFs forwarded by Execution Department.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchJobs}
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
          title="Active Assembly"
          count={(stats.pending || 0) + (stats.inAssembly || 0)}
          subtitle="Pending & in progress"
          tone="blue"
          icon={Layers}
          active={statusFilter === 'ACTIVE'}
          onClick={() => setStatusFilter('ACTIVE')}
        />
        <ActionKpiCard
          title="Pending Assembly"
          count={stats.pending || 0}
          subtitle="Awaiting start"
          needsAction={(stats.pending || 0) > 0}
          tone="amber"
          icon={Clock}
          active={statusFilter === 'Pending Assembly'}
          onClick={() => setStatusFilter('Pending Assembly')}
        />
        <ActionKpiCard
          title="In Assembly"
          count={stats.inAssembly || 0}
          subtitle="Active work"
          tone="indigo"
          icon={PlayCircle}
          active={statusFilter === 'In Assembly'}
          onClick={() => setStatusFilter('In Assembly')}
        />
        <ActionKpiCard
          title="Completed"
          count={stats.completed || 0}
          subtitle="Assembly done"
          tone="emerald"
          icon={CheckCircle2}
          active={statusFilter === 'Completed'}
          onClick={() => setStatusFilter('Completed')}
        />
      </div>

      {/* Search */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="relative w-full sm:max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Job ID (SP-JOB-...), PRJ ID, or Project Title..."
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500"
          />
        </div>
      </div>

      {/* Jobs List */}
      {(() => {
        const displayedJobs =
          statusFilter === 'ACTIVE'
            ? jobs.filter((j) => j.assemblyDetails?.status !== 'Completed' && j.overallStatus !== 'Completed')
            : jobs;
        return (
      <div className="space-y-4">
        {loading ? (
          <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-400 text-xs">
            Loading assembly queue...
          </div>
        ) : displayedJobs.length === 0 ? (
          <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-2">
            <Wrench className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              {statusFilter === 'ACTIVE' ? 'No active assembly tasks right now.' : 'No projects in Assembly Department yet.'}
            </p>
            <p className="text-xs text-slate-500">
              {statusFilter === 'ACTIVE'
                ? 'Click the Completed card above to view finished assembly projects.'
                : 'Projects forwarded by Execution Dept with Drawing & Material List PDFs will appear here.'}
            </p>
          </div>
        ) : (
          displayedJobs.map((job) => {
            const enq = job.enquiryId || {};
            const jobId = job.jobId || enq.jobId || '';
            const asmStatus = job.assemblyDetails?.status || 'Pending Assembly';
            const form = forms[job._id] || { status: asmStatus, remarks: job.assemblyDetails?.remarks || '' };
            const products = (job.salesOrderProducts && job.salesOrderProducts.length > 0)
              ? job.salesOrderProducts
              : (enq.products || []);
            const draw = job.drawingOADetails || {};
            const exec = job.executionDetails || {};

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
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${STATUS_BADGE[asmStatus] || 'bg-slate-50 text-slate-700 border-slate-200'}`}>
                        {asmStatus}
                      </span>
                      {job.overallStatus === 'Completed' && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-600 text-white">
                          Project Fully Completed (100%)
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-black text-slate-900">
                      {enq.project?.projectName || 'Switchgear Assembly Project'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {job.orderNumber && (<span>Order: <strong className="font-mono text-slate-700">{job.orderNumber}</strong> • </span>)}
                      {job.customerPONumber && (<span>Customer PO: <strong className="font-mono text-slate-700">{job.customerPONumber}</strong> • </span>)}
                      Segment: <strong>{enq.project?.segment || 'N/A'}</strong> ({enq.project?.subSegment || 'Standard'})
                      {job.assemblyDetails?.sentByName && (
                        <span> • Sent by: <strong>{job.assemblyDetails.sentByName}</strong></span>
                      )}
                    </p>
                  </div>

                  <Link
                    to={`/projects/tracking/${job.projectTrackingId}`}
                    className="inline-flex items-center px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold shrink-0"
                  >
                    <span>Track Timeline</span>
                    <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Link>
                </div>

                {/* Drawing PDF & Material List PDF Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-xs font-black text-emerald-900 flex items-center space-x-1.5">
                        <FileText className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Approved Drawing PDF</span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate max-w-[240px]">
                        {draw.drawingPdfName || 'Drawing.pdf'}
                      </div>
                    </div>
                    {draw.drawingPdfUrl && (
                      <div className="flex items-center gap-1.5">
                        <a
                          href={getFileUrl(draw.drawingPdfUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>View</span>
                        </a>
                        <a
                          href={getFileUrl(draw.drawingPdfUrl)}
                          download={draw.drawingPdfName || 'Drawing.pdf'}
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold"
                        >
                          <Download className="w-3 h-3" />
                          <span>PDF</span>
                        </a>
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-xs font-black text-indigo-900 flex items-center space-x-1.5">
                        <FileText className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Material List PDF</span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate max-w-[240px]">
                        {exec.materialListPdfName || 'MaterialList.pdf'}
                      </div>
                    </div>
                    {exec.materialListPdfUrl && (
                      <div className="flex items-center gap-1.5">
                        <a
                          href={getFileUrl(exec.materialListPdfUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>View</span>
                        </a>
                        <a
                          href={getFileUrl(exec.materialListPdfUrl)}
                          download={exec.materialListPdfName || 'MaterialList.pdf'}
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold"
                        >
                          <Download className="w-3 h-3" />
                          <span>PDF</span>
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                {/* Ordered Switchgear Panels */}
                {products.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center space-x-1.5 text-[11px] font-black text-slate-700 uppercase tracking-wider">
                      <Package className="w-3.5 h-3.5 text-orange-600" />
                      <span>Project Switchgear Panels ({products.length})</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {products.map((item, idx) => (
                        <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-slate-900">
                              #{idx + 1} {item.productName || enq.project?.projectName}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-[11px]">
                              Qty: {item.quantity || 1} {item.unit || 'Nos'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {item.voltageRating || item.kilovolt || '11 kV'} • {item.currentRating || item.ampere || '630 A'} • {item.breakingCapacity || item.kiloampere || '26.3 kA'} • {item.usage || 'Indoor'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Live QC Department Updates */}
                {job.qcDetails?.updatedAt && (
                  <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-teal-800">
                        QC Dept: {job.qcDetails.status}
                      </span>
                      {job.qcDetails.remarks && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-200 text-slate-950 font-black border border-amber-400">
                          {job.qcDetails.remarks}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-teal-700 font-semibold">
                      Updated by {job.qcDetails.updatedByName || 'QC Dept'}
                    </span>
                  </div>
                )}

                {/* Assembly Status Update Controls */}
                {(() => {
                  const isSubmittedToQC = Boolean(job.assemblyDetails?.submittedToQCAt);
                  const isCompleteSelected = form.status === 'Completed';
                  return (
                    <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                      <select
                        disabled={isSubmittedToQC}
                        value={form.status}
                        onChange={(e) =>
                          setForms((prev) => ({
                            ...prev,
                            [job._id]: { ...form, status: e.target.value }
                          }))
                        }
                        className="px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500 disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <option value="Pending Assembly">Pending Assembly</option>
                        <option value="In Assembly">In Assembly</option>
                        <option value="Completed">Completed</option>
                      </select>

                      <input
                        type="text"
                        disabled={isSubmittedToQC}
                        value={form.remarks}
                        onChange={(e) =>
                          setForms((prev) => ({
                            ...prev,
                            [job._id]: { ...form, remarks: e.target.value }
                          }))
                        }
                        placeholder="Assembly progress remarks or completion notes..."
                        className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-orange-500 disabled:opacity-60 disabled:cursor-not-allowed"
                      />

                      {isSubmittedToQC ? (
                        <span className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Locked • Submitted to QC Dept</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={savingId === job._id}
                          onClick={() => handleSave(job._id)}
                          className={`inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0 ${
                            isCompleteSelected
                              ? 'bg-emerald-600 hover:bg-emerald-700 shadow-xs'
                              : 'bg-slate-900 hover:bg-black'
                          }`}
                        >
                          {isCompleteSelected ? <Send className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                          <span>
                            {savingId === job._id
                              ? 'Submitting...'
                              : isCompleteSelected
                              ? 'Submit to QC Dept →'
                              : 'Update Assembly'}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })
        )}
      </div>
        );
      })()}
    </div>
  );
};
