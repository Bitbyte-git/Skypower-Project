import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { getPriorityForCustomerType, getPriorityBadgeStyle } from '../../constants/customerPriority';
import {
  Compass,
  Search,
  RefreshCw,
  ChevronRight
} from 'lucide-react';

export const OrderTrackingView = () => {
  const { user } = useAuth();
  const hideCommercialAndClient =
    user?.role === 'STOCK_ADMIN' ||
    user?.role === 'MANUFACTURING' ||
    user?.role === 'PO_TEAM' ||
    user?.role === 'DESIGN_ENGINEER';
  const hideCommercialAmounts =
    user?.role === 'STOCK_ADMIN' ||
    user?.role === 'MANUFACTURING' ||
    user?.role === 'DESIGN_ENGINEER' ||
    user?.role === 'INSTALLATION' ||
    user?.role === 'DELIVERY' ||
    user?.role === 'QUALITY_TESTING';

  const [workflows, setWorkflows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchData = async () => {
    try {
      setLoading(true);
      const wfRes = await api.get('/project-workflows').catch(() => ({ success: false, workflows: [] }));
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

  const filteredOrders = workflows.filter((w) => {
    if (!q) return true;
    const enq = w.enquiryId || {};
    return (
      w.projectTrackingId?.toLowerCase().includes(q) ||
      w.jobId?.toLowerCase().includes(q) ||
      enq.jobId?.toLowerCase().includes(q) ||
      w.currentDepartmentCode?.toLowerCase().includes(q) ||
      w.overallStatus?.toLowerCase().includes(q) ||
      enq.ern?.toLowerCase().includes(q) ||
      enq.project?.projectName?.toLowerCase().includes(q) ||
      (!hideCommercialAndClient && enq.clientId?.companyName?.toLowerCase().includes(q))
    );
  });

  const DEPT_NAMES = {
    1: 'Sales & Marketing',
    2: 'PO Team',
    3: 'Execution Dept',
    4: 'Drawing Engineer',
    5: 'PO Material List & Execution',
    6: 'Assembly Dept',
    7: 'Quality & Testing',
    8: 'Sales QC Handover',
    9: 'Installation',
    10: 'Services & Completed'
  };

  return (
    <div className="space-y-6 pb-20">
      {/* 1. Simple Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Order Tracking
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track live order progress across all departments.
          </p>
        </div>

        <div className="flex items-center space-x-2 shrink-0">
          <span className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">
            Total: {workflows.length}
          </span>
          <button
            type="button"
            onClick={fetchData}
            className="p-2 border border-slate-200 hover:bg-slate-50 rounded-xl text-slate-600 shadow-2xs cursor-pointer"
            title="Refresh Tracking Data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. Search Bar */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200/90 shadow-xs w-full md:max-w-md">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by PRJ ID, ERN, Project, Stage..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-medium"
          />
        </div>
      </div>

      {/* 3. Order Tracking Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          <div className="col-span-2 py-16 text-center text-slate-400">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            Loading order tracking...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="col-span-2 py-16 text-center text-slate-400 bg-white rounded-2xl border border-slate-200 space-y-2">
            <Compass className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="font-bold text-slate-700">
              {searchQuery.trim()
                ? `No orders found matching "${searchQuery}".`
                : 'No orders in tracking yet.'}
            </p>
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-blue-600 underline font-semibold cursor-pointer"
              >
                Clear Search Filter
              </button>
            )}
          </div>
        ) : (
          filteredOrders.map((w) => {
            const enq = w.enquiryId || {};
            const seq = w.currentDepartmentSequence || 1;
            const isCompleted = w.overallStatus === 'Completed' || seq >= 10;
            const isReturned = w.overallStatus?.includes('Returned');
            const pct = isCompleted ? 100 : (w.completionPercentage || Math.round((seq / 10) * 100));

            return (
              <div
                key={w._id}
                className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md transition-shadow space-y-4 overflow-hidden"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      {(w.jobId || enq.jobId) && (
                        <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-slate-900 text-white whitespace-nowrap">
                          {w.jobId || enq.jobId}
                        </span>
                      )}
                      <span className="font-mono text-base font-black text-[#0878C9] whitespace-nowrap">
                        {w.projectTrackingId}
                      </span>
                      {enq.ern && (
                        <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded whitespace-nowrap">
                          {enq.ern}
                        </span>
                      )}
                      {(enq.customerType || enq.clientId?.customerType) && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${getPriorityBadgeStyle(getPriorityForCustomerType(enq.customerType || enq.clientId?.customerType, enq.projectPriority ?? enq.clientId?.projectPriority))}`}>
                          Priority: {getPriorityForCustomerType(enq.customerType || enq.clientId?.customerType, enq.projectPriority ?? enq.clientId?.projectPriority)}%
                        </span>
                      )}
                    </div>

                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 whitespace-nowrap ${isCompleted
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : isReturned
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : w.currentDepartmentCode === 'EXECUTION'
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                      }`}>
                      {isCompleted
                        ? 'Completed (100%)'
                        : w.currentDepartmentCode === 'EXECUTION'
                          ? `Execution Dept • ${w.executionDetails?.status || 'Pending Execution'}`
                          : `Stage ${seq}/10 • ${DEPT_NAMES[seq] || w.currentDepartmentCode}`}
                    </span>
                  </div>

                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      {hideCommercialAndClient ? 'Protected Client Identity' : (enq.clientId?.companyName || 'Client Entity')}
                    </span>
                    <span className="text-xs text-slate-500 block">
                      Project: {enq.project?.projectName || 'Switchgear Engineering Project'}
                    </span>
                  </div>
                </div>

                {/* Live 10-Stage Progress Bar */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex justify-between text-[10px] font-bold text-slate-500">
                    <span>
                      Current:{' '}
                      {w.currentDepartmentCode === 'EXECUTION'
                        ? 'Execution Department'
                        : DEPT_NAMES[seq] || w.currentDepartmentCode}
                    </span>
                    <span>{pct}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${isCompleted ? 'bg-emerald-500' : isReturned ? 'bg-rose-500' : 'bg-blue-600'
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
    </div>
  );
};
