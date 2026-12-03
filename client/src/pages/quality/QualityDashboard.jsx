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
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Send,
  RotateCcw,
  Check,
  Compass,
  ClipboardCheck
} from 'lucide-react';

const QC_STATUS_BADGE = {
  'Pending Inspection': 'bg-amber-50 text-amber-700 border-amber-200',
  'Testing in Progress': 'bg-blue-50 text-blue-700 border-blue-200',
  'Rework / Reassigned': 'bg-rose-50 text-rose-700 border-rose-200',
  Retesting: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Sent to Accountant': 'bg-purple-50 text-purple-700 border-purple-200',
  'QC Passed & Released': 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

const TEAM_LABELS = {
  MANUFACTURING: 'Manufacturing & Production',
  STOCK_ADMIN: 'Stock Admin / Stores',
  ACCOUNTANT: 'Accountant / Finance',
  ENGINEERING: 'Engineering & Drawing',
  ADMIN: 'Executive Admin',
  GENERAL: 'General / All Teams'
};

export const QualityDashboard = () => {
  const { user, isAdmin, isManager, isQualityTesting } = useAuth();
  const canInspect = isQualityTesting || isAdmin || isManager;

  const [inspections, setInspections] = useState([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, testing: 0, reassigned: 0, released: 0, openDefects: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [expandedId, setExpandedId] = useState(null);
  const [noteForms, setNoteForms] = useState({});
  const [releaseRemarksMap, setReleaseRemarksMap] = useState({});
  const [savingKey, setSavingKey] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchInspections = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(ENDPOINTS.QUALITY.INSPECTIONS, {
        params: { status: statusFilter, search }
      });
      const list = res?.inspections || [];
      setInspections(list);
      if (res?.stats) setStats(res.stats);

      const forms = {};
      list.forEach((ins) => {
        forms[ins._id] = noteForms[ins._id] || {
          targetTeam: 'MANUFACTURING',
          priority: 'High',
          content: '',
          reassignWork: false
        };
      });
      setNoteForms(forms);

      if (list.length > 0 && !expandedId) {
        setExpandedId(list[0]._id);
      }
    } catch (err) {
      console.error('Failed to load quality inspections:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchInspections();
  }, [fetchInspections]);

  const handleCheckUpdate = async (insId, testCode, updates) => {
    try {
      setSavingKey(`${insId}-${testCode}`);
      await api.put(ENDPOINTS.QUALITY.UPDATE_TEST_CHECK(insId), {
        testCode,
        ...updates
      });
      showToast('Test check updated.');
      fetchInspections();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update test check.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleAddNote = async (e, insId) => {
    e.preventDefault();
    const form = noteForms[insId];
    if (!form?.content?.trim()) return;
    try {
      setSavingKey(`note-${insId}`);
      const res = await api.post(ENDPOINTS.QUALITY.ADD_NOTE(insId), form);
      showToast(res?.message || 'Note sent.');
      setNoteForms((prev) => ({
        ...prev,
        [insId]: { ...prev[insId], content: '', reassignWork: false }
      }));
      fetchInspections();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to send note.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleResolveNote = async (insId, noteId) => {
    try {
      await api.put(ENDPOINTS.QUALITY.RESOLVE_NOTE(insId, noteId));
      showToast('Defect marked as resolved. Ready for retesting.');
      fetchInspections();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to resolve note.');
    }
  };

  const handleRelease = async (insId) => {
    try {
      setSavingKey(`release-${insId}`);
      const res = await api.post(ENDPOINTS.QUALITY.RELEASE(insId), {
        releaseRemarks: releaseRemarksMap[insId] || ''
      });
      showToast(res?.message || 'QC Passed & moved to next team!');
      fetchInspections();
    } catch (err) {
      alert(err.response?.data?.message || 'Cannot release project yet.');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600 shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              07. Quality &amp; Testing
            </h1>
            <p className="text-xs font-medium text-slate-500 mt-0.5">
              Inspection, testing, defect notes to any team, work reassignment, retesting &amp; final QC release to next stage
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchInspections}
          className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer self-start sm:self-auto"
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

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <ActionKpiCard
          title="Total QC"
          count={stats.total}
          subtitle="All inspections"
          actionHint="Show all QC inspections"
          tone="slate"
          active={statusFilter === 'ALL'}
          onClick={() => setStatusFilter('ALL')}
        />
        <ActionKpiCard
          title="Pending"
          count={stats.pending}
          subtitle="Awaiting inspection"
          actionHint="Start QC checklist & testing"
          needsAction
          tone="amber"
          active={statusFilter === 'Pending Inspection'}
          onClick={() => setStatusFilter('Pending Inspection')}
        />
        <ActionKpiCard
          title="Testing / Retest"
          count={stats.testing}
          subtitle="In progress"
          actionHint="Complete tests & release"
          needsAction
          tone="blue"
          active={statusFilter === 'Under Testing'}
          onClick={() => setStatusFilter('Under Testing')}
        />
        <ActionKpiCard
          title="Reassigned"
          count={stats.reassigned}
          subtitle="Sent back to Mfg"
          actionHint="Track reworked panels"
          needsAction
          tone="rose"
          active={statusFilter === 'Reassigned to Manufacturing'}
          onClick={() => setStatusFilter('Reassigned to Manufacturing')}
        />
        <ActionKpiCard
          title="Released"
          count={stats.released}
          subtitle="Cleared to Dispatch"
          actionHint="View released panels"
          tone="emerald"
          active={statusFilter === 'Released for Dispatch'}
          onClick={() => setStatusFilter('Released for Dispatch')}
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
            placeholder="Search by QC Number (QC-2026-...) or Project ID (PRJ-2026-...)..."
            className="w-full pl-10 pr-4 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-teal-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl"
        >
          <option value="ALL">All Statuses</option>
          <option value="Pending Inspection">Pending Inspection</option>
          <option value="Testing in Progress">Testing in Progress</option>
          <option value="Rework / Reassigned">Rework / Reassigned</option>
          <option value="Retesting">Retesting</option>
          <option value="Sent to Accountant">Sent to Accountant</option>
          <option value="QC Passed & Released">QC Passed &amp; Released</option>
        </select>
      </div>

      {/* Inspections List */}
      {loading && inspections.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-sm font-semibold text-slate-500">
          Loading Quality &amp; Testing inspections...
        </div>
      ) : inspections.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <ShieldCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700">No Projects Handed Over from Manufacturing Yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Projects appear here automatically when the Manufacturing &amp; Production team completes their work and sends them to 07. Quality &amp; Testing.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {inspections.map((ins) => {
            const isExpanded = expandedId === ins._id;
            const form = noteForms[ins._id] || { targetTeam: 'MANUFACTURING', priority: 'High', content: '', reassignWork: false };
            const projectTitle = ins.enquiryId?.project?.projectName || ins.enquiryId?.project?.title || 'Switchgear Panel Project';
            const job = ins.manufacturingJobId;
            const wf = ins.projectWorkflowId;
            const openDefects = (ins.notes || []).filter((n) => !n.isResolved).length;
            const isLocked =
              ins.status === 'Sent to Accountant' ||
              (ins.status === 'QC Passed & Released' && Boolean(ins.accountantClearedAt));

            return (
              <div key={ins._id} className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {/* Summary Header */}
                <div
                  onClick={() => setExpandedId(isExpanded ? null : ins._id)}
                  className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 cursor-pointer hover:bg-slate-50/70"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-slate-900 text-white">
                        {ins.qcNumber}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        {ins.projectTrackingId}
                      </span>
                      {job?.jobNumber && (
                        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-orange-50 text-orange-700 border border-orange-200">
                          {job.jobNumber}
                        </span>
                      )}
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${QC_STATUS_BADGE[ins.status] || 'bg-slate-100'}`}>
                        {ins.status}
                      </span>
                      {openDefects > 0 && (
                        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-100 text-rose-700">
                          {openDefects} Open Defect{openDefects > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-slate-900">{projectTitle}</div>
                    <div className="text-xs text-slate-600">
                      Manufacturing Handover Message: <strong>&ldquo;{ins.handoverMessage}&rdquo;</strong> • by {ins.handedOverBy} ({new Date(ins.handedOverAt).toLocaleString()})
                    </div>
                  </div>

                  <div className="flex items-center space-x-4 shrink-0">
                    <div className="w-36">
                      <div className="flex items-center justify-between text-xs font-bold mb-1">
                        <span className="text-slate-500">Tests Passed</span>
                        <span className="text-slate-900">{ins.overallPassPercent || 0}%</span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all"
                          style={{ width: `${ins.overallPassPercent || 0}%` }}
                        />
                      </div>
                    </div>

                    <Link
                      to={`/projects/tracking/${ins.projectTrackingId}`}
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
                  <div className="border-t border-slate-200 p-5 bg-slate-50/50 space-y-6">
                    {/* Reference PDFs */}
                    <div className="flex flex-wrap gap-2">
                      {wf?.drawingOADetails?.drawingPdfUrl && (
                        <a
                          href={getFileUrl(wf.drawingOADetails.drawingPdfUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-slate-100 text-blue-700 border border-blue-200"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>View Drawing PDF</span>
                        </a>
                      )}
                      {job?.stockAuditPdfUrl && (
                        <a
                          href={getFileUrl(job.stockAuditPdfUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-slate-100 text-emerald-700 border border-emerald-200"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>View Stock Audit PDF</span>
                        </a>
                      )}
                    </div>

                    {/* 1. Inspection & Testing Checklist */}
                    <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center space-x-1.5">
                        <ClipboardCheck className="w-4 h-4 text-teal-600" />
                        <span>Inspection, Testing &amp; Retesting Checklist</span>
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                              <th className="py-2 pr-3">Test / Inspection</th>
                              <th className="py-2 px-3">Status</th>
                              <th className="py-2 px-3">Readings / Values</th>
                              <th className="py-2 px-3">Remarks</th>
                              <th className="py-2 pl-3 text-right">Quick Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(ins.testChecks || []).map((chk) => (
                              <tr key={chk.testCode} className="hover:bg-slate-50/60">
                                <td className="py-2.5 pr-3 font-bold text-slate-800">{chk.testName}</td>
                                <td className="py-2.5 px-3">
                                  <select
                                    disabled={!canInspect || isLocked}
                                    value={chk.status}
                                    onChange={(e) => handleCheckUpdate(ins._id, chk.testCode, { status: e.target.value })}
                                    className="px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-200 bg-white"
                                  >
                                    <option value="Pending">Pending</option>
                                    <option value="In Progress">In Progress</option>
                                    <option value="Passed">Passed</option>
                                    <option value="Failed">Failed</option>
                                    <option value="Retesting">Retesting</option>
                                  </select>
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="text"
                                    disabled={!canInspect || isLocked}
                                    defaultValue={chk.readings || ''}
                                    onBlur={(e) => {
                                      if (e.target.value !== (chk.readings || '')) {
                                        handleCheckUpdate(ins._id, chk.testCode, { readings: e.target.value });
                                      }
                                    }}
                                    placeholder="e.g. >500 MΩ, 28kV OK"
                                    className="w-full px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                                  />
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="text"
                                    disabled={!canInspect || isLocked}
                                    defaultValue={chk.remarks || ''}
                                    onBlur={(e) => {
                                      if (e.target.value !== (chk.remarks || '')) {
                                        handleCheckUpdate(ins._id, chk.testCode, { remarks: e.target.value });
                                      }
                                    }}
                                    placeholder="Test remarks..."
                                    className="w-full px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                                  />
                                </td>
                                <td className="py-2.5 pl-3 text-right">
                                  {canInspect && chk.status !== 'Passed' && !isLocked && (
                                    <button
                                      type="button"
                                      onClick={() => handleCheckUpdate(ins._id, chk.testCode, { status: 'Passed' })}
                                      className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>Pass</span>
                                    </button>
                                  )}
                                  {chk.status === 'Passed' && (
                                    <span className="text-[11px] font-bold text-emerald-600">✓ Passed</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* 2. Defects, Team Notes & Work Reassignment */}
                    <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-4">
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center space-x-1.5">
                        <RotateCcw className="w-4 h-4 text-rose-600" />
                        <span>Defect Notes &amp; Work Reassignment (Sent to Specific Team &amp; Admin)</span>
                      </h3>

                      {canInspect && !isLocked && (
                        <form onSubmit={(e) => handleAddNote(e, ins._id)} className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                            <select
                              value={form.targetTeam}
                              onChange={(e) =>
                                setNoteForms((prev) => ({ ...prev, [ins._id]: { ...form, targetTeam: e.target.value } }))
                              }
                              className="sm:col-span-3 px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-lg"
                            >
                              <option value="MANUFACTURING">To: Manufacturing &amp; Production</option>
                              <option value="ENGINEERING">To: Engineering &amp; Drawing</option>
                              <option value="STOCK_ADMIN">To: Stock Admin / Stores</option>
                              <option value="ACCOUNTANT">To: Accountant / Finance</option>
                              <option value="ADMIN">To: Executive Admin</option>
                              <option value="GENERAL">To: All Teams</option>
                            </select>
                            <select
                              value={form.priority}
                              onChange={(e) =>
                                setNoteForms((prev) => ({ ...prev, [ins._id]: { ...form, priority: e.target.value } }))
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
                              value={form.content}
                              onChange={(e) =>
                                setNoteForms((prev) => ({ ...prev, [ins._id]: { ...form, content: e.target.value } }))
                              }
                              placeholder="Describe the mistake / defect or rework instruction..."
                              className="sm:col-span-5 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                            />
                            <button
                              type="submit"
                              disabled={savingKey === `note-${ins._id}`}
                              className="sm:col-span-2 inline-flex items-center justify-center space-x-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{form.reassignWork ? 'Reassign' : 'Send Note'}</span>
                            </button>
                          </div>
                          <label className="inline-flex items-center space-x-2 text-xs font-bold text-rose-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={form.reassignWork}
                              onChange={(e) =>
                                setNoteForms((prev) => ({ ...prev, [ins._id]: { ...form, reassignWork: e.target.checked } }))
                              }
                              className="accent-rose-600 w-4 h-4"
                            />
                            <span>Reassign work back to selected team for correction &amp; retesting</span>
                          </label>
                        </form>
                      )}

                      {(ins.notes || []).length > 0 && (
                        <div className="space-y-2">
                          {ins.notes.slice().reverse().map((note) => (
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
                                  {note.isReassignment && (
                                    <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-600 text-white">
                                      Work Reassigned
                                    </span>
                                  )}
                                  <span className="text-[11px] text-slate-500">
                                    by <strong>{note.addedByName}</strong> • {new Date(note.addedAt).toLocaleString()}
                                  </span>
                                  {note.isResolved && (
                                    <span className="text-[11px] font-bold text-emerald-700">
                                      ✓ Resolved by {note.resolvedBy}
                                    </span>
                                  )}
                                </div>
                                <p className="text-slate-900 font-medium">{note.content}</p>
                              </div>
                              {!note.isResolved && (
                                <button
                                  type="button"
                                  onClick={() => handleResolveNote(ins._id, note._id)}
                                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 cursor-pointer"
                                >
                                  Mark Resolved
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 3. Complete Testing & Send to Accountant */}
                    {canInspect && !isLocked && (
                      <div className="bg-purple-50/70 p-4 rounded-xl border border-purple-200 flex flex-col sm:flex-row sm:items-center gap-3">
                        <input
                          type="text"
                          value={releaseRemarksMap[ins._id] || ''}
                          onChange={(e) =>
                            setReleaseRemarksMap((prev) => ({ ...prev, [ins._id]: e.target.value }))
                          }
                          placeholder="Completed testing message to Accountant (e.g. All tests passed, collect final payment)..."
                          className="flex-1 px-3 py-2 text-xs bg-white border border-purple-200 rounded-lg focus:outline-none focus:border-purple-500"
                        />
                        <button
                          type="button"
                          disabled={savingKey === `release-${ins._id}`}
                          onClick={() => handleRelease(ins._id)}
                          className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Complete Testing &amp; Send to Accountant →</span>
                        </button>
                      </div>
                    )}

                    {isLocked && (
                      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                        {ins.status === 'Sent to Accountant'
                          ? '✓ Testing completed & sent to Accountant for full payment collection before Dispatch & Delivery.'
                          : '✓ Accountant cleared full payment & dispatched to 08. Dispatch & Delivery.'}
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
