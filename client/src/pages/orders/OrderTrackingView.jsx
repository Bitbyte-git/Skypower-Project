import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/StatusBadge';
import {
  Compass,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  PauseCircle,
  Truck,
  Layers,
  ArrowRight,
  ExternalLink,
  RefreshCw,
  Building2,
  Calendar,
  FileText,
  FileSpreadsheet,
  ArrowUpRight,
  Info,
  Check,
  ChevronRight,
  Filter
} from 'lucide-react';

export const OrderTrackingView = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isPOTeam = ['PO_TEAM', 'STOCK_ADMIN', 'DESIGN_ENGINEER', 'MANUFACTURING'].includes(user?.role);
  const hideCommercialAndClient =
    user?.role === 'STOCK_ADMIN' ||
    user?.role === 'MANUFACTURING' ||
    user?.role === 'PO_TEAM' ||
    user?.role === 'DESIGN_ENGINEER';
  const hideCommercialAmounts =
    hideCommercialAndClient ||
    user?.role === 'INSTALLATION' ||
    user?.role === 'DELIVERY' ||
    user?.role === 'QUALITY_TESTING';
  const [orders, setOrders] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('orders'); // 'orders' | 'enquiries'

  const fetchData = async () => {
    try {
      setLoading(true);
      const [ordersRes, wfRes] = await Promise.all([
        api.get('/orders').catch(() => ({ success: false, orders: [] })),
        api.get('/project-workflows').catch(() => ({ success: false, workflows: [] }))
      ]);

      if (ordersRes.success) {
        setOrders(ordersRes.orders || []);
      }
      if (wfRes.success) {
        setWorkflows(wfRes.workflows || []);
      }
    } catch (err) {
      console.error('Failed to fetch tracking data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const q = searchQuery.toLowerCase().trim();

  // Filter Sales Orders (checks orderNumber, PO, ERN, Quotation, Client, Project)
  const filteredOrders = orders.filter((o) => {
    if (!q) return true;
    return (
      o.orderNumber?.toLowerCase().includes(q) ||
      o.customerPO?.poNumber?.toLowerCase().includes(q) ||
      o.ern?.toLowerCase().includes(q) ||
      o.quotationNumber?.toLowerCase().includes(q) ||
      o.clientName?.toLowerCase().includes(q) ||
      o.projectTitle?.toLowerCase().includes(q) ||
      o.endUser?.toLowerCase().includes(q) ||
      o.customerCode?.toLowerCase().includes(q)
    );
  });

  // Filter 10-Dept Workflow Pipeline (checks PRJ ID, ERN, Project, Client, Stage, Status)
  const filteredEnquiries = workflows.filter((w) => {
    if (!q) return true;
    const enq = w.enquiryId || {};
    return (
      w.projectTrackingId?.toLowerCase().includes(q) ||
      w.currentDepartmentCode?.toLowerCase().includes(q) ||
      w.overallStatus?.toLowerCase().includes(q) ||
      enq.ern?.toLowerCase().includes(q) ||
      enq.project?.projectName?.toLowerCase().includes(q) ||
      enq.clientId?.companyName?.toLowerCase().includes(q)
    );
  });

  const DEPT_NAMES = {
    1: 'Sales & Marketing',
    2: 'PO Team',
    3: 'Advance Payment',
    4: 'Engineering Drawing',
    5: 'Stock Admin',
    6: 'Manufacturing',
    7: 'Quality & Testing',
    8: 'Dispatch & Delivery',
    9: 'Installation & AMC',
    10: 'Completed'
  };

  const getStagePill = (order) => {
    const wf = order.workflow;
    if (order.status === 'On Hold' || wf?.overallStatus?.includes('Returned')) {
      return { label: wf?.overallStatus || 'Order Execution On Hold', color: 'bg-rose-50 text-rose-700 border-rose-200' };
    }
    if (wf?.overallStatus === 'Completed' || order.status === 'Completed' || (wf?.currentDepartmentSequence || 0) >= 10) {
      return { label: '100% Completed & Handed Over', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    }
    if (wf?.currentDepartmentSequence) {
      const seq = wf.currentDepartmentSequence;
      return {
        label: `Stage ${seq}/10 • ${DEPT_NAMES[seq] || wf.currentDepartmentCode}`,
        color: seq >= 6 ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-sky-50 text-sky-700 border-sky-200'
      };
    }
    if (order.status === 'Order Confirmed') {
      return { label: 'Manufacturing & Engineering Active', color: 'bg-blue-50 text-blue-700 border-blue-200' };
    }
    if (order.status === 'Verified') {
      return { label: 'Technical Clearance Complete', color: 'bg-sky-50 text-sky-700 border-sky-200' };
    }
    return { label: 'PO Review & Verification', color: 'bg-amber-50 text-amber-700 border-amber-200' };
  };

  const getEnquiryStepInfo = (enq) => {
    const isApproved = enq.approvalStatus === 'Approved';
    const isReturned = enq.approvalStatus === 'Returned for Correction' || enq.approvalStatus === 'Returned for Sales & Marketing Review';
    const isPending = enq.approvalStatus === 'Pending Approval' || enq.approvalStatus === 'Submitted for Approval' || enq.approvalStatus === 'Submitted to Admin';

    if (isApproved) {
      return {
        stepNumber: 3,
        stepName: 'Stage 3: Approved / Ready for Commercial Offer',
        badge: 'bg-emerald-50 text-emerald-800 border-emerald-300',
        desc: 'Requisition cleared administrative approval. Commercial quotation can now be issued or PO converted.'
      };
    }
    if (isReturned) {
      return {
        stepNumber: 1,
        stepName: 'Returned for Specification Rework',
        badge: 'bg-orange-50 text-[#EE6F2D] border-orange-300',
        desc: 'Returned by engineering or admin. Requisition requires specification updates before resubmission.'
      };
    }
    if (isPending) {
      return {
        stepNumber: 2,
        stepName: 'Stage 2: Pending Admin Approval Gate',
        badge: 'bg-amber-50 text-amber-800 border-amber-300',
        desc: 'Awaiting executive admin clearance review before commercial quotation or purchase order confirmation.'
      };
    }
    return {
      stepNumber: 1,
      stepName: 'Stage 1: Requisition in Preparation (Draft)',
      badge: 'bg-slate-50 text-slate-700 border-slate-300',
      desc: 'Enquiry requisition currently being drafted by Sales & Commercial Engineering.'
    };
  };

  return (
    <div className="space-y-6 pb-20">
      {/* 1. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold text-slate-400">Order Management</span>
            <span className="text-xs text-slate-300">•</span>
            <span className="text-xs font-semibold text-blue-600">Lifecycle Tracking</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
            Order Lifecycle & Execution Tracking
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitor end-to-end switchgear progress from initial enquiry, admin clearance, customer PO verification to manufacturing and dispatch.
          </p>
        </div>

        <div className="flex items-center space-x-2 shrink-0">
          <button
            type="button"
            onClick={fetchData}
            className="p-2 border border-slate-200 hover:bg-slate-50 rounded-xl text-slate-600 shadow-2xs cursor-pointer"
            title="Refresh Tracking Data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <Link
            to="/orders/dashboard"
            className="px-4 py-2 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
          >
            Order Dashboard
          </Link>
        </div>
      </div>

      {/* 2. Search & Lifecycle Category Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Navigation Tabs between Confirmed Orders and Enquiry Pipeline */}
        <div className="flex items-center bg-white p-1 rounded-2xl border border-slate-200/90 shadow-2xs text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center space-x-2 ${
              activeTab === 'orders'
                ? 'bg-[#102B50] text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Customer Sales Orders</span>
            <span className={`px-2 py-0.2 rounded-full text-[11px] font-mono ${activeTab === 'orders' ? 'bg-blue-800 text-white' : 'bg-slate-100 text-slate-600'}`}>
              {orders.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('enquiries')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center space-x-2 ${
              activeTab === 'enquiries'
                ? 'bg-[#0878C9] text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Enquiries & Requisitions Pipeline</span>
            <span className={`px-2 py-0.2 rounded-full text-[11px] font-mono ${activeTab === 'enquiries' ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-600'}`}>
              {enquiries.length}
            </span>
          </button>
        </div>

        {/* Global Search across Orders, POs, ERNs, Clients, and Projects */}
        <div className="bg-white p-2 rounded-2xl border border-slate-200/90 shadow-xs w-full md:max-w-md">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by ERN (e.g. ERN-2026-0008), Order, PO, Project..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-medium"
            />
          </div>
        </div>
      </div>

      {/* 3. Helpful Smart Bridge: If user searched ERN while on 'orders' tab and no sales order exists yet */}
      {searchQuery.trim() !== '' && activeTab === 'orders' && filteredOrders.length === 0 && filteredEnquiries.length > 0 && (
        <div className="bg-amber-50/80 border-2 border-amber-300 rounded-2xl p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between pb-2 border-b border-amber-200">
            <div className="flex items-center space-x-2">
              <Clock className="w-5 h-5 text-amber-600" />
              <h3 className="text-sm font-black text-amber-900 uppercase tracking-wide">
                Requisition in Pipeline Found ({filteredEnquiries.length})
              </h3>
            </div>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-900 border border-amber-300">
              Not Yet Converted to Customer Order
            </span>
          </div>

          <p className="text-xs text-amber-800 leading-relaxed">
            You searched for <strong>"{searchQuery}"</strong>. This record is currently an <strong>Enquiry Requisition</strong> in the Sales & Approval pipeline. It will enter the Customer Order Execution tracking once administrative approval is granted and the customer purchase order is confirmed.
          </p>

          <div className="space-y-2 pt-1">
            {filteredEnquiries.map((enq) => {
              const step = getEnquiryStepInfo(enq);
              return (
                <div
                  key={enq._id}
                  className="bg-white rounded-xl p-4 border border-amber-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2 flex-wrap">
                      <span className="font-mono text-sm font-black text-[#0878C9]">
                        {enq.ern}
                      </span>
                      {!hideCommercialAndClient && (
                        <>
                          <span className="text-xs text-slate-400">•</span>
                          <span className="font-bold text-slate-900 text-xs">
                            {enq.clientId?.companyName || enq.clientName || 'Client'}
                          </span>
                        </>
                      )}
                      <span className={`text-[11px] font-bold px-2 py-0.2 rounded-full border ${step.badge}`}>
                        {enq.approvalStatus || 'Draft'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600">
                      Project: <strong className="text-slate-800">{enq.project?.projectName || 'Switchboard Project'}</strong>
                      {!hideCommercialAmounts && enq.expectedProjectValue ? ` • Est. Value: ₹${Number(enq.expectedProjectValue).toLocaleString('en-IN')}` : ''}
                    </p>

                    <p className="text-[11px] text-amber-700 italic">
                      {step.desc}
                    </p>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    <Link
                      to={`/projects/tracking/${enq.ern}`}
                      className="px-3.5 py-2 bg-[#0878C9] hover:bg-[#065b99] text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center space-x-1"
                    >
                      <span>Track Project Timeline</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>

                    <Link
                      to={`/enquiries/${enq._id}`}
                      className="px-3.5 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition-colors"
                    >
                      View Docket
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. TAB 1: CONFIRMED CUSTOMER SALES ORDERS */}
      {activeTab === 'orders' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {loading ? (
            <div className="col-span-2 py-16 text-center text-slate-400">
              <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              Loading order tracking data...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="col-span-2 py-16 text-center text-slate-400 bg-white rounded-2xl border border-slate-200 space-y-3">
              <Compass className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="font-bold text-slate-700">No customer sales orders found matching "{searchQuery}".</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Customer Sales Orders are generated once an accepted commercial quotation is converted with a valid purchase order.
              </p>
              {filteredEnquiries.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('enquiries')}
                  className="px-4 py-2 bg-[#EAF5FF] text-[#0878C9] border border-[#C5DFF5] hover:bg-[#D5EBFD] rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  View in Enquiries Pipeline ({filteredEnquiries.length} Found) →
                </button>
              )}
            </div>
          ) : (
            filteredOrders.map((order) => {
              const stage = getStagePill(order);
              const po = order.customerPO || {};

              return (
                <div
                  key={order._id}
                  onClick={() => navigate(`/orders/${order._id}`)}
                  className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md transition-shadow cursor-pointer space-y-4"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-base font-black text-blue-700">
                          {order.orderNumber}
                        </span>
                        {order.ern && (
                          <span className="text-[11px] font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.2 rounded">
                            {order.ern}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold text-slate-900 block mt-0.5">
                        {isPOTeam ? (order.customerCode || 'Protected Client ID') : order.clientName}
                      </span>
                      <span className="text-xs text-slate-500 block">
                        Project: {order.projectTitle}
                      </span>
                    </div>

                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${stage.color}`}>
                      {stage.label}
                    </span>
                  </div>

                  {/* Progress Indicators (Live 10-Dept Workflow Sync) */}
                  {(() => {
                    const wf = order.workflow || workflows.find((w) => w.enquiryId?.ern === order.ern);
                    const seq = wf?.currentDepartmentSequence || 1;
                    const isDone = wf?.overallStatus === 'Completed' || order.status === 'Completed';
                    return (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex justify-between text-[11px] font-bold text-slate-500">
                          <span>Sales / PO</span>
                          <span>Advance &amp; Eng</span>
                          <span>Stock / Mfg / QC</span>
                          <span>Dispatch &amp; Site</span>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 h-2">
                          <div className={`rounded-full ${seq >= 2 || isDone ? 'bg-emerald-500' : 'bg-blue-500'}`} />
                          <div className={`rounded-full ${seq >= 5 || isDone ? 'bg-emerald-500' : seq >= 3 ? 'bg-blue-500 animate-pulse' : 'bg-slate-200'}`} />
                          <div className={`rounded-full ${seq >= 8 || isDone ? 'bg-emerald-500' : seq >= 5 ? 'bg-blue-500 animate-pulse' : 'bg-slate-200'}`} />
                          <div className={`rounded-full ${isDone || seq >= 10 ? 'bg-emerald-500' : seq >= 8 ? 'bg-blue-500 animate-pulse' : 'bg-slate-200'}`} />
                        </div>
                      </div>
                    );
                  })()}

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      PO: <strong className="font-mono text-slate-800">{po.poNumber || '—'}</strong>
                    </span>
                    <div className="flex items-center space-x-3">
                      <span>
                        Delivery:{' '}
                        <strong className="text-slate-800">
                          {order.deliveryCommitment?.expectedDeliveryDate
                            ? new Date(order.deliveryCommitment.expectedDeliveryDate).toLocaleDateString('en-IN')
                            : po.expectedDeliveryDate
                            ? new Date(po.expectedDeliveryDate).toLocaleDateString('en-IN')
                            : 'TBD'}
                        </strong>
                      </span>
                      {(order.workflow?.projectTrackingId || order.ern) && (
                        <Link
                          to={`/projects/tracking/${order.workflow?.projectTrackingId || order.ern}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] border border-blue-200"
                        >
                          <span>10-Dept Track</span>
                          <ChevronRight className="w-3 h-3 ml-0.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 5. TAB 2: ENQUIRIES & REQUISITION PIPELINE TRACKING */}
      {activeTab === 'enquiries' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {loading ? (
            <div className="col-span-2 py-16 text-center text-slate-400">
              <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              Loading enquiries pipeline data...
            </div>
          ) : filteredEnquiries.length === 0 ? (
            <div className="col-span-2 py-16 text-center text-slate-400 bg-white rounded-2xl border border-slate-200 space-y-2">
              <Compass className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="font-bold text-slate-700">No enquiries found matching "{searchQuery}".</p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-blue-600 underline font-semibold cursor-pointer"
              >
                Clear Search Filter
              </button>
            </div>
          ) : (
            filteredEnquiries.map((w) => {
              const enq = w.enquiryId || {};
              const seq = w.currentDepartmentSequence || 1;
              const isCompleted = w.overallStatus === 'Completed' || seq >= 10;
              const isReturned = w.overallStatus?.includes('Returned');
              const pct = isCompleted ? 100 : (w.completionPercentage || Math.round((seq / 10) * 100));

              return (
                <div
                  key={w._id}
                  className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md transition-shadow space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-base font-black text-[#0878C9]">
                          {w.projectTrackingId}
                        </span>
                        {enq.ern && (
                          <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            {enq.ern}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold text-slate-900 block mt-0.5">
                        {hideCommercialAndClient ? 'Protected Client Identity' : (enq.clientId?.companyName || 'Client Entity')}
                      </span>
                      <span className="text-xs text-slate-500 block">
                        Project: {enq.project?.projectName || 'Switchgear Engineering Project'}
                      </span>
                    </div>

                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 ${
                      isCompleted
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : isReturned
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200'
                    }`}>
                      {isCompleted ? 'Completed (100%)' : `Stage ${seq}/10 • ${DEPT_NAMES[seq] || w.currentDepartmentCode}`}
                    </span>
                  </div>

                  {/* 10-Stage Live Progress Bar */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex justify-between text-[10px] font-bold text-slate-500">
                      <span>Current: {DEPT_NAMES[seq] || w.currentDepartmentCode}</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isCompleted ? 'bg-emerald-500' : isReturned ? 'bg-rose-500' : 'bg-blue-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    {!hideCommercialAmounts ? (
                      <span className="font-mono font-bold text-slate-800">
                        ₹{Number(enq.expectedProjectValue || 0).toLocaleString('en-IN')}
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-400">Protected Technical View</span>
                    )}

                    <div className="flex items-center space-x-2">
                      <Link
                        to={`/projects/tracking/${w.projectTrackingId}`}
                        className="inline-flex items-center px-3 py-1.5 bg-[#0878C9] hover:bg-[#065b99] text-white text-xs font-bold rounded-xl shadow-xs transition-colors"
                      >
                        <span>Track Timeline</span>
                        <ChevronRight className="w-3 h-3 ml-0.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
