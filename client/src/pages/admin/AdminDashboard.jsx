import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client';
import { ENDPOINTS } from '../../api/endpoints';
import { ActionKpiCard } from '../../components/ActionKpiCard';
import { ManufacturingTeamNotesBanner } from '../../components/ManufacturingTeamNotesBanner';
import { AdminAllTeamsMonitor } from '../../components/AdminAllTeamsMonitor';
import { AdminPaymentClearanceQueue } from '../../components/AdminPaymentClearanceQueue';
import {
  Clock,
  CheckCircle2,
  RotateCcw,
  XCircle,
  FileText,
  IndianRupee,
  TrendingUp,
  ArrowRight,
  Zap,
  Settings,
  CreditCard,
  MessageSquare,
  Activity,
  ClipboardCheck
} from 'lucide-react';

export const AdminDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [pendingPaymentsCount, setPendingPaymentsCount] = useState(0);
  const [openNotesCount, setOpenNotesCount] = useState(0);

  const fetchAdminDashboard = useCallback(async () => {
    try {
      const [dashRes, qcRes, mfgRes] = await Promise.all([
        api.get('/dashboard/admin'),
        api.get(ENDPOINTS.QUALITY.INSPECTIONS).catch(() => ({ inspections: [] })),
        api.get(ENDPOINTS.MANUFACTURING.JOBS).catch(() => ({ jobs: [] }))
      ]);

      if (dashRes?.success) {
        setData(dashRes);
      }

      const pendingPays = (qcRes?.inspections || []).filter(
        (i) => i.finalPaymentProof?.adminStatus === 'Pending Admin Clearance'
      ).length;
      setPendingPaymentsCount(pendingPays);

      const unresolvedNotes = (mfgRes?.jobs || []).reduce(
        (sum, j) => sum + (j.notes || []).filter((n) => !n.isResolved).length,
        0
      );
      setOpenNotesCount(unresolvedNotes);
    } catch (err) {
      console.error('Failed to load admin dashboard:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdminDashboard();
    window.addEventListener('focus', fetchAdminDashboard);
    return () => window.removeEventListener('focus', fetchAdminDashboard);
  }, [fetchAdminDashboard]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-3 border-[#0878C9] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const m = data?.metrics || {};
  const pendingEnquiriesCount = m.pendingApprovals || 0;
  const totalTasksNow = pendingEnquiriesCount + pendingPaymentsCount + openNotesCount;
  const clearanceBadgeCount = pendingPaymentsCount + openNotesCount;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center space-x-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: '#102B50' }}>
              Admin Control Center
            </h1>
            <span
              className="text-xs font-bold px-2.5 py-0.5 rounded-full border"
              style={
                totalTasksNow > 0
                  ? { color: '#EA6208', background: '#FFF0E3', borderColor: '#FFD4A8' }
                  : { color: '#047857', background: '#ECFDF5', borderColor: '#A7F3D0' }
              }
            >
              {totalTasksNow > 0 ? `${totalTasksNow} Action${totalTasksNow > 1 ? 's' : ''} Pending` : 'All Caught Up'}
            </span>
          </div>
          <p className="text-sm font-medium mt-0.5" style={{ color: '#526783' }}>
            See what needs your approval right now, verify payments, and monitor all 10 departments
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <Link
            to="/admin/approvals/pending"
            className="inline-flex items-center px-4 py-2.5 btn-accent text-white text-sm font-bold rounded-xl shadow-sm cursor-pointer"
          >
            <Clock className="w-4 h-4 mr-2" />
            Pending Enquiries ({pendingEnquiriesCount})
          </Link>
          <Link
            to="/admin/settings"
            className="inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-xl bg-white hover:bg-[#EAF5FF] transition-all duration-200 shadow-2xs cursor-pointer"
            style={{ border: '1px solid #DCE7F3', color: '#102B50' }}
          >
            <Settings className="w-4 h-4 mr-1.5" style={{ color: '#526783' }} />
            Settings
          </Link>
        </div>
      </div>

      {/* Clean 3-Tab Navigation */}
      <div className="flex flex-wrap gap-2.5 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`flex-1 min-w-[200px] flex items-center justify-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-[#0878C9] text-white shadow-xs'
              : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>1. My Tasks &amp; Overview</span>
          {totalTasksNow > 0 && (
            <span className={`px-2 py-0.5 rounded-full text-[11px] ${activeTab === 'overview' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'}`}>
              {totalTasksNow}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('clearances')}
          className={`flex-1 min-w-[200px] flex items-center justify-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
            activeTab === 'clearances'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>2. Payment Clearances &amp; Team Notes</span>
          {clearanceBadgeCount > 0 && (
            <span className={`px-2 py-0.5 rounded-full text-[11px] ${activeTab === 'clearances' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'}`}>
              {clearanceBadgeCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('teams')}
          className={`flex-1 min-w-[200px] flex items-center justify-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
            activeTab === 'teams'
              ? 'bg-[#102B50] text-white shadow-xs'
              : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>3. All Teams Live Monitor</span>
        </button>
      </div>

      {activeTab === 'clearances' && (
        <div className="space-y-6">
          <AdminPaymentClearanceQueue onUpdated={fetchAdminDashboard} />
          <ManufacturingTeamNotesBanner />
        </div>
      )}

      {activeTab === 'teams' && <AdminAllTeamsMonitor />}

      {activeTab === 'overview' && (
        <>
          {/* WHAT WORK DO I HAVE TO DO NOW? */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-900">What You Need To Do Now</h2>
                <p className="text-xs font-medium text-slate-500">
                  Your pending approvals, payment verifications, and team escalations in one place
                </p>
              </div>
              {totalTasksNow === 0 && (
                <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Nothing pending — all teams are moving smoothly!</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {/* Task 1: Enquiry Approvals */}
              <div
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  pendingEnquiriesCount > 0 ? 'bg-amber-50/70 border-amber-200' : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-black uppercase text-slate-700">1. Enquiry Gate Approvals</p>
                    <p className="text-2xl font-black mt-1 text-slate-900">{pendingEnquiriesCount}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {pendingEnquiriesCount > 0
                        ? 'Enquiries waiting for your approval to move to Quotation/PO.'
                        : 'No enquiries waiting for approval.'}
                    </p>
                  </div>
                  <Clock className={`w-5 h-5 ${pendingEnquiriesCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`} />
                </div>
                <Link
                  to="/admin/approvals/pending"
                  className={`inline-flex items-center justify-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-bold ${
                    pendingEnquiriesCount > 0
                      ? 'bg-amber-600 hover:bg-amber-700 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{pendingEnquiriesCount > 0 ? 'Review Enquiries Now' : 'View Enquiry Queue'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {/* Task 2: Payment Clearances */}
              <div
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  pendingPaymentsCount > 0 ? 'bg-emerald-50/80 border-emerald-300' : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-black uppercase text-slate-700">2. Payment Screenshot Clearance</p>
                    <p className="text-2xl font-black mt-1 text-slate-900">{pendingPaymentsCount}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {pendingPaymentsCount > 0
                        ? 'Accountant uploaded payment proof — verify so Delivery can dispatch.'
                        : 'All submitted payment proofs are cleared.'}
                    </p>
                  </div>
                  <CreditCard className={`w-5 h-5 ${pendingPaymentsCount > 0 ? 'text-emerald-600' : 'text-slate-400'}`} />
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('clearances')}
                  className={`inline-flex items-center justify-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                    pendingPaymentsCount > 0
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{pendingPaymentsCount > 0 ? 'Verify Payment Screenshots' : 'View Payment History'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Task 3: Team Notes */}
              <div
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  openNotesCount > 0 ? 'bg-rose-50/70 border-rose-200' : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-black uppercase text-slate-700">3. Team &amp; Production Notes</p>
                    <p className="text-2xl font-black mt-1 text-slate-900">{openNotesCount}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {openNotesCount > 0
                        ? 'Open issues/notes raised by Manufacturing or QC teams.'
                        : 'No unresolved team notes right now.'}
                    </p>
                  </div>
                  <MessageSquare className={`w-5 h-5 ${openNotesCount > 0 ? 'text-rose-600' : 'text-slate-400'}`} />
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('clearances')}
                  className={`inline-flex items-center justify-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                    openNotesCount > 0
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{openNotesCount > 0 ? 'Resolve Team Notes' : 'Open Team Monitor'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

      {/* Financial Pipeline Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          className="text-white p-6 rounded-2xl shadow-md hover-lift transition-all cursor-pointer group"
          style={{ background: 'linear-gradient(135deg, #031D40 0%, #062B59 100%)' }}
        >
          <div className="flex items-center justify-between text-slate-300 mb-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">Total Pipeline Value</span>
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-[#FF7A18]">
              <IndianRupee className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="text-3xl font-extrabold tracking-tight text-white font-mono">
            ₹ {Number(m.totalPipelineValue || 0).toLocaleString('en-IN')}
          </div>
          <div className="text-xs font-medium text-slate-300 mt-2.5 flex items-center">
            <TrendingUp className="w-4 h-4 mr-1.5 text-emerald-400" />
            <span>Active Switchgear Enquiries</span>
          </div>
        </div>

        <div
          className="text-white p-6 rounded-2xl shadow-md hover-lift transition-all cursor-pointer group"
          style={{ background: 'linear-gradient(135deg, #064E3B 0%, #047857 100%)' }}
        >
          <div className="flex items-center justify-between text-emerald-300 mb-2.5">
            <span className="text-xs font-bold uppercase tracking-wider">Confirmed Orders Won</span>
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-emerald-300">
              <Zap className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="text-3xl font-extrabold tracking-tight text-white font-mono">
            ₹ {Number(m.totalWonValue || 0).toLocaleString('en-IN')}
          </div>
          <div className="text-xs font-medium text-emerald-200 mt-2.5">
            <span>{m.wonEnquiries || 0} Orders Handed Over to R&amp;D</span>
          </div>
        </div>

        <div
          className="text-white p-6 rounded-2xl shadow-md hover-lift transition-all cursor-pointer group"
          style={{ background: 'linear-gradient(135deg, #0878C9 0%, #062B59 100%)' }}
        >
          <div className="flex items-center justify-between text-blue-200 mb-2.5">
            <span className="text-xs font-bold uppercase tracking-wider">Quotation Coverage</span>
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-white">
              <FileText className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="text-3xl font-extrabold tracking-tight text-white font-mono">
            {m.totalQuotations || 0} Offers
          </div>
          <div className="text-xs font-medium text-blue-100 mt-2.5">
            <span>Admin-Approved Commercial Tenders</span>
          </div>
        </div>
      </div>

      {/* Approval Lifecycle Pipeline Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <ActionKpiCard
          title="Pending Review"
          count={m.pendingApprovals || 0}
          subtitle="Requires your clearance"
          actionHint="Open & approve pending enquiries"
          needsAction
          tone="amber"
          icon={Clock}
          to="/admin/approvals/pending"
        />
        <ActionKpiCard
          title="Approved"
          count={m.approvedEnquiries || 0}
          subtitle="Quotation eligible"
          actionHint="View approved enquiries"
          tone="emerald"
          icon={CheckCircle2}
          to="/admin/enquiries/approved"
        />
        <ActionKpiCard
          title="Returned"
          count={m.returnedEnquiries || 0}
          subtitle="With sales for correction"
          actionHint="View returned enquiries"
          tone="amber"
          icon={RotateCcw}
          to="/admin/enquiries/returned"
        />
        <ActionKpiCard
          title="Rejected"
          count={m.rejectedEnquiries || 0}
          subtitle="Declined requisitions"
          actionHint="View rejected enquiries"
          tone="rose"
          icon={XCircle}
          to="/admin/enquiries/rejected"
        />
      </div>

      {/* Urgent Pending Approvals Queue */}
      <div
        className="bg-white rounded-2xl overflow-hidden hover-lift transition-all"
        style={{
          border: '1px solid #DCE7F3',
          boxShadow: '0 3px 8px rgba(15, 55, 100, 0.05), 0 10px 24px rgba(15, 55, 100, 0.07)'
        }}
      >
        <div className="px-6 py-5 border-b flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3" style={{ borderColor: '#EAF0F7' }}>
          <div>
            <div className="flex items-center space-x-2.5">
              <span className="w-2.5 h-2.5 rounded-full animate-pulse" style={{ background: '#FF7A18' }} />
              <h2 className="text-base font-extrabold" style={{ color: '#102B50' }}>Immediate Action Clearance Queue</h2>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full border" style={{ color: '#EA6208', background: '#FFF0E3', borderColor: '#FFD4A8' }}>
                {m.pendingApprovals || 0} Pending
              </span>
            </div>
            <p className="text-xs font-medium mt-1" style={{ color: '#526783' }}>
              Switchgear project enquiries awaiting administrative gate review
            </p>
          </div>
          <Link
            to="/admin/approvals/pending"
            className="inline-flex items-center px-4 py-2 rounded-xl text-xs font-bold transition-all self-start sm:self-auto shadow-2xs cursor-pointer hover:bg-[#EAF5FF]"
            style={{ color: '#0878C9', border: '1px solid #C5DFF5' }}
          >
            <span>Review Full Queue ({m.pendingApprovals || 0})</span>
            <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          {(() => {
            const pendingQueue = (data?.urgentPending && data.urgentPending.length > 0)
              ? data.urgentPending
              : (data?.recentPendingApprovals || []);

            return (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b font-bold uppercase text-xs tracking-wider" style={{ background: '#EDF4FC', color: '#17365D', borderColor: '#DCE7F3' }}>
                    <th className="py-4 px-5 whitespace-nowrap">ERN Docket</th>
                    <th className="py-4 px-5 min-w-[210px]">Client / Buyer Entity</th>
                    <th className="py-4 px-5 min-w-[230px]">Substation Project Scope</th>
                    <th className="py-4 px-5 whitespace-nowrap">Estimated Value</th>
                    <th className="py-4 px-5 whitespace-nowrap">Sales Officer</th>
                    <th className="py-4 px-5 text-right whitespace-nowrap">Gate Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {pendingQueue.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-sm" style={{ color: '#8495AB' }}>
                        No enquiries pending administrative clearance. All gates clear!
                      </td>
                    </tr>
                  ) : (
                    pendingQueue.map((enq) => (
                      <tr
                        key={enq._id}
                        className="hover:bg-[#F3F8FE] transition-colors duration-150 group cursor-pointer"
                      >
                        <td className="py-4 px-5 font-mono font-black text-sm" style={{ color: '#0878C9' }}>
                          <Link to={`/enquiries/${enq._id}`} className="hover:underline">
                            {enq.ern}
                          </Link>
                        </td>
                        <td className="py-4 px-5">
                          <div className="font-bold text-slate-900 text-sm">
                            {enq.clientId?.companyName || 'Not Specified'}
                          </div>
                          <div className="text-xs font-medium mt-0.5 flex items-center space-x-1.5" style={{ color: '#526783' }}>
                            <span>{enq.clientId?.clientLocation || '-'}</span>
                            {(enq.customerType || enq.clientId?.customerType) && (
                              <>
                                <span className="text-slate-300">•</span>
                                <span className="font-semibold" style={{ color: '#0878C9' }}>
                                  {enq.customerType || enq.clientId?.customerType}
                                </span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="py-4 px-5 max-w-xs">
                          <div className="font-extrabold text-slate-800 text-sm truncate">
                            {enq.project?.projectName || 'Project Not Named'}
                          </div>
                          <div className="text-xs truncate mt-0.5" style={{ color: '#8495AB' }}>
                            {enq.project?.projectScope || enq.project?.projectLocation || 'HT/LT Engineering Supply'}
                          </div>
                        </td>
                        <td className="py-4 px-5 font-mono font-black text-base whitespace-nowrap" style={{ color: '#102B50' }}>
                          <span className="inline-block whitespace-nowrap">
                            ₹ {Number(enq.expectedProjectValue || enq.commercialPricing?.totalAmount || enq.offeringHistory?.[0]?.totalAmount || 0).toLocaleString('en-IN')}
                          </span>
                        </td>
                        <td className="py-4 px-5 text-xs font-semibold whitespace-nowrap" style={{ color: '#526783' }}>
                          {enq.assignedSalesEngineer?.name || enq.salesPersonId?.name || 'Sales Officer'}
                        </td>
                        <td className="py-4 px-5 text-right whitespace-nowrap">
                          <Link
                            to={`/enquiries/${enq._id}`}
                            className="inline-flex items-center px-4 py-2 rounded-xl text-xs font-bold btn-accent text-white shadow-md transition-all duration-200"
                          >
                            <span>Review &amp; Clear Gate</span>
                            <ArrowRight className="w-3.5 h-3.5 ml-1" />
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            );
          })()}
        </div>
      </div>
        </>
      )}
    </div>
  );
};
