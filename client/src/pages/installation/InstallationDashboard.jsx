import React, { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api, { getFileUrl } from '../../api/client';
import { ENDPOINTS } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { ActionKpiCard } from '../../components/ActionKpiCard';
import {
  Wrench,
  Search,
  RefreshCw,
  CheckCircle2,
  Compass,
  Calendar,
  Camera,
  Package,
  Plus,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ShieldCheck,
  Headphones,
  Send
} from 'lucide-react';

const STATUS_BADGE = {
  Planned: 'bg-sky-50 text-sky-700 border-sky-200',
  'In Progress': 'bg-amber-50 text-amber-700 border-amber-200',
  Testing: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Handover Completed': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Under AMC': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Closed: 'bg-slate-100 text-slate-700 border-slate-200'
};

const AFTER_SALES_BADGE = {
  'Active Warranty': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Under AMC': 'bg-purple-50 text-purple-700 border-purple-200',
  'Expired / Closed': 'bg-slate-100 text-slate-600 border-slate-200'
};

const TICKET_BADGE = {
  Open: 'bg-rose-50 text-rose-700 border-rose-200',
  'In Progress': 'bg-amber-50 text-amber-700 border-amber-200',
  Resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

export const InstallationDashboard = ({ initialTab = 'installation' }) => {
  const { isAdmin, isManager, isInstallation } = useAuth();
  const canEdit = isInstallation || isAdmin || isManager;
  const location = useLocation();
  const navigate = useNavigate();

  const [mainTab, setMainTab] = useState(
    location.pathname.includes('/services') ? 'afterSales' : initialTab
  );

  useEffect(() => {
    setMainTab(location.pathname.includes('/services') ? 'afterSales' : initialTab);
  }, [location.pathname, initialTab]);

  // Installation & Commissioning (Project Closure) state
  const [jobs, setJobs] = useState([]);
  const [stats, setStats] = useState({ total: 0, planned: 0, inProgress: 0, testing: 0, handoverCompleted: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [expandedId, setExpandedId] = useState(null);
  const [noteForms, setNoteForms] = useState({});
  const [savingKey, setSavingKey] = useState(null);
  const [toast, setToast] = useState('');

  // After-Sales Service & Support (1+ Yr Warranty / AMC) state
  const [contracts, setContracts] = useState([]);
  const [afterSalesStats, setAfterSalesStats] = useState({
    total: 0,
    activeWarranty: 0,
    underAmc: 0,
    expired: 0,
    openTickets: 0,
    totalSupportActivities: 0
  });
  const [afterSalesLoading, setAfterSalesLoading] = useState(false);
  const [afterSalesSearch, setAfterSalesSearch] = useState('');
  const [afterSalesFilter, setAfterSalesFilter] = useState('ACTIVE');
  const [expandedAmcId, setExpandedAmcId] = useState(null);
  const [amcForms, setAmcForms] = useState({});
  const [ticketForms, setTicketForms] = useState({});
  const [supportLogForms, setSupportLogForms] = useState({});
  const [resolutionInputs, setResolutionInputs] = useState({});

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchJobs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(ENDPOINTS.INSTALLATION.JOBS, {
        params: { status: 'ALL', search }
      });
      const list = res?.jobs || [];
      setJobs(list);
      if (res?.stats) setStats(res.stats);

      if (list.length > 0 && !expandedId) {
        const firstActive = list.find(
          (j) => !['Handover Completed', 'Under AMC', 'Closed'].includes(j.status)
        );
        if (firstActive) setExpandedId(firstActive._id);
      }
    } catch (err) {
      console.error('Failed to load installation jobs:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  const fetchAfterSales = useCallback(async () => {
    try {
      setAfterSalesLoading(true);
      const res = await api.get(ENDPOINTS.INSTALLATION.AFTER_SALES, {
        params: { status: 'ALL', search: afterSalesSearch }
      });
      const list = res?.contracts || [];
      setContracts(list);
      if (res?.stats) setAfterSalesStats(res.stats);

      const forms = {};
      const tForms = {};
      const lForms = {};
      list.forEach((c) => {
        forms[c._id] = {
          serviceStatus: c.serviceStatus || 'Active Warranty',
          warrantyStartDate: c.warrantyStartDate ? c.warrantyStartDate.slice(0, 10) : '',
          warrantyEndDate: c.warrantyEndDate ? c.warrantyEndDate.slice(0, 10) : '',
          amcSchedule: {
            isAmcActive: Boolean(c.amcSchedule?.isAmcActive),
            nextVisitDate: c.amcSchedule?.nextVisitDate ? c.amcSchedule.nextVisitDate.slice(0, 10) : '',
            visitType: c.amcSchedule?.visitType || 'PM',
            visitStatus: c.amcSchedule?.visitStatus || 'Scheduled',
            remarks: c.amcSchedule?.remarks || ''
          }
        };
        tForms[c._id] = {
          issueType: 'Preventive Maintenance (PM)',
          technicianName: c.installationJobId?.assignedTeam || 'Senthil Nathan (Site Team Lead)',
          description: ''
        };
        lForms[c._id] = {
          supportType: 'On-Site Visit',
          supportDate: new Date().toISOString().slice(0, 10),
          technicianName: c.installationJobId?.assignedTeam || 'Senthil Nathan (Site Team Lead)',
          workDone: '',
          outcome: ''
        };
      });
      setAmcForms(forms);
      setTicketForms(tForms);
      setSupportLogForms(lForms);

      if (list.length > 0 && !expandedAmcId) {
        const firstActiveContract = list.find((c) => c.serviceStatus !== 'Expired / Closed');
        if (firstActiveContract) setExpandedAmcId(firstActiveContract._id);
      }
    } catch (err) {
      console.error('Failed to load after-sales contracts:', err);
    } finally {
      setAfterSalesLoading(false);
    }
  }, [afterSalesFilter, afterSalesSearch]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  useEffect(() => {
    fetchAfterSales();
  }, [fetchAfterSales]);

  const handleUpdate = async (id, payload, msg = 'Service job card updated.') => {
    try {
      setSavingKey(id);
      await api.put(ENDPOINTS.INSTALLATION.UPDATE_JOB(id), payload);
      showToast(msg);
      fetchJobs();
      fetchAfterSales();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update service job card.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleUpdateAfterSales = async (id, payload, msg = 'After-Sales contract updated.') => {
    try {
      setSavingKey(`amc-${id}`);
      await api.put(ENDPOINTS.INSTALLATION.UPDATE_AFTER_SALES(id), payload);
      showToast(msg);
      fetchAfterSales();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update After-Sales contract.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleAddTicket = async (e, contractId) => {
    e.preventDefault();
    const form = ticketForms[contractId];
    if (!form?.description?.trim()) return;
    try {
      setSavingKey(`tkt-${contractId}`);
      await api.post(ENDPOINTS.INSTALLATION.ADD_TICKET(contractId), form);
      showToast('Service ticket logged.');
      fetchAfterSales();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to log service ticket.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleResolveTicket = async (contractId, ticketId, status) => {
    try {
      setSavingKey(`res-${ticketId}`);
      await api.put(ENDPOINTS.INSTALLATION.RESOLVE_TICKET(contractId, ticketId), {
        status,
        resolutionNotes: resolutionInputs[ticketId] || ''
      });
      showToast(`Ticket updated to ${status}.`);
      fetchAfterSales();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update ticket.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleAddSupportLog = async (e, contractId) => {
    e.preventDefault();
    const form = supportLogForms[contractId];
    if (!form?.workDone?.trim()) return;
    try {
      setSavingKey(`log-${contractId}`);
      const res = await api.post(ENDPOINTS.INSTALLATION.ADD_SUPPORT_LOG(contractId), form);
      showToast(res?.message || 'Support activity logged & synced to Admin.');
      fetchAfterSales();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to log support activity.');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-xl bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-600 shrink-0">
            <Wrench className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              09. Installation &amp; Services Module
            </h1>
            <p className="text-xs font-medium text-slate-500 mt-0.5">
              Project ends at 05. Customer Handover &bull; Long-term Warranty &amp; AMC runs separately in After-Sales Support
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            fetchJobs();
            fetchAfterSales();
          }}
          className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading || afterSalesLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Top-Level Module Separation Tabs */}
      <div className="flex flex-wrap gap-3 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-xs">
        <button
          type="button"
          onClick={() => {
            setMainTab('installation');
            navigate('/installation/dashboard');
          }}
          className={`flex-1 min-w-[240px] flex items-center justify-center space-x-2.5 px-4 py-3 rounded-xl text-xs font-black transition cursor-pointer ${
            mainTab === 'installation'
              ? 'bg-violet-600 text-white shadow-xs'
              : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Wrench className="w-4 h-4" />
          <span>1. Installation &amp; Commissioning (Project Closure)</span>
          <span className={`px-2 py-0.5 rounded-full text-[11px] ${mainTab === 'installation' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
            {stats.total}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMainTab('afterSales');
            navigate('/installation/services');
          }}
          className={`flex-1 min-w-[240px] flex items-center justify-center space-x-2.5 px-4 py-3 rounded-xl text-xs font-black transition cursor-pointer ${
            mainTab === 'afterSales'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>2. After-Sales Service &amp; Support (1+ Yr Warranty / AMC)</span>
          <span className={`px-2 py-0.5 rounded-full text-[11px] ${mainTab === 'afterSales' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700'}`}>
            {afterSalesStats.total}
          </span>
        </button>
      </div>

      {toast && (
        <div className="flex items-center space-x-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {mainTab === 'installation' && (
        <>
          {/* Service Projects Alert Banner on Installation Dashboard */}
          {(() => {
            const activeContracts = contracts.filter((c) => c.serviceStatus !== 'Expired / Closed');
            if (activeContracts.length === 0) return null;
            return (
            <div
              onClick={() => {
                setMainTab('afterSales');
                navigate('/installation/services');
              }}
              className="px-4 py-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100/80 border-2 border-emerald-400 shadow-xs flex flex-wrap items-center justify-between gap-3 cursor-pointer transition-colors"
            >
              <div className="flex items-center space-x-3 min-w-0">
                <span className="px-2.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black uppercase shrink-0 animate-pulse">
                  Services Ready ({activeContracts.length})
                </span>
                <p className="text-xs font-bold text-emerald-950 truncate">
                  {activeContracts.length} active project{activeContracts.length > 1 ? 's' : ''} in Services (
                  {activeContracts.map((c) => c.projectWorkflowId?.jobId || c.enquiryId?.jobId || c.projectTrackingId).join(', ')}) — Click to manage Service Start &amp; End Dates
                </p>
              </div>
              <span className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-black shrink-0">
                <span>Open Services &rarr;</span>
              </span>
            </div>
            );
          })()}

          {/* KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <ActionKpiCard
              title="Active Jobs"
              count={(stats.planned || 0) + (stats.inProgress || 0) + (stats.testing || 0)}
              subtitle="Pending & in progress"
              actionHint="Show active installation jobs"
              tone="slate"
              active={statusFilter === 'ACTIVE'}
              onClick={() => setStatusFilter('ACTIVE')}
            />
            <ActionKpiCard
              title="Planned"
              count={stats.planned}
              subtitle="Ready to start"
              actionHint="Start site planning & execution"
              needsAction
              tone="blue"
              active={statusFilter === 'Planned'}
              onClick={() => setStatusFilter('Planned')}
            />
            <ActionKpiCard
              title="In Progress"
              count={stats.inProgress}
              subtitle="On-site work"
              actionHint="Update installation stages"
              needsAction
              tone="amber"
              active={statusFilter === 'In Progress'}
              onClick={() => setStatusFilter('In Progress')}
            />
            <ActionKpiCard
              title="Testing"
              count={stats.testing}
              subtitle="Commissioning"
              actionHint="Complete testing & handover"
              needsAction
              tone="indigo"
              active={statusFilter === 'Testing'}
              onClick={() => setStatusFilter('Testing')}
            />
            <ActionKpiCard
              title="Project Ended (Handover)"
              count={stats.handoverCompleted}
              subtitle="100% Completed"
              actionHint="View handed-over projects"
              tone="emerald"
              active={statusFilter === 'Handover Completed'}
              onClick={() => setStatusFilter('Handover Completed')}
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
                placeholder="Search by Service Job Card (SVC-2026-...) or Project ID (PRJ-2026-...)..."
                className="w-full pl-10 pr-4 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3.5 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="ACTIVE">Active Installations</option>
              <option value="ALL">All Statuses</option>
              <option value="Planned">Planned</option>
              <option value="In Progress">In Progress</option>
              <option value="Testing">Testing</option>
              <option value="Handover Completed">Handover Completed (Project Ended)</option>
            </select>
          </div>

      {/* Service Job Cards */}
      {(() => {
        const displayedJobs =
          statusFilter === 'ACTIVE'
            ? jobs.filter((j) => !['Handover Completed', 'Under AMC', 'Closed'].includes(j.status))
            : statusFilter === 'ALL'
            ? jobs
            : statusFilter === 'Handover Completed'
            ? jobs.filter((j) => ['Handover Completed', 'Under AMC', 'Closed'].includes(j.status))
            : jobs.filter((j) => j.status === statusFilter);
        return loading && jobs.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-sm font-semibold text-slate-500">
          Loading Service Job Cards...
        </div>
      ) : displayedJobs.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <Wrench className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700">
            {statusFilter === 'ACTIVE' ? 'No Active Installation Jobs Right Now' : 'No Delivered Projects Ready for Installation Yet'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {statusFilter === 'ACTIVE'
              ? 'Click Project Ended (Handover) above to view completed installations.'
              : 'Service Job Cards appear here automatically once 08. Dispatch & Delivery confirms delivery or Sales Team submits a handover PDF.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {displayedJobs.map((job) => {
            const isExpanded = expandedId === job._id;
            const projectTitle = job.enquiryId?.project?.projectName || job.enquiryId?.project?.title || 'Switchgear Project';
            const client = job.enquiryId?.clientId || {};
            const isProjectEnded = ['Handover Completed', 'Under AMC', 'Closed'].includes(job.status);

            return (
              <div key={job._id} className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {/* Summary Header */}
                <div
                  onClick={() => setExpandedId(isExpanded ? null : job._id)}
                  className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 cursor-pointer hover:bg-slate-50/70"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {(job.projectWorkflowId?.jobId || job.enquiryId?.jobId) && (
                        <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-black bg-indigo-600 text-white">
                          {job.projectWorkflowId?.jobId || job.enquiryId?.jobId}
                        </span>
                      )}
                      <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-slate-900 text-white">
                        {job.serviceJobNumber}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        {job.projectTrackingId}
                      </span>
                      {job.deliveryDispatchId?.dispatchNumber && (
                        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {job.deliveryDispatchId.dispatchNumber}
                        </span>
                      )}
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${STATUS_BADGE[job.status] || 'bg-slate-100'}`}>
                        {job.status}
                      </span>
                      {isProjectEnded && (
                        <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-emerald-600 text-white">
                          Project Fully Completed (100%)
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {projectTitle} {client.companyName ? `• Client: ${client.companyName}` : ''}
                    </div>
                    <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                      <span>Site: <strong>{job.siteLocation || client.siteAddress || '—'}</strong></span>
                      <span>Type: <strong>{job.serviceType}</strong></span>
                      <span>Team: <strong>{job.assignedTeam}</strong></span>
                      <span>
                        Update:{' '}
                        <strong>
                          {job.projectWorkflowId?.installationDetails?.status && job.projectWorkflowId.installationDetails.status !== 'Not Started'
                            ? job.projectWorkflowId.installationDetails.status
                            : job.status}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0">
                    {job.deliveryDispatchId?.deliveryPdfUrl && (
                      <a
                        href={getFileUrl(job.deliveryDispatchId.deliveryPdfUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center space-x-1 px-3 py-2 rounded-xl text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Delivery PDF</span>
                      </a>
                    )}
                    <Link
                      to={`/projects/tracking/${job.projectTrackingId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center space-x-1 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>Track</span>
                    </Link>
                    <div className="text-slate-400">
                      {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200 p-5 bg-slate-50/50 space-y-5">
                    {/* Project, Client, Panel & Delivery Details */}
                    <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">Project &amp; Order Details</div>
                        <div>Project: <strong className="text-slate-900">{projectTitle}</strong></div>
                        <div>Tracking ID: <strong className="font-mono text-blue-700">{job.projectTrackingId}</strong> {job.enquiryId?.ern ? `• ${job.enquiryId.ern}` : ''}</div>
                        {job.salesOrder?.orderNumber && (
                          <div>Order: <strong className="font-mono">{job.salesOrder.orderNumber}</strong> {job.salesOrder?.customerPO?.poNumber ? `• PO: ${job.salesOrder.customerPO.poNumber}` : ''}</div>
                        )}
                        <div>Workflow Stage: <strong>Stage {job.projectWorkflowId?.currentDepartmentSequence || 9}/10 ({job.projectWorkflowId?.overallStatus || 'Active'})</strong></div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">Client &amp; Site Details</div>
                        <div>Client: <strong className="text-slate-900">{client.companyName || '—'}</strong></div>
                        <div>Contact: <strong>{client.contactPerson || '—'}</strong> {client.mobile ? `(${client.mobile})` : ''}</div>
                        <div>Site Address: <strong>{job.siteLocation || client.siteAddress || '—'}</strong></div>
                        {job.deliveryDispatchId && (
                          <div>
                            Delivery: <strong>{job.deliveryDispatchId.dispatchNumber}</strong>
                            {job.deliveryDispatchId.vehicleNumber ? ` • ${job.deliveryDispatchId.transporterName || ''} (${job.deliveryDispatchId.vehicleNumber})` : ''}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">Panels / Products &amp; PDFs</div>
                        {(job.salesOrder?.products?.length ? job.salesOrder.products : job.enquiryId?.products || []).map((p, idx) => (
                          <div key={idx} className="font-semibold text-slate-800">
                            • {p.productName || 'Switchgear Panel'} ({p.quantity || 1} {p.unit || 'Nos'})
                            {(p.voltageRating || p.currentRating) && (
                              <span className="text-slate-500 font-normal"> — {[p.voltageRating, p.currentRating, p.breakingCapacity].filter(Boolean).join(', ')}</span>
                            )}
                          </div>
                        ))}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {job.deliveryDispatchId?.deliveryPdfUrl && (
                            <a href={getFileUrl(job.deliveryDispatchId.deliveryPdfUrl)} target="_blank" rel="noopener noreferrer" className="px-2 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200 font-bold text-[11px] hover:bg-blue-100">
                              Delivery PDF
                            </a>
                          )}
                          {job.projectWorkflowId?.salesInstallationHandover?.pdfUrl && (
                            <a href={getFileUrl(job.projectWorkflowId.salesInstallationHandover.pdfUrl)} target="_blank" rel="noopener noreferrer" className="px-2 py-1 rounded bg-violet-50 text-violet-700 border border-violet-200 font-bold text-[11px] hover:bg-violet-100">
                              Sales Handover PDF
                            </a>
                          )}
                          {job.projectWorkflowId?.drawingOADetails?.drawingPdfUrl && (
                            <a href={getFileUrl(job.projectWorkflowId.drawingOADetails.drawingPdfUrl)} target="_blank" rel="noopener noreferrer" className="px-2 py-1 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-[11px] hover:bg-indigo-100">
                              Drawing PDF
                            </a>
                          )}
                          {job.projectWorkflowId?.stockAuditDetails?.stockAuditPdfUrl && (
                            <a href={getFileUrl(job.projectWorkflowId.stockAuditDetails.stockAuditPdfUrl)} target="_blank" rel="noopener noreferrer" className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] hover:bg-emerald-100">
                              Stock PDF
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Job Card Metadata Controls (only when active / not yet completed) */}
                    {!isProjectEnded && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs bg-white p-3.5 rounded-xl border border-slate-200">
                      <div>
                        <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Service Type</label>
                        <select
                          disabled={!canEdit}
                          value={job.serviceType}
                          onChange={(e) => handleUpdate(job._id, { serviceType: e.target.value })}
                          className="w-full px-2.5 py-1.5 font-bold bg-slate-50 border border-slate-200 rounded-lg"
                        >
                          <option value="Installation & Commissioning">Installation &amp; Commissioning</option>
                          <option value="Breakdown Service">Breakdown Service</option>
                          <option value="Preventive Maintenance (PM)">Preventive Maintenance (PM)</option>
                          <option value="Annual Maintenance Contract (AMC)">Annual Maintenance Contract (AMC)</option>
                          <option value="Technical Support">Technical Support</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Overall Status</label>
                        <select
                          disabled={!canEdit}
                          value={job.status === 'Under AMC' || job.status === 'Closed' ? 'Handover Completed' : job.status}
                          onChange={(e) => handleUpdate(job._id, { status: e.target.value })}
                          className="w-full px-2.5 py-1.5 font-bold bg-slate-50 border border-slate-200 rounded-lg"
                        >
                          <option value="Planned">Planned</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Testing">Testing</option>
                          <option value="Handover Completed">Handover Completed (End Project)</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Assigned Team</label>
                        <input
                          type="text"
                          disabled={!canEdit}
                          defaultValue={job.assignedTeam || ''}
                          onBlur={(e) => {
                            if (e.target.value !== job.assignedTeam) {
                              handleUpdate(job._id, { assignedTeam: e.target.value });
                            }
                          }}
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Schedule Date</label>
                        <input
                          type="date"
                          disabled={!canEdit}
                          value={job.scheduleDate ? job.scheduleDate.slice(0, 10) : ''}
                          onChange={(e) => handleUpdate(job._id, { scheduleDate: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>
                    )}

                    {/* Project Handover & Closure Banner */}
                    {isProjectEnded && (
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-xs">
                        <div className="flex items-center space-x-2 text-emerald-800 font-bold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>
                            Project Ended (100% Completed) &bull; Customer Handover completed
                            {job.handoverCompletedAt ? ` on ${new Date(job.handoverCompletedAt).toLocaleDateString()}` : ''}.
                            Manage Service Dates in <strong>Services</strong>.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const match = contracts.find(
                              (c) => String(c.installationJobId?._id || c.installationJobId) === String(job._id)
                            );
                            if (match) setExpandedAmcId(match._id);
                            setMainTab('afterSales');
                            navigate('/installation/services');
                            fetchAfterSales();
                          }}
                          className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-lg font-black bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shrink-0"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Manage Service (Start &amp; End Date) &rarr;</span>
                        </button>
                      </div>
                    )}

                    {/* Single Update / Note Action to Execution Dept & Admin (only while active) */}
                    {!isProjectEnded && (
                    <div className="bg-white p-4 rounded-xl border border-violet-200 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-black text-slate-900">Send Installation Update to Execution Dept &amp; Admin</div>
                          <div className="text-[11px] text-slate-500">
                            Select status (Started / Working / Complete) and send notes directly to Execution Department &amp; Admin.
                          </div>
                        </div>
                        {job.projectWorkflowId?.installationDetails?.updatedAt && (
                          <span className="px-2.5 py-1 rounded-full bg-violet-50 border border-violet-200 text-violet-800 font-bold text-[11px]">
                            Last Sent: {job.projectWorkflowId.installationDetails.status}
                            {job.projectWorkflowId.installationDetails.remarks ? ` — "${job.projectWorkflowId.installationDetails.remarks}"` : ''}
                          </span>
                        )}
                      </div>

                      {canEdit && (() => {
                        const defaultInstStatus =
                          job.projectWorkflowId?.installationDetails?.status && job.projectWorkflowId.installationDetails.status !== 'Not Started'
                            ? job.projectWorkflowId.installationDetails.status
                            : isProjectEnded
                            ? 'Completed'
                            : job.status === 'In Progress' || job.status === 'Testing'
                            ? 'Working'
                            : 'Working';
                        const form = noteForms[job._id] || {
                          status: defaultInstStatus,
                          remarks: job.projectWorkflowId?.installationDetails?.remarks || job.remarks || ''
                        };
                        return (
                          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                            <select
                              value={form.status}
                              onChange={(e) =>
                                setNoteForms((prev) => ({
                                  ...prev,
                                  [job._id]: { ...form, status: e.target.value }
                                }))
                              }
                              className="px-3 py-2 font-bold bg-slate-50 border border-slate-200 rounded-xl text-slate-800 sm:w-44"
                            >
                              <option value="Started">Started</option>
                              <option value="Working">Working</option>
                              <option value="Completed">Complete</option>
                            </select>
                            <input
                              type="text"
                              value={form.remarks}
                              onChange={(e) =>
                                setNoteForms((prev) => ({
                                  ...prev,
                                  [job._id]: { ...form, remarks: e.target.value }
                                }))
                              }
                              placeholder="Enter notes for Execution Dept & Admin (e.g. Working, Complete)..."
                              className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                            />
                            <button
                              type="button"
                              disabled={savingKey === job._id}
                              onClick={() =>
                                handleUpdate(
                                  job._id,
                                  {
                                    installationStatus: form.status,
                                    remarks: form.remarks,
                                    sendNoteToExecutionAdmin: true
                                  },
                                  `Note (${form.status}) sent to Execution Dept & Admin!`
                                )
                              }
                              className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl font-black bg-violet-600 hover:bg-violet-700 text-white cursor-pointer shrink-0 disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{savingKey === job._id ? 'Sending...' : 'Send Note to Execution & Admin'}</span>
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                    )}

                  </div>
                )}
              </div>
            );
          })}
        </div>
      );
      })()}
        </>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: SEPARATE AFTER-SALES SERVICE & SUPPORT (1+ YR WARRANTY / AMC)  */}
      {/* ===================================================================== */}
      {mainTab === 'afterSales' && (
        <div className="space-y-6">
          {/* After-Sales KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <button
              type="button"
              onClick={() => setAfterSalesFilter('ACTIVE')}
              className={`text-left bg-white p-4 rounded-2xl border shadow-xs cursor-pointer transition ${
                afterSalesFilter === 'ACTIVE' ? 'border-slate-900 ring-2 ring-slate-200' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <p className="text-[11px] font-bold uppercase text-slate-400">Active Contracts</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{(afterSalesStats.activeWarranty || 0) + (afterSalesStats.underAmc || 0)}</p>
            </button>
            <button
              type="button"
              onClick={() => setAfterSalesFilter('Active Warranty')}
              className={`text-left bg-white p-4 rounded-2xl border shadow-xs cursor-pointer transition ${
                afterSalesFilter === 'Active Warranty' ? 'border-emerald-600 ring-2 ring-emerald-200' : 'border-emerald-200 hover:border-emerald-300'
              }`}
            >
              <p className="text-[11px] font-bold uppercase text-emerald-600">Active Warranty (1+ Yr)</p>
              <p className="text-2xl font-black text-emerald-700 mt-1">{afterSalesStats.activeWarranty}</p>
            </button>
            <button
              type="button"
              onClick={() => setAfterSalesFilter('Under AMC')}
              className={`text-left bg-white p-4 rounded-2xl border shadow-xs cursor-pointer transition ${
                afterSalesFilter === 'Under AMC' ? 'border-purple-600 ring-2 ring-purple-200' : 'border-purple-200 hover:border-purple-300'
              }`}
            >
              <p className="text-[11px] font-bold uppercase text-purple-600">Under AMC</p>
              <p className="text-2xl font-black text-purple-700 mt-1">{afterSalesStats.underAmc}</p>
            </button>
            <div className="bg-white p-4 rounded-2xl border border-blue-200 shadow-xs">
              <p className="text-[11px] font-bold uppercase text-blue-600">Support Done</p>
              <p className="text-2xl font-black text-blue-700 mt-1">{afterSalesStats.totalSupportActivities || 0}x</p>
            </div>
            <button
              type="button"
              onClick={() => setAfterSalesFilter('Expired / Closed')}
              className={`text-left bg-white p-4 rounded-2xl border shadow-xs cursor-pointer transition ${
                afterSalesFilter === 'Expired / Closed' ? 'border-slate-700 ring-2 ring-slate-200' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <p className="text-[11px] font-bold uppercase text-slate-500">Warranty Completed / Closed</p>
              <p className="text-2xl font-black text-slate-700 mt-1">{afterSalesStats.expired}</p>
            </button>
          </div>

          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={afterSalesSearch}
                onChange={(e) => setAfterSalesSearch(e.target.value)}
                placeholder="Search by AMC Contract (AMC-2026-...), Project ID (PRJ-2026-...) or Site..."
                className="w-full pl-10 pr-4 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
            <select
              value={afterSalesFilter}
              onChange={(e) => setAfterSalesFilter(e.target.value)}
              className="px-3.5 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="ACTIVE">Active Services (Warranty &amp; AMC)</option>
              <option value="ALL">All Contract Statuses</option>
              <option value="Active Warranty">Active Warranty</option>
              <option value="Under AMC">Under AMC</option>
              <option value="Expired / Closed">Warranty Completed / Closed</option>
            </select>
          </div>

          {/* Contracts List */}
          {(() => {
            const displayedContracts =
              afterSalesFilter === 'ACTIVE'
                ? contracts.filter((c) => c.serviceStatus !== 'Expired / Closed')
                : afterSalesFilter === 'ALL'
                ? contracts
                : contracts.filter((c) => c.serviceStatus === afterSalesFilter);
            return afterSalesLoading && contracts.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-sm font-semibold text-slate-500">
              Loading After-Sales Contracts...
            </div>
          ) : displayedContracts.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
              <ShieldCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-bold text-slate-700">
                {afterSalesFilter === 'ACTIVE' ? 'No Active Warranty or AMC Services Right Now' : 'No Completed Projects in After-Sales Support Yet'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {afterSalesFilter === 'ACTIVE'
                  ? 'Click "Warranty Completed / Closed" above to view closed warranty contracts.'
                  : 'Once a project is marked Complete in Tab 1, its Service & Warranty management card appears here automatically.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {displayedContracts.map((contract) => {
                const isExpanded = expandedAmcId === contract._id;
                const projectTitle = contract.enquiryId?.project?.projectName || contract.enquiryId?.project?.title || 'Switchgear Project';
                const client = contract.enquiryId?.clientId || {};
                const form = amcForms[contract._id] || { amcSchedule: {} };
                const tForm = ticketForms[contract._id] || { issueType: 'Preventive Maintenance (PM)', technicianName: '', description: '' };
                const lForm = supportLogForms[contract._id] || {
                  supportType: 'On-Site Visit',
                  supportDate: new Date().toISOString().slice(0, 10),
                  technicianName: '',
                  workDone: '',
                  outcome: ''
                };
                const supportCount = contract.totalSupportCount || contract.supportLogs?.length || 0;
                const openCount = (contract.serviceTickets || []).filter((t) => t.status !== 'Resolved').length;

                return (
                  <div key={contract._id} className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                    <div
                      onClick={() => setExpandedAmcId(isExpanded ? null : contract._id)}
                      className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 cursor-pointer hover:bg-slate-50/70"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {(contract.projectWorkflowId?.jobId || contract.enquiryId?.jobId) && (
                            <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-black bg-indigo-600 text-white">
                              {contract.projectWorkflowId?.jobId || contract.enquiryId?.jobId}
                            </span>
                          )}
                          <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-emerald-700 text-white">
                            {contract.serviceContractNumber}
                          </span>
                          <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            {contract.projectTrackingId}
                          </span>
                          {contract.installationJobId?.serviceJobNumber && (
                            <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              {contract.installationJobId.serviceJobNumber}
                            </span>
                          )}
                          <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${AFTER_SALES_BADGE[contract.serviceStatus] || 'bg-slate-100'}`}>
                            {contract.serviceStatus}
                          </span>
                          <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                            Support Done: {supportCount} {supportCount === 1 ? 'time' : 'times'}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-slate-900">
                          {projectTitle} {client.companyName ? `• Client: ${client.companyName}` : ''}
                        </div>
                        <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                          <span>Site: <strong>{contract.siteLocation || client.siteAddress || '—'}</strong></span>
                          <span>
                            Warranty:{' '}
                            <strong>
                              {contract.warrantyStartDate ? new Date(contract.warrantyStartDate).toLocaleDateString() : '—'}
                              {' → '}
                              {contract.warrantyEndDate ? new Date(contract.warrantyEndDate).toLocaleDateString() : '—'}
                            </strong>
                          </span>
                          <span>Next Visit: <strong>{contract.amcSchedule?.nextVisitDate ? new Date(contract.amcSchedule.nextVisitDate).toLocaleDateString() : 'Not Scheduled'}</strong></span>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3 shrink-0">
                        <Link
                          to={`/projects/tracking/${contract.projectTrackingId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center space-x-1 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
                        >
                          <Compass className="w-3.5 h-3.5" />
                          <span>Track</span>
                        </Link>
                        <div className="text-slate-400">
                          {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                        </div>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-slate-100 bg-slate-50/50 p-5 space-y-5 text-xs">
                        {/* Client & Equipment Summary (No Pricing) */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-1.5">
                            <p className="text-[11px] font-black uppercase text-slate-400">Client &amp; Site Contact</p>
                            <p className="font-bold text-slate-900">{client.companyName || '—'}</p>
                            <p className="text-slate-600">{contract.siteLocation || client.siteAddress || '—'}</p>
                            <p className="text-slate-600">
                              Contact: <strong>{client.contactPerson || '—'}</strong> &bull; {client.mobile || '—'}
                            </p>
                          </div>
                          <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-1.5">
                            <p className="text-[11px] font-black uppercase text-slate-400">Installed Equipment (Under Support)</p>
                            {(contract.salesOrder?.products || contract.enquiryId?.products || []).length === 0 ? (
                              <p className="text-slate-400 font-semibold">No equipment lines recorded.</p>
                            ) : (
                              <div className="space-y-1">
                                {(contract.salesOrder?.products || contract.enquiryId?.products || []).map((prod, idx) => (
                                  <div key={idx} className="flex justify-between text-slate-700 font-semibold border-b border-slate-100 pb-1 last:border-0">
                                    <span>{prod.productName || prod.name || 'Switchgear Panel'}</span>
                                    <span>Qty: {prod.quantity || 1} {prod.unit || 'Nos'}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Warranty & AMC Schedule Editor */}
                        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                          <div className="flex items-center space-x-2 text-slate-800 font-black uppercase text-[11px]">
                            <Calendar className="w-4 h-4 text-emerald-600" />
                            <span>Warranty Period &amp; AMC Maintenance Schedule (1+ Year Support)</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                            <div>
                              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Contract Status</label>
                              <select
                                disabled={!canEdit}
                                value={form.serviceStatus || 'Active Warranty'}
                                onChange={(e) =>
                                  setAmcForms((prev) => ({ ...prev, [contract._id]: { ...form, serviceStatus: e.target.value } }))
                                }
                                className="w-full px-2.5 py-1.5 font-bold bg-slate-50 border border-slate-200 rounded-lg"
                              >
                                <option value="Active Warranty">Active Warranty</option>
                                <option value="Under AMC">Under AMC</option>
                                <option value="Expired / Closed">Warranty Completed / Closed</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Service Starting Date</label>
                              <input
                                type="date"
                                disabled={!canEdit}
                                value={form.warrantyStartDate || ''}
                                onChange={(e) =>
                                  setAmcForms((prev) => ({ ...prev, [contract._id]: { ...form, warrantyStartDate: e.target.value } }))
                                }
                                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Service Ending Date</label>
                              <input
                                type="date"
                                disabled={!canEdit}
                                value={form.warrantyEndDate || ''}
                                onChange={(e) =>
                                  setAmcForms((prev) => ({ ...prev, [contract._id]: { ...form, warrantyEndDate: e.target.value } }))
                                }
                                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Next Visit Date</label>
                              <input
                                type="date"
                                disabled={!canEdit}
                                value={form.amcSchedule?.nextVisitDate || ''}
                                onChange={(e) =>
                                  setAmcForms((prev) => ({
                                    ...prev,
                                    [contract._id]: { ...form, amcSchedule: { ...form.amcSchedule, nextVisitDate: e.target.value } }
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Visit Type</label>
                              <select
                                disabled={!canEdit}
                                value={form.amcSchedule?.visitType || 'PM'}
                                onChange={(e) =>
                                  setAmcForms((prev) => ({
                                    ...prev,
                                    [contract._id]: { ...form, amcSchedule: { ...form.amcSchedule, visitType: e.target.value } }
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 font-bold bg-slate-50 border border-slate-200 rounded-lg"
                              >
                                <option value="PM">PM (Preventive)</option>
                                <option value="AMC">AMC Visit</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Visit Status</label>
                              <select
                                disabled={!canEdit}
                                value={form.amcSchedule?.visitStatus || 'Scheduled'}
                                onChange={(e) =>
                                  setAmcForms((prev) => ({
                                    ...prev,
                                    [contract._id]: { ...form, amcSchedule: { ...form.amcSchedule, visitStatus: e.target.value } }
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 font-bold bg-slate-50 border border-slate-200 rounded-lg"
                              >
                                <option value="Scheduled">Scheduled</option>
                                <option value="Pending">Pending</option>
                                <option value="Overdue">Overdue</option>
                                <option value="Completed">Completed</option>
                              </select>
                            </div>
                          </div>
                          {canEdit && (
                            <div className="flex flex-wrap items-center gap-2.5 pt-1">
                              <button
                                type="button"
                                disabled={savingKey === `amc-${contract._id}`}
                                onClick={() =>
                                  handleUpdateAfterSales(
                                    contract._id,
                                    {
                                      serviceStatus: form.serviceStatus,
                                      warrantyStartDate: form.warrantyStartDate,
                                      warrantyEndDate: form.warrantyEndDate,
                                      amcSchedule: {
                                        ...form.amcSchedule,
                                        isAmcActive: form.serviceStatus === 'Under AMC'
                                      }
                                    },
                                    'Warranty & AMC schedule saved.'
                                  )
                                }
                                className="px-4 py-2 rounded-lg font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                              >
                                Save Service Dates &amp; Schedule
                              </button>

                              {contract.serviceStatus !== 'Expired / Closed' ? (
                                <button
                                  type="button"
                                  disabled={savingKey === `amc-${contract._id}`}
                                  onClick={() =>
                                    handleUpdateAfterSales(
                                      contract._id,
                                      {
                                        serviceStatus: 'Expired / Closed',
                                        amcSchedule: {
                                          ...form.amcSchedule,
                                          isAmcActive: false,
                                          visitStatus: 'Completed'
                                        }
                                      },
                                      'Warranty marked as Completed / Closed & synced to Admin.'
                                    )
                                  }
                                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg font-bold bg-slate-800 hover:bg-slate-900 text-white cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>Mark Warranty Completed</span>
                                </button>
                              ) : (
                                <span className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>Warranty Completed / Closed</span>
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Support Activity Log (How Many Times & What Was Done - Synced to Admin) */}
                        <div className="bg-white p-4 rounded-xl border border-indigo-200 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center space-x-2 text-slate-800 font-black uppercase text-[11px]">
                              <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                              <span>Support Activity Log — What Was Done ({supportCount} {supportCount === 1 ? 'time' : 'times'})</span>
                            </div>
                            <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                              Synced &amp; Visible to Admin
                            </span>
                          </div>
                          {canEdit && (
                            <form onSubmit={(e) => handleAddSupportLog(e, contract._id)} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                              <select
                                value={lForm.supportType}
                                onChange={(e) =>
                                  setSupportLogForms((prev) => ({ ...prev, [contract._id]: { ...lForm, supportType: e.target.value } }))
                                }
                                className="sm:col-span-3 px-3 py-2 font-bold bg-slate-50 border border-slate-200 rounded-lg"
                              >
                                <option value="On-Site Visit">On-Site Visit</option>
                                <option value="Preventive Maintenance (PM)">Preventive Maintenance (PM)</option>
                                <option value="Breakdown Service">Breakdown Service</option>
                                <option value="Remote / Phone Support">Remote / Phone Support</option>
                                <option value="Spare Parts Replacement">Spare Parts Replacement</option>
                              </select>
                              <input
                                type="date"
                                value={lForm.supportDate}
                                onChange={(e) =>
                                  setSupportLogForms((prev) => ({ ...prev, [contract._id]: { ...lForm, supportDate: e.target.value } }))
                                }
                                className="sm:col-span-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                              />
                              <input
                                type="text"
                                value={lForm.technicianName}
                                onChange={(e) =>
                                  setSupportLogForms((prev) => ({ ...prev, [contract._id]: { ...lForm, technicianName: e.target.value } }))
                                }
                                placeholder="Technician / Engineer..."
                                className="sm:col-span-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                              />
                              <input
                                type="text"
                                required
                                value={lForm.workDone}
                                onChange={(e) =>
                                  setSupportLogForms((prev) => ({ ...prev, [contract._id]: { ...lForm, workDone: e.target.value } }))
                                }
                                placeholder="What support / work was done?..."
                                className="sm:col-span-3 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                              />
                              <input
                                type="text"
                                value={lForm.outcome}
                                onChange={(e) =>
                                  setSupportLogForms((prev) => ({ ...prev, [contract._id]: { ...lForm, outcome: e.target.value } }))
                                }
                                placeholder="Outcome / Next step..."
                                className="sm:col-span-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                              />
                              <div className="sm:col-span-12 flex justify-end">
                                <button
                                  type="submit"
                                  disabled={savingKey === `log-${contract._id}`}
                                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer disabled:opacity-50"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Log Support Activity (#{supportCount + 1})</span>
                                </button>
                              </div>
                            </form>
                          )}

                          {(contract.supportLogs || []).length === 0 ? (
                            <p className="text-slate-400 font-semibold py-2">No support activities logged yet.</p>
                          ) : (
                            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                              {contract.supportLogs.map((log, idx) => (
                                <div key={log._id || idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="px-2 py-0.5 rounded-md font-black bg-indigo-700 text-white text-[11px]">
                                        #{log.visitNumber}
                                      </span>
                                      <span className="font-bold text-slate-800">{log.supportType}</span>
                                      <span className="text-[11px] text-slate-500">
                                        {log.supportDate ? new Date(log.supportDate).toLocaleDateString() : ''}
                                      </span>
                                    </div>
                                    <span className="text-[11px] font-semibold text-slate-500">
                                      By: {log.loggedBy || log.technicianName || 'Service Team'}
                                    </span>
                                  </div>
                                  <p className="text-slate-800 font-semibold">{log.workDone}</p>
                                  {log.outcome && (
                                    <p className="text-[11px] text-emerald-700 font-bold">Outcome: {log.outcome}</p>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
          })()}
        </div>
      )}
    </div>
  );
};
