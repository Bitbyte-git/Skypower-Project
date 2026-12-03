import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api, { getFileUrl } from '../../api/client';
import { ENDPOINTS } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { ActionKpiCard } from '../../components/ActionKpiCard';
import {
  Truck,
  Search,
  RefreshCw,
  CheckCircle2,
  Compass,
  PackageCheck,
  Download
} from 'lucide-react';

const DISPATCH_BADGE = {
  'Ready for Dispatch': 'bg-amber-50 text-amber-700 border-amber-200',
  'Packing & Loading': 'bg-blue-50 text-blue-700 border-blue-200',
  'In Transit': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

export const DeliveryDashboard = () => {
  const { isAdmin, isManager, isDelivery } = useAuth();
  const canEdit = isDelivery || isAdmin || isManager;

  const [dispatches, setDispatches] = useState([]);
  const [stats, setStats] = useState({ total: 0, ready: 0, packing: 0, inTransit: 0, delivered: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [forms, setForms] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchDispatches = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(ENDPOINTS.DELIVERY.DISPATCHES, {
        params: { status: statusFilter, search }
      });
      const list = res?.dispatches || [];
      setDispatches(list);
      if (res?.stats) setStats(res.stats);

      const f = {};
      list.forEach((d) => {
        f[d._id] = {
          status: d.status || 'Ready for Dispatch',
          transporterName: d.transporterName || '',
          vehicleNumber: d.vehicleNumber || '',
          lrDocketNumber: d.lrDocketNumber || '',
          deliveryRemarks: d.deliveryRemarks || ''
        };
      });
      setForms(f);
    } catch (err) {
      console.error('Failed to load dispatches:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchDispatches();
  }, [fetchDispatches]);

  const handleSave = async (id, overrideStatus = null) => {
    try {
      setSavingId(id);
      const payload = {
        ...(forms[id] || {}),
        ...(overrideStatus ? { status: overrideStatus } : {})
      };
      const res = await api.put(ENDPOINTS.DELIVERY.UPDATE_DISPATCH(id), payload);
      showToast(res?.message || 'Dispatch updated.');
      fetchDispatches();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update dispatch.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              08. Dispatch &amp; Delivery
            </h1>
            <p className="text-xs font-medium text-slate-500 mt-0.5">
              Receive QC-passed panels from 07. Quality &amp; Testing, manage packing, transit &amp; confirm site delivery
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchDispatches}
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

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <ActionKpiCard
          title="Total Dispatches"
          count={stats.total}
          subtitle="All dispatches"
          actionHint="Show all dispatches"
          tone="slate"
          active={statusFilter === 'ALL'}
          onClick={() => setStatusFilter('ALL')}
        />
        <ActionKpiCard
          title="Ready"
          count={stats.ready}
          subtitle="Ready for dispatch"
          actionHint="Assign vehicle & start packing"
          needsAction
          tone="amber"
          active={statusFilter === 'Ready for Dispatch'}
          onClick={() => setStatusFilter('Ready for Dispatch')}
        />
        <ActionKpiCard
          title="Packing"
          count={stats.packing}
          subtitle="Packing & Loading"
          actionHint="Mark In Transit when loaded"
          needsAction
          tone="blue"
          active={statusFilter === 'Packing & Loading'}
          onClick={() => setStatusFilter('Packing & Loading')}
        />
        <ActionKpiCard
          title="In Transit"
          count={stats.inTransit}
          subtitle="On the way"
          actionHint="Confirm Delivered on arrival"
          needsAction
          tone="indigo"
          active={statusFilter === 'In Transit'}
          onClick={() => setStatusFilter('In Transit')}
        />
        <ActionKpiCard
          title="Delivered"
          count={stats.delivered}
          subtitle="Handed to Stage 9"
          actionHint="View completed deliveries"
          tone="emerald"
          active={statusFilter === 'Delivered'}
          onClick={() => setStatusFilter('Delivered')}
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
            placeholder="Search by Dispatch Number (DEL-2026-...) or Project ID (PRJ-2026-...)..."
            className="w-full pl-10 pr-4 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl"
        >
          <option value="ALL">All Statuses</option>
          <option value="Ready for Dispatch">Ready for Dispatch</option>
          <option value="Packing & Loading">Packing &amp; Loading</option>
          <option value="In Transit">In Transit</option>
          <option value="Delivered">Delivered</option>
        </select>
      </div>

      {/* Dispatch List */}
      {loading && dispatches.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-sm font-semibold text-slate-500">
          Loading dispatches...
        </div>
      ) : dispatches.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <Truck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700">No Projects Released from Quality &amp; Testing Yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Projects appear here automatically once 07. Quality &amp; Testing passes and releases them.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {dispatches.map((d) => {
            const f = forms[d._id] || {
              status: d.status,
              transporterName: '',
              vehicleNumber: '',
              lrDocketNumber: '',
              deliveryRemarks: ''
            };
            const projectTitle = d.enquiryId?.project?.projectName || d.enquiryId?.project?.title || 'Switchgear Panel Project';
            const client = d.enquiryId?.clientId || {};
            const isDelivered = d.status === 'Delivered';

            return (
              <div key={d._id} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-slate-900 text-white">
                        {d.dispatchNumber}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        {d.projectTrackingId}
                      </span>
                      {d.qualityInspectionId?.qcNumber && (
                        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-50 text-teal-700 border border-teal-200">
                          {d.qualityInspectionId.qcNumber}
                        </span>
                      )}
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${DISPATCH_BADGE[d.status] || 'bg-slate-100'}`}>
                        {d.status}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {projectTitle} {client.companyName ? `• Client: ${client.companyName}` : ''}
                    </div>
                    {client.siteAddress && (
                      <div className="text-xs text-slate-500">
                        Site Address: <strong>{client.siteAddress}</strong>
                      </div>
                    )}
                    <div className="text-xs text-emerald-800 bg-emerald-50/70 border border-emerald-200 rounded-lg px-3 py-2 space-y-1">
                      <div>
                        <strong>Full Payment Cleared by Accountant ({d.fullPaymentCollectedBy || 'Accountant'}):</strong>{' '}
                        &ldquo;{d.accountantMessage || 'Complete payment collected. Proceed with dispatch.'}&rdquo;
                      </div>
                      {d.qcReleaseMessage && (
                        <div className="text-teal-700">
                          QC Note: &ldquo;{d.qcReleaseMessage}&rdquo;
                        </div>
                      )}
                      {d.updatedByName && (
                        <div className="text-blue-700 font-semibold pt-0.5">
                          ✓ Synced &amp; Visible to Admin • Last updated by {d.updatedByName} ({d.updatedAt ? new Date(d.updatedAt).toLocaleString('en-IN') : ''})
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto shrink-0">
                    {d.deliveryPdfUrl && (
                      <a
                        href={getFileUrl(d.deliveryPdfUrl)}
                        download={d.deliveryPdfName || 'Client_Address_Product.pdf'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
                        title={d.deliveryPdfName || 'Download Delivery PDF'}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Address &amp; Product PDF</span>
                      </a>
                    )}
                    <Link
                      to={`/projects/tracking/${d.projectTrackingId}`}
                      className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>Track Project</span>
                    </Link>
                  </div>
                </div>

                {/* Logistics & Delivery Controls */}
                <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
                  <select
                    disabled={!canEdit || isDelivered}
                    value={f.status}
                    onChange={(e) => setForms((prev) => ({ ...prev, [d._id]: { ...f, status: e.target.value } }))}
                    className="px-3 py-2 font-bold bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-60"
                  >
                    <option value="Ready for Dispatch">Ready for Dispatch</option>
                    <option value="Packing & Loading">Packing &amp; Loading</option>
                    <option value="In Transit">In Transit</option>
                    <option value="Delivered">Delivered</option>
                  </select>
                  <input
                    type="text"
                    disabled={!canEdit || isDelivered}
                    value={f.transporterName}
                    onChange={(e) => setForms((prev) => ({ ...prev, [d._id]: { ...f, transporterName: e.target.value } }))}
                    placeholder="Transporter Name..."
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-60"
                  />
                  <input
                    type="text"
                    disabled={!canEdit || isDelivered}
                    value={f.vehicleNumber}
                    onChange={(e) => setForms((prev) => ({ ...prev, [d._id]: { ...f, vehicleNumber: e.target.value } }))}
                    placeholder="Vehicle No (e.g. TN-30-...)"
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-60"
                  />
                  <input
                    type="text"
                    disabled={!canEdit || isDelivered}
                    value={f.lrDocketNumber}
                    onChange={(e) => setForms((prev) => ({ ...prev, [d._id]: { ...f, lrDocketNumber: e.target.value } }))}
                    placeholder="LR / Docket No..."
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-60"
                  />
                  <input
                    type="text"
                    disabled={!canEdit || isDelivered}
                    value={f.deliveryRemarks}
                    onChange={(e) => setForms((prev) => ({ ...prev, [d._id]: { ...f, deliveryRemarks: e.target.value } }))}
                    placeholder="Delivery remarks..."
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-60"
                  />
                </div>

                {canEdit && !isDelivered && (
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingId === d._id}
                      onClick={() => handleSave(d._id)}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
                    >
                      {savingId === d._id ? 'Saving...' : 'Update Dispatch'}
                    </button>
                    <button
                      type="button"
                      disabled={savingId === d._id}
                      onClick={() => handleSave(d._id, 'Delivered')}
                      className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                    >
                      <PackageCheck className="w-4 h-4" />
                      <span>Confirm Delivered &amp; Move to Next Stage →</span>
                    </button>
                  </div>
                )}

                {isDelivered && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                    ✓ Delivered on {d.deliveredAt ? new Date(d.deliveredAt).toLocaleString() : '—'} • Handed over to Stage 9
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
