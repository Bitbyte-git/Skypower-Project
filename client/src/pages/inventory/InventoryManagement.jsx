import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import {
  Boxes,
  Package,
  Plus,
  Upload,
  Download,
  Search,
  ChevronDown,
  List,
  LayoutGrid,
  Eye,
  Edit2,
  Trash2,
  AlertTriangle,
  XCircle,
  Layers,
  CheckCircle2,
  X,
  ExternalLink,
  MapPin,
  RefreshCw,
  FileSpreadsheet,
  Send
} from 'lucide-react';

const CATEGORIES_LIST = [
  'All Categories',
  'Switchgear & VCB / ACB',
  'Panel',
  'Circuit Breaker',
  'Contactor',
  'MCCB',
  'Cable',
  'CT & PT Coils',
  'Protection & Aux Relays',
  'Copper & Aluminum Busbars',
  'Meters & Multi-Function Instruments',
  'Fabrication & Enclosures',
  'Hardware, Wires & Terminals',
  'General Consumables & Spares'
];

export const InventoryManagement = () => {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();

  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [selectedStatus, setSelectedStatus] = useState('All Stock Status');
  const [viewMode, setViewMode] = useState('GRID'); // 'GRID' | 'LIST'

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 12;

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [isAddStockModalOpen, setIsAddStockModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [previewImageItem, setPreviewImageItem] = useState(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [activeWorkflows, setActiveWorkflows] = useState([]);
  const [projectTransactions, setProjectTransactions] = useState([]);
  const [issueForm, setIssueForm] = useState({
    projectTrackingId: searchParams.get('project') || '',
    departmentStage: 'Assembly Dept',
    quantity: 1,
    remarks: '',
    submitting: false,
    error: ''
  });
  const [addStockForm, setAddStockForm] = useState({
    quantity: 1,
    supplier: '',
    referenceNumber: '',
    remarks: '',
    submitting: false,
    error: ''
  });

  // Form State
  const [formData, setFormData] = useState({
    itemCode: '',
    itemName: '',
    category: 'Circuit Breaker',
    specification: '',
    brand: 'Schneider Electric',
    uom: 'Nos',
    currentStock: 100,
    minReorderLevel: 20,
    unitCost: 450,
    rackLocation: 'Bay 1 - Rack A1',
    imageUrl: '/products/mcb.svg',
    supplier: 'Schneider Electric India',
    notes: '',
    submitting: false,
    error: ''
  });

  useEffect(() => {
    fetchData();
  }, [selectedCategory, selectedStatus]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const qParams = new URLSearchParams();
      if (selectedCategory !== 'All Categories') qParams.append('category', selectedCategory);
      if (selectedStatus !== 'All Stock Status') {
        const statusMap = {
          'In Stock': 'IN_STOCK',
          'Low Stock': 'LOW_STOCK',
          'Out of Stock': 'OUT_OF_STOCK'
        };
        qParams.append('status', statusMap[selectedStatus] || selectedStatus);
      }
      if (searchQuery.trim()) qParams.append('search', searchQuery.trim());

      const [itemsRes, statsRes, wfRes, txnRes] = await Promise.all([
        api.get(`/inventory/items?${qParams.toString()}`),
        api.get('/inventory/stats'),
        api.get('/project-workflows').catch(() => ({ workflows: [] })),
        api.get('/inventory/transactions?type=OUTWARD&limit=15').catch(() => ({ transactions: [] }))
      ]);

      setItems(itemsRes.items || []);
      setStats(statsRes.stats || null);
      setActiveWorkflows((wfRes?.workflows || []).filter((w) => w.jobId || w.enquiryId?.jobId));
      setProjectTransactions(txnRes?.transactions || []);
    } catch (err) {
      console.error('Failed to load inventory data:', err);
      setError(err.message || 'Error communicating with inventory service.');
    } finally {
      setLoading(false);
    }
  };

  // Seed defaults if empty
  const handleSeedDefaults = async () => {
    try {
      setLoading(true);
      await api.post('/inventory/seed-sample?force=true');
      await fetchData();
    } catch (e) {
      alert('Error loading default catalogue: ' + e.message);
    } finally {
      setLoading(false);
    }
  };

  // Open Add Modal
  const openAddModal = () => {
    const randomCode = `SP-PRD-${Math.floor(100 + Math.random() * 900)}`;
    setFormData({
      itemCode: randomCode,
      itemName: '',
      category: 'Circuit Breaker',
      specification: '',
      brand: 'Sky Power Approved',
      uom: 'Nos',
      currentStock: 50,
      minReorderLevel: 10,
      unitCost: 1200,
      rackLocation: 'Bay 1 - Rack A1',
      imageUrl: '/products/mcb.svg',
      supplier: 'Sky Power Supplies',
      notes: '',
      submitting: false,
      error: ''
    });
    setIsAddModalOpen(true);
  };

  // Open Edit Modal
  const openEditModal = (item) => {
    setSelectedItem(item);
    setFormData({
      itemCode: item.itemCode,
      itemName: item.itemName,
      category: item.category || 'Circuit Breaker',
      specification: item.specification || '',
      brand: item.brand || '',
      uom: item.uom || 'Nos',
      currentStock: item.currentStock || 0,
      minReorderLevel: item.minReorderLevel || 10,
      unitCost: item.unitCost || 0,
      rackLocation: item.rackLocation || '',
      imageUrl: item.imageUrl || '/products/mcb.svg',
      supplier: item.supplier || '',
      notes: item.notes || '',
      submitting: false,
      error: ''
    });
    setIsEditModalOpen(true);
  };

  // Open View Modal
  const openViewModal = (item) => {
    setSelectedItem(item);
    setIsViewModalOpen(true);
  };

  // Open Delete Modal
  const openDeleteModal = (item) => {
    setSelectedItem(item);
    setIsDeleteModalOpen(true);
  };

  const openAddStockModal = (item) => {
    setSelectedItem(item);
    setAddStockForm({
      quantity: 1,
      supplier: item.supplier || '',
      referenceNumber: '',
      remarks: '',
      submitting: false,
      error: ''
    });
    setIsAddStockModalOpen(true);
  };

  const handleAddStockSubmit = async (e) => {
    e.preventDefault();
    if (!selectedItem) return;
    const qty = Number(addStockForm.quantity);
    if (!qty || qty <= 0) {
      setAddStockForm((p) => ({ ...p, error: 'Please enter a valid quantity greater than 0.' }));
      return;
    }
    setAddStockForm((p) => ({ ...p, submitting: true, error: '' }));
    try {
      await api.post('/inventory/inward', {
        itemId: selectedItem._id,
        quantity: qty,
        supplier: addStockForm.supplier.trim(),
        referenceNumber: addStockForm.referenceNumber.trim(),
        remarks: addStockForm.remarks.trim() || 'Stock Qty added'
      });
      setIsAddStockModalOpen(false);
      await fetchData();
    } catch (err) {
      setAddStockForm((p) => ({
        ...p,
        submitting: false,
        error: err.message || 'Failed to add stock quantity.'
      }));
    }
  };

  const openIssueModal = (item) => {
    setSelectedItem(item);
    const defaultProj = searchParams.get('project') || activeWorkflows[0]?.projectTrackingId || '';
    setIssueForm({
      projectTrackingId: defaultProj,
      departmentStage: 'Assembly Dept',
      quantity: 1,
      remarks: '',
      submitting: false,
      error: ''
    });
    setIsIssueModalOpen(true);
  };

  const handleIssueToProject = async (e) => {
    e.preventDefault();
    if (!selectedItem) return;
    if (!issueForm.projectTrackingId) {
      setIssueForm((p) => ({ ...p, error: 'Please select a Project / Job ID.' }));
      return;
    }
    setIssueForm((p) => ({ ...p, submitting: true, error: '' }));
    try {
      await api.post('/inventory/outward', {
        itemId: selectedItem._id,
        quantity: Number(issueForm.quantity) || 1,
        projectTrackingId: issueForm.projectTrackingId,
        departmentStage: issueForm.departmentStage,
        issuedTo: issueForm.departmentStage,
        remarks: issueForm.remarks
      });
      setIsIssueModalOpen(false);
      await fetchData();
    } catch (err) {
      setIssueForm((p) => ({
        ...p,
        submitting: false,
        error: err.response?.data?.message || err.message || 'Failed to issue stock to project.'
      }));
    }
  };

  // Submit Add
  const handleSubmitAdd = async (e) => {
    e.preventDefault();
    if (!formData.itemCode.trim() || !formData.itemName.trim()) {
      setFormData((p) => ({ ...p, error: 'Product Code and Product Name are required.' }));
      return;
    }
    setFormData((p) => ({ ...p, submitting: true, error: '' }));
    try {
      await api.post('/inventory/items', {
        itemCode: formData.itemCode.trim().toUpperCase(),
        itemName: formData.itemName.trim(),
        category: formData.category,
        specification: formData.specification,
        brand: formData.brand,
        imageUrl: formData.imageUrl,
        uom: formData.uom,
        currentStock: Number(formData.currentStock) || 0,
        minReorderLevel: Number(formData.minReorderLevel) || 5,
        unitCost: Number(formData.unitCost) || 0,
        rackLocation: formData.rackLocation,
        supplier: formData.supplier,
        notes: formData.notes
      });
      setIsAddModalOpen(false);
      await fetchData();
    } catch (err) {
      setFormData((p) => ({ ...p, submitting: false, error: err.message || 'Failed to add product.' }));
    }
  };

  // Submit Edit
  const handleSubmitEdit = async (e) => {
    e.preventDefault();
    if (!selectedItem) return;
    setFormData((p) => ({ ...p, submitting: true, error: '' }));
    try {
      await api.put(`/inventory/items/${selectedItem._id}`, {
        itemName: formData.itemName.trim(),
        category: formData.category,
        specification: formData.specification,
        brand: formData.brand,
        imageUrl: formData.imageUrl,
        uom: formData.uom,
        currentStock: Math.max(0, Number(formData.currentStock) || 0),
        minReorderLevel: Number(formData.minReorderLevel) || 5,
        unitCost: Number(formData.unitCost) || 0,
        rackLocation: formData.rackLocation,
        supplier: formData.supplier,
        notes: formData.notes
      });
      setIsEditModalOpen(false);
      await fetchData();
    } catch (err) {
      setFormData((p) => ({ ...p, submitting: false, error: err.message || 'Failed to update product.' }));
    }
  };

  const handleProductImageUpload = async (file) => {
    if (!file) return;
    try {
      setUploadingImage(true);
      const fd = new FormData();
      fd.append('image', file);
      const res = await api.post('/inventory/upload-image', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res?.url) {
        setFormData((p) => ({ ...p, imageUrl: res.url }));
      }
    } catch (err) {
      setFormData((p) => ({
        ...p,
        error: err.response?.data?.message || err.message || 'Failed to upload product image.'
      }));
    } finally {
      setUploadingImage(false);
    }
  };

  // Confirm Delete
  const handleConfirmDelete = async () => {
    if (!selectedItem) return;
    try {
      await api.delete(`/inventory/items/${selectedItem._id}`);
      setIsDeleteModalOpen(false);
      await fetchData();
    } catch (err) {
      alert('Failed to delete product: ' + err.message);
    }
  };

  // Export to CSV
  const handleExportCSV = () => {
    const headers = ['#', 'Product Code', 'Product Name', 'Category', 'Unit', 'Stock Qty', 'Unit Cost', 'Status', 'Rack Location'];
    const rows = items.map((it, idx) => [
      idx + 1,
      it.itemCode,
      `"${(it.itemName || '').replace(/"/g, '""')}"`,
      it.category,
      it.uom,
      it.currentStock,
      it.unitCost,
      it.status,
      `"${it.rackLocation || ''}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Product_Master_Inventory_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setIsExportModalOpen(false);
  };

  // Filter items by search query
  const filteredItems = items.filter((it) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      it.itemCode?.toLowerCase().includes(q) ||
      it.itemName?.toLowerCase().includes(q) ||
      it.category?.toLowerCase().includes(q) ||
      it.specification?.toLowerCase().includes(q)
    );
  });

  // Pagination slicing
  const totalProducts = stats?.totalItems || filteredItems.length;
  const inStockCount = stats?.inStockCount ?? filteredItems.filter((i) => i.currentStock > (i.minReorderLevel || 5)).length;
  const lowStockCount = stats?.lowStockCount ?? filteredItems.filter((i) => i.currentStock > 0 && i.currentStock <= (i.minReorderLevel || 5)).length;
  const outOfStockCount = stats?.outOfStockCount ?? filteredItems.filter((i) => i.currentStock <= 0).length;
  const totalStockQty = stats?.totalStockQty ?? filteredItems.reduce((acc, it) => acc + (it.currentStock || 0), 0);

  const totalPages = Math.ceil(filteredItems.length / pageSize) || 1;
  const displayedItems = filteredItems.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  // Category badge color map
  const getCategoryBadgeClass = (category) => {
    const cat = (category || '').toLowerCase();
    if (cat.includes('circuit') || cat.includes('breaker') && !cat.includes('mccb')) {
      return 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]'; // Green
    }
    if (cat.includes('contactor')) {
      return 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'; // Amber
    }
    if (cat.includes('mccb')) {
      return 'bg-[#F3E8FF] text-[#7E22CE] border-[#E9D5FF]'; // Purple
    }
    if (cat.includes('panel')) {
      return 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]'; // Blue
    }
    if (cat.includes('cable') || cat.includes('wire')) {
      return 'bg-[#FFEDD5] text-[#C2410C] border-[#FED7AA]'; // Orange
    }
    if (cat.includes('ct') || cat.includes('pt')) {
      return 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]'; // Blue
    }
    if (cat.includes('relay')) {
      return 'bg-[#F3E8FF] text-[#7E22CE] border-[#E9D5FF]'; // Purple
    }
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  // Status badge config
  const getStatusBadge = (item) => {
    const stock = item.currentStock || 0;
    const min = item.minReorderLevel || 5;

    if (stock <= 0) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEE2E2] text-[#B91C1C] border border-[#FECDD3]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444] mr-1.5 shrink-0" />
          Out of Stock
        </span>
      );
    }
    if (stock <= min) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] mr-1.5 shrink-0" />
          Low Stock
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] mr-1.5 shrink-0" />
        In Stock
      </span>
    );
  };

  // Default product image fallback helper (uses Cloudinary real-time product photo)
  const DEFAULT_PRODUCT_IMAGE =
    'https://res.cloudinary.com/pht9634u/image/upload/v1797833149/skypower_erp/inventory_products/sp-swg-012.jpg';

  const getProductImage = (item) => {
    if (item?.imageUrl && !String(item.imageUrl).startsWith('/products/')) {
      return item.imageUrl;
    }
    return DEFAULT_PRODUCT_IMAGE;
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 py-6 font-sans">
      {/* 1. Breadcrumbs */}
      <div className="flex items-center space-x-2 text-xs font-semibold">
        <span className="text-[#FF7A18] font-bold">Inventory &amp; Stores</span>
        <span className="text-slate-400">&gt;</span>
        <span className="text-slate-700 font-bold">Product Master</span>
      </div>

      {/* 2. Page Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          {/* Blue Cube Icon Box */}
          <div className="w-12 h-12 rounded-xl flex items-center justify-center text-white shrink-0 shadow-md" style={{ background: '#0A4076' }}>
            <Boxes className="w-7 h-7 text-[#38BDF8]" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              Product Master (Inventory)
            </h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              View and manage all products with images, stock, and details.
            </p>
          </div>
        </div>

        {/* Action Buttons (+ Add Product, Import, Export) */}
        <div className="flex items-center space-x-2.5">
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center space-x-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white shadow-sm transition-all hover:opacity-95 cursor-pointer"
            style={{ background: '#059669' }}
          >
            <Plus className="w-4 h-4" />
            <span>+ Add Product</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className="flex items-center space-x-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-slate-500" />
            <span>Import</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="flex items-center space-x-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* 3. Five Top Stat Metric Cards (Matching Screenshot) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {/* Card 1: Total Products */}
        <div className="p-4 rounded-2xl border transition-all duration-200" style={{ background: '#F0F8FF', borderColor: '#DCEBFA' }}>
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-[#0284C7] shadow-2xs shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-600 block">Total Products</span>
              <span className="text-2xl font-black text-slate-900 leading-tight">
                {totalProducts}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: In Stock */}
        <div className="p-4 rounded-2xl border transition-all duration-200" style={{ background: '#F0FDF4', borderColor: '#DCFCE7' }}>
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-[#16A34A] shadow-2xs shrink-0">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-600 block">In Stock</span>
              <span className="text-2xl font-black text-[#15803D] leading-tight">
                {inStockCount}
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Low Stock */}
        <div className="p-4 rounded-2xl border transition-all duration-200" style={{ background: '#FFFBEB', borderColor: '#FEF3C7' }}>
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-[#D97706] shadow-2xs shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-600 block">Low Stock</span>
              <span className="text-2xl font-black text-[#B45309] leading-tight">
                {lowStockCount}
              </span>
            </div>
          </div>
        </div>

        {/* Card 4: Out of Stock */}
        <div className="p-4 rounded-2xl border transition-all duration-200" style={{ background: '#FEF2F2', borderColor: '#FEE2E2' }}>
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-[#DC2626] shadow-2xs shrink-0">
              <XCircle className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-600 block">Out of Stock</span>
              <span className="text-2xl font-black text-[#B91C1C] leading-tight">
                {outOfStockCount}
              </span>
            </div>
          </div>
        </div>

        {/* Card 5: Total Stock Qty */}
        <div className="p-4 rounded-2xl border transition-all duration-200 col-span-2 sm:col-span-1" style={{ background: '#FAF5FF', borderColor: '#F3E8FF' }}>
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-[#7C3AED] shadow-2xs shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-600 block">Total Stock Qty</span>
              <div className="flex items-baseline space-x-1">
                <span className="text-xl font-black text-[#6D28D9] leading-tight">
                  {totalStockQty.toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] font-bold text-[#7C3AED]">Units</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Search & Filter Bar with View Switchers */}
      <div className="bg-white rounded-2xl p-3 border border-slate-200/90 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by product name, code or category..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-10 pr-4 py-2.5 text-xs font-medium rounded-xl border border-slate-200 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0878C9]/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Category & Status Dropdowns & View Switcher */}
        <div className="flex items-center space-x-2.5">
          {/* Category Dropdown */}
          <div className="relative">
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setCurrentPage(1);
              }}
              className="appearance-none text-xs font-bold py-2.5 pl-3.5 pr-8 rounded-xl border border-slate-200 bg-white text-slate-700 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0878C9]/20"
            >
              {CATEGORIES_LIST.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Stock Status Dropdown */}
          <div className="relative">
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="appearance-none text-xs font-bold py-2.5 pl-3.5 pr-8 rounded-xl border border-slate-200 bg-white text-slate-700 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0878C9]/20"
            >
              <option value="All Stock Status">All Stock Status</option>
              <option value="In Stock">In Stock</option>
              <option value="Low Stock">Low Stock</option>
              <option value="Out of Stock">Out of Stock</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* View Toggles (List vs Grid) */}
          <div className="flex items-center p-1 bg-slate-100 rounded-xl space-x-0.5 border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('LIST')}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'LIST'
                  ? 'bg-[#0F172A] text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="List View"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('GRID')}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'GRID'
                  ? 'bg-[#0F172A] text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Grid View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 5. Main Products Table (Matching Screenshot Columns & Row Design) */}
      {loading ? (
        <div className="bg-white rounded-2xl p-16 border border-slate-200 text-center">
          <div className="w-9 h-9 border-3 border-[#0878C9] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-bold text-slate-600">Loading Product Master Catalogue...</p>
        </div>
      ) : error ? (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center text-rose-700 text-xs font-bold">
          {error}
        </div>
      ) : viewMode === 'LIST' ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-black text-slate-500 uppercase tracking-wider bg-slate-50/60">
                  <th className="py-3.5 px-4 w-12 text-center">#</th>
                  <th className="py-3.5 px-4 w-20">Image</th>
                  <th className="py-3.5 px-4 w-36">Product Code</th>
                  <th className="py-3.5 px-4">Product Name</th>
                  <th className="py-3.5 px-4 w-36">Category</th>
                  <th className="py-3.5 px-4 w-20">Unit</th>
                  <th className="py-3.5 px-4 w-28 text-center">Stock Qty</th>
                  <th className="py-3.5 px-4 w-32">Status</th>
                  <th className="py-3.5 px-4 w-28 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-800">
                {displayedItems.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="py-14 text-center text-slate-400">
                      <Package className="w-10 h-10 mx-auto mb-2 opacity-30 text-slate-400" />
                      <p className="font-bold text-slate-600">No products match your filter criteria.</p>
                      <button
                        type="button"
                        onClick={handleSeedDefaults}
                        className="mt-3 px-3 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 cursor-pointer shadow-2xs"
                      >
                        Load Standard Switchgear Products
                      </button>
                    </td>
                  </tr>
                ) : (
                  displayedItems.map((item, index) => {
                    const rowNumber = (currentPage - 1) * pageSize + index + 1;
                    const catBadgeClass = getCategoryBadgeClass(item.category);

                    return (
                      <tr key={item._id} className="hover:bg-slate-50/80 transition-colors">
                        {/* 1. Row Index (#) */}
                        <td className="py-3 px-4 text-center font-bold text-slate-500">
                          {rowNumber}
                        </td>

                        {/* 2. Product Image Thumbnail */}
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setPreviewImageItem(item)}
                            title="Click to view full image"
                            className="w-14 h-14 rounded-xl bg-white border border-slate-200/80 p-1 flex items-center justify-center shrink-0 overflow-hidden cursor-zoom-in hover:ring-2 hover:ring-indigo-400 transition"
                          >
                            <img
                              src={getProductImage(item)}
                              alt={item.itemName}
                              className="w-full h-full object-contain rounded-lg"
                              onError={(e) => {
                                e.target.src = DEFAULT_PRODUCT_IMAGE;
                              }}
                            />
                          </button>
                        </td>

                        {/* 3. Product Code (Pill Badge) */}
                        <td className="py-3 px-4">
                          <span
                            className="inline-block px-2.5 py-1 rounded-md text-xs font-mono font-bold tracking-tight"
                            style={{ background: '#EFF6FF', color: '#1E40AF', border: '1px solid #BFDBFE' }}
                          >
                            {item.itemCode}
                          </span>
                        </td>

                        {/* 4. Product Name */}
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-900 block text-xs">
                            {item.itemName}
                          </span>
                          {item.specification && (
                            <span className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                              {item.specification}
                            </span>
                          )}
                        </td>

                        {/* 5. Category (Pastel Pill) */}
                        <td className="py-3 px-4">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${catBadgeClass}`}>
                            {item.category || 'General'}
                          </span>
                        </td>

                        {/* 6. Unit (Nos / Meter / Kg) */}
                        <td className="py-3 px-4 text-slate-600 font-semibold text-xs">
                          {item.uom || 'Nos'}
                        </td>

                        {/* 7. Stock Qty (Bold black text) */}
                        <td className="py-3 px-4 text-center font-black text-slate-900 text-xs">
                          {(item.currentStock || 0).toLocaleString('en-IN')}
                        </td>

                        {/* 8. Status (Dot + Text) */}
                        <td className="py-3 px-4">
                          {getStatusBadge(item)}
                        </td>

                        {/* 9. Actions (Add Stock, Issue, Eye, Pencil, Trash) */}
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center space-x-1.5 text-slate-400">
                            {/* Add Stock */}
                            <button
                              type="button"
                              onClick={() => openAddStockModal(item)}
                              className="inline-flex items-center space-x-1 px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-bold transition-colors cursor-pointer"
                              title="Add Stock Qty"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add Stock</span>
                            </button>

                            {/* Issue to Job */}
                            <button
                              type="button"
                              onClick={() => openIssueModal(item)}
                              disabled={(item.currentStock || 0) <= 0}
                              className="inline-flex items-center space-x-1 px-2 py-1 rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-40"
                              title="Issue Stock to Project (Job ID)"
                            >
                              <Send className="w-3 h-3" />
                              <span>Issue</span>
                            </button>

                            {/* View Eye */}
                            <button
                              type="button"
                              onClick={() => openViewModal(item)}
                              className="p-1 hover:text-[#0878C9] hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                              title="View Product Details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>

                            {/* Edit Pencil */}
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="p-1 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                              title="Edit Product"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            {/* Delete Trash */}
                            <button
                              type="button"
                              onClick={() => openDeleteModal(item)}
                              className="p-1 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                              title="Delete Product"
                            >
                              <Trash2 className="w-4 h-4 text-rose-400 hover:text-rose-600" />
                            </button>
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
        /* Grid View (Default) */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {displayedItems.map((item) => (
            <div
              key={item._id}
              onClick={() => openViewModal(item)}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs hover:shadow-md hover:border-indigo-300 transition-all flex flex-col justify-between h-full cursor-pointer"
            >
              <div>
                <div className="w-full h-36 bg-white rounded-xl p-2 flex items-center justify-center mb-3 border border-slate-100 overflow-hidden">
                  <img
                    src={getProductImage(item)}
                    alt={item.itemName}
                    className="w-full h-full object-contain"
                    onError={(e) => {
                      e.target.src = DEFAULT_PRODUCT_IMAGE;
                    }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                    {item.itemCode}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border truncate max-w-[140px] ${getCategoryBadgeClass(item.category)}`}
                    title={item.category}
                  >
                    {item.category}
                  </span>
                </div>
                <h4 className="font-bold text-slate-900 text-xs leading-snug line-clamp-2 min-h-[2.25rem]">
                  {item.itemName}
                </h4>
                <p className="text-[11px] text-slate-500 leading-snug line-clamp-2 min-h-[2rem] mt-1">
                  {item.specification || 'Switchgear component'}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 mt-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Stock Qty</span>
                    <span className="text-sm font-black text-slate-900">{item.currentStock} {item.uom}</span>
                  </div>
                  <div>{getStatusBadge(item)}</div>
                </div>
                <div className="space-y-1.5 pt-2.5 border-t border-slate-100" onClick={(e) => e.stopPropagation()}>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => openAddStockModal(item)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                      title="Add Stock Qty"
                    >
                      <Plus className="w-3 h-3 shrink-0" />
                      <span>Add Stock</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openIssueModal(item)}
                      disabled={(item.currentStock || 0) <= 0}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 text-[11px] font-bold whitespace-nowrap cursor-pointer disabled:opacity-40"
                    >
                      <Send className="w-3 h-3 shrink-0" />
                      <span>Issue</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                      title="Edit Product"
                    >
                      <Edit2 className="w-3 h-3 shrink-0" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openDeleteModal(item)}
                      className="inline-flex items-center justify-center px-2.5 py-1.5 rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 shrink-0 cursor-pointer"
                      title="Delete Product"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 6. Pagination Footer (Matching Screenshot) */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 pt-2">
        <div className="font-medium">
          Showing <strong className="text-slate-800">{displayedItems.length > 0 ? (currentPage - 1) * pageSize + 1 : 0}</strong> –{' '}
          <strong className="text-slate-800">{Math.min(currentPage * pageSize, filteredItems.length)}</strong> of{' '}
          <strong className="text-slate-800">{filteredItems.length}</strong> products
        </div>

        {/* Pagination Controls */}
        <div className="flex items-center space-x-1">
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            &laquo;
          </button>

          {Array.from({ length: Math.min(5, totalPages) }, (_, i) => i + 1).map((pg) => (
            <button
              key={pg}
              type="button"
              onClick={() => setCurrentPage(pg)}
              className={`w-8 h-8 rounded-lg font-bold text-xs transition-colors cursor-pointer ${
                currentPage === pg
                  ? 'bg-[#0F172A] text-white shadow-2xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {pg}
            </button>
          ))}

          {totalPages > 5 && (
            <>
              <span className="px-1 text-slate-400">...</span>
              <button
                type="button"
                onClick={() => setCurrentPage(totalPages)}
                className={`w-8 h-8 rounded-lg font-bold text-xs transition-colors cursor-pointer ${
                  currentPage === totalPages
                    ? 'bg-[#0F172A] text-white shadow-2xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {totalPages}
              </button>
            </>
          )}

          <button
            type="button"
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            &raquo;
          </button>
        </div>
      </div>

      {/* Connected Project Stock Issues Log */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Project Stock Allocations (Connected to Active Jobs)
            </h2>
            <p className="text-xs text-slate-500">
              Materials issued from Inventory directly to Job IDs &amp; Production Departments
            </p>
          </div>
          {searchParams.get('project') && (
            <span className="px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold">
              Allocating for: {searchParams.get('project')}
            </span>
          )}
        </div>
        {projectTransactions.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            No stock issued to projects yet. Click <strong>Issue</strong> on any item above to allocate materials to a Job ID.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2 px-3">Project / Job</th>
                  <th className="py-2 px-3">Item</th>
                  <th className="py-2 px-3">Qty Issued</th>
                  <th className="py-2 px-3">Department</th>
                  <th className="py-2 px-3">Issued By</th>
                  <th className="py-2 px-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projectTransactions.map((tx) => {
                  const matchedWf = activeWorkflows.find((w) => w.projectTrackingId === tx.projectTrackingId);
                  const jobIdTag = matchedWf?.jobId || matchedWf?.enquiryId?.jobId || '';
                  return (
                    <tr key={tx._id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 whitespace-nowrap">
                        {jobIdTag && (
                          <span className="px-2 py-0.5 mr-1.5 rounded bg-indigo-600 text-white font-mono font-black text-[10px]">
                            {jobIdTag}
                          </span>
                        )}
                        <span className="font-mono font-bold text-slate-700">{tx.projectTrackingId || 'Shop Floor'}</span>
                      </td>
                      <td className="py-2 px-3 font-bold text-slate-800">{tx.itemName}</td>
                      <td className="py-2 px-3 font-black text-rose-700">-{tx.quantity}</td>
                      <td className="py-2 px-3 text-slate-600 font-semibold">{tx.departmentStage}</td>
                      <td className="py-2 px-3 text-slate-600">{tx.performedByName}</td>
                      <td className="py-2 px-3 text-slate-400">
                        {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString('en-IN') : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Issue Stock to Project Modal */}
      {isIssueModalOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900">Issue Stock to Project</h3>
                <p className="text-xs text-slate-500">
                  {selectedItem.itemName} (Available: <strong>{selectedItem.currentStock} {selectedItem.uom}</strong>)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsIssueModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {issueForm.error && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                {issueForm.error}
              </div>
            )}
            <form onSubmit={handleIssueToProject} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Project / Job ID *</label>
                <select
                  required
                  value={issueForm.projectTrackingId}
                  onChange={(e) => setIssueForm((p) => ({ ...p, projectTrackingId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="">-- Select Job ID --</option>
                  {activeWorkflows.map((w) => (
                    <option key={w._id} value={w.projectTrackingId}>
                      {(w.jobId || w.enquiryId?.jobId || w.projectTrackingId)} — {w.enquiryId?.project?.projectName || 'Switchgear Project'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Department</label>
                  <select
                    value={issueForm.departmentStage}
                    onChange={(e) => setIssueForm((p) => ({ ...p, departmentStage: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="PO Team">PO Team</option>
                    <option value="Execution Dept">Execution Dept</option>
                    <option value="Assembly Dept">Assembly Dept</option>
                    <option value="Quality & Testing">Quality &amp; Testing</option>
                    <option value="Installation">Installation</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Quantity ({selectedItem.uom}) *</label>
                  <input
                    type="number"
                    min="1"
                    max={selectedItem.currentStock || 1}
                    required
                    value={issueForm.quantity}
                    onChange={(e) => setIssueForm((p) => ({ ...p, quantity: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={issueForm.remarks}
                  onChange={(e) => setIssueForm((p) => ({ ...p, remarks: e.target.value }))}
                  placeholder="Optional issue note..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsIssueModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={issueForm.submitting}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {issueForm.submitting ? 'Issuing...' : 'Issue Stock to Job'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: ADD NEW PRODUCT */}
      {/* ========================================================================= */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-4 border-b border-slate-100 bg-[#059669] text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Plus className="w-5 h-5" />
                <h3 className="text-sm font-bold text-white!">Add New Product to Inventory Master</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitAdd} className="p-5 space-y-3.5 overflow-y-auto">
              {formData.error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {formData.error}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Product Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.itemCode}
                    onChange={(e) => setFormData((p) => ({ ...p, itemCode: e.target.value.toUpperCase() }))}
                    placeholder="e.g. SP-CB-001"
                    className="w-full text-xs font-mono font-bold p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => {
                      const cat = e.target.value;
                      let img = '/products/mcb.svg';
                      if (cat.includes('Contactor')) img = '/products/contactor.svg';
                      if (cat.includes('MCCB')) img = '/products/mccb.svg';
                      if (cat.includes('Panel')) img = '/products/panel.svg';
                      if (cat.includes('Cable')) img = '/products/cable.svg';
                      if (cat.includes('CT')) img = '/products/ct.svg';
                      if (cat.includes('Relay')) img = '/products/relay.svg';
                      if (cat.includes('VCB')) img = '/products/vcb.svg';
                      if (cat.includes('Busbar')) img = '/products/busbar.svg';
                      setFormData((p) => ({ ...p, category: cat, imageUrl: img }));
                    }}
                    className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none"
                  >
                    {CATEGORIES_LIST.filter((c) => c !== 'All Categories').map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.itemName}
                  onChange={(e) => setFormData((p) => ({ ...p, itemName: e.target.value }))}
                  placeholder="e.g. MCB – 32A (1P)"
                  className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Technical Specifications
                </label>
                <input
                  type="text"
                  value={formData.specification}
                  onChange={(e) => setFormData((p) => ({ ...p, specification: e.target.value }))}
                  placeholder="e.g. 32A, 10kA Breaking Capacity, C-Curve, 240V AC"
                  className="w-full text-xs font-medium p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Unit
                  </label>
                  <select
                    value={formData.uom}
                    onChange={(e) => setFormData((p) => ({ ...p, uom: e.target.value }))}
                    className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none"
                  >
                    <option value="Nos">Nos</option>
                    <option value="Meter">Meter</option>
                    <option value="Sets">Sets</option>
                    <option value="Kg">Kg</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Initial Stock Qty *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formData.currentStock}
                    onChange={(e) => setFormData((p) => ({ ...p, currentStock: e.target.value }))}
                    className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Min Reorder Level
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formData.minReorderLevel}
                    onChange={(e) => setFormData((p) => ({ ...p, minReorderLevel: e.target.value }))}
                    className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Unit Cost (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.unitCost}
                    onChange={(e) => setFormData((p) => ({ ...p, unitCost: e.target.value }))}
                    className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Rack / Storage Location
                  </label>
                  <input
                    type="text"
                    value={formData.rackLocation}
                    onChange={(e) => setFormData((p) => ({ ...p, rackLocation: e.target.value }))}
                    placeholder="e.g. Rack B1 - Bin 04"
                    className="w-full text-xs font-medium p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Product Image (Cloudinary Upload or URL) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                  Product Image (Upload to Cloudinary or Paste URL)
                </label>
                <div className="flex items-center space-x-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="w-14 h-14 rounded-lg bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={formData.imageUrl && !String(formData.imageUrl).startsWith('/products/') ? formData.imageUrl : DEFAULT_PRODUCT_IMAGE}
                      alt="Preview"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="flex-1 space-y-1.5 min-w-0">
                    <label className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-[#0878C9] hover:bg-[#062B59] text-white text-[11px] font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingImage ? 'Uploading...' : 'Upload Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingImage}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleProductImageUpload(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <input
                      type="text"
                      value={formData.imageUrl || ''}
                      onChange={(e) => setFormData((p) => ({ ...p, imageUrl: e.target.value }))}
                      placeholder="https://res.cloudinary.com/..."
                      className="w-full text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formData.submitting}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#059669] hover:bg-[#047857] text-white shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {formData.submitting ? 'Saving...' : 'Save Product →'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: EDIT PRODUCT */}
      {/* ========================================================================= */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-4 border-b border-slate-100 bg-[#0A4076] text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Edit2 className="w-4 h-4" />
                <h3 className="text-sm font-bold text-white!">Edit Product: {formData.itemCode}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitEdit} className="p-5 space-y-3.5 overflow-y-auto">
              {formData.error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {formData.error}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.itemName}
                  onChange={(e) => setFormData((p) => ({ ...p, itemName: e.target.value }))}
                  className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData((p) => ({ ...p, category: e.target.value }))}
                    className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none"
                  >
                    {CATEGORIES_LIST.filter((c) => c !== 'All Categories').map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Unit
                  </label>
                  <select
                    value={formData.uom}
                    onChange={(e) => setFormData((p) => ({ ...p, uom: e.target.value }))}
                    className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none"
                  >
                    <option value="Nos">Nos</option>
                    <option value="Meter">Meter</option>
                    <option value="Sets">Sets</option>
                    <option value="Kg">Kg</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Technical Specifications
                </label>
                <input
                  type="text"
                  value={formData.specification}
                  onChange={(e) => setFormData((p) => ({ ...p, specification: e.target.value }))}
                  className="w-full text-xs font-medium p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Stock Qty ({formData.uom || 'Nos'})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.currentStock}
                    onChange={(e) => setFormData((p) => ({ ...p, currentStock: e.target.value }))}
                    className="w-full text-xs font-bold p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Min Reorder Level
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formData.minReorderLevel}
                    onChange={(e) => setFormData((p) => ({ ...p, minReorderLevel: e.target.value }))}
                    className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Unit Cost (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.unitCost}
                    onChange={(e) => setFormData((p) => ({ ...p, unitCost: e.target.value }))}
                    className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Rack / Storage Location
                </label>
                <input
                  type="text"
                  value={formData.rackLocation}
                  onChange={(e) => setFormData((p) => ({ ...p, rackLocation: e.target.value }))}
                  className="w-full text-xs font-medium p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none"
                />
              </div>

              {/* Product Image (Cloudinary Upload or URL) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                  Product Image (Upload to Cloudinary or Paste URL)
                </label>
                <div className="flex items-center space-x-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="w-14 h-14 rounded-lg bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={formData.imageUrl && !String(formData.imageUrl).startsWith('/products/') ? formData.imageUrl : DEFAULT_PRODUCT_IMAGE}
                      alt="Preview"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="flex-1 space-y-1.5 min-w-0">
                    <label className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-[#0878C9] hover:bg-[#062B59] text-white text-[11px] font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingImage ? 'Uploading...' : 'Change Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingImage}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleProductImageUpload(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <input
                      type="text"
                      value={formData.imageUrl || ''}
                      onChange={(e) => setFormData((p) => ({ ...p, imageUrl: e.target.value }))}
                      placeholder="https://res.cloudinary.com/..."
                      className="w-full text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formData.submitting}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0A4076] hover:bg-[#062B59] text-white shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {formData.submitting ? 'Updating...' : 'Update Product →'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: VIEW PRODUCT DETAILS */}
      {/* ========================================================================= */}
      {isViewModalOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-[#0A4076] text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Eye className="w-4 h-4 text-sky-300" />
                <h3 className="text-sm font-bold text-white!">Product Details: {selectedItem.itemCode}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsViewModalOpen(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center space-x-3.5 p-3 rounded-xl bg-slate-50 border border-slate-100">
                <button
                  type="button"
                  onClick={() => setPreviewImageItem(selectedItem)}
                  title="Click to view full image"
                  className="w-16 h-16 rounded-lg bg-white border border-slate-200 p-1.5 flex items-center justify-center shrink-0 cursor-zoom-in hover:ring-2 hover:ring-indigo-400 transition"
                >
                  <img
                    src={getProductImage(selectedItem)}
                    alt={selectedItem.itemName}
                    className="w-full h-full object-contain"
                  />
                </button>
                <div>
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                    {selectedItem.itemCode}
                  </span>
                  <h4 className="font-bold text-slate-900 text-sm mt-1">{selectedItem.itemName}</h4>
                  <span className={`inline-block px-2 py-0.2 rounded-full text-[10px] font-bold border mt-0.5 ${getCategoryBadgeClass(selectedItem.category)}`}>
                    {selectedItem.category}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-slate-400 font-semibold block text-[10px]">Current Stock</span>
                  <span className="font-black text-slate-900 text-sm">{selectedItem.currentStock} {selectedItem.uom}</span>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-slate-400 font-semibold block text-[10px]">Stock Status</span>
                  <div className="mt-0.5">{getStatusBadge(selectedItem)}</div>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-slate-400 font-semibold block text-[10px]">Unit Cost</span>
                  <span className="font-black text-slate-900 text-sm">₹ {(selectedItem.unitCost || 0).toLocaleString('en-IN')}</span>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-slate-400 font-semibold block text-[10px]">Total Valuation</span>
                  <span className="font-black text-slate-900 text-sm">
                    ₹ {((selectedItem.currentStock || 0) * (selectedItem.unitCost || 0)).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {selectedItem.specification && (
                <div className="text-xs">
                  <span className="text-slate-500 font-bold block mb-0.5">Specification:</span>
                  <p className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-slate-700">
                    {selectedItem.specification}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
                <span>Location: <strong className="text-slate-800">{selectedItem.rackLocation || 'Bay 1'}</strong></span>
                <span>Supplier: <strong className="text-slate-800">{selectedItem.supplier || 'Approved Maker'}</strong></span>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end space-x-2">
              <button
                type="button"
                onClick={() => {
                  const target = selectedItem;
                  setIsViewModalOpen(false);
                  openAddStockModal(target);
                }}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Stock</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = selectedItem;
                  setIsViewModalOpen(false);
                  openEditModal(target);
                }}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 text-slate-800 hover:bg-slate-300 cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Edit Product</span>
              </button>
              <button
                type="button"
                onClick={() => setIsViewModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0A4076] text-white hover:bg-[#062B59] cursor-pointer"
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: DELETE CONFIRMATION */}
      {/* ========================================================================= */}
      {isDeleteModalOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-sm w-full border border-rose-200 shadow-2xl p-6 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 mx-auto flex items-center justify-center mb-3">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Delete Product?</h3>
            <p className="text-xs text-slate-500 mt-1">
              Are you sure you want to delete <strong className="text-slate-800">[{selectedItem.itemCode}] {selectedItem.itemName}</strong>? This action cannot be undone.
            </p>

            <div className="mt-5 flex items-center justify-center space-x-2">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-sm cursor-pointer"
              >
                Yes, Delete Product
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: IMPORT / EXPORT OPTIONS */}
      {/* ========================================================================= */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl p-6 text-center">
            <div className="w-12 h-12 rounded-full bg-blue-100 text-[#0878C9] mx-auto flex items-center justify-center mb-3">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Import Product Catalogue</h3>
            <p className="text-xs text-slate-500 mt-1">
              Upload a standard CSV or Excel file containing product codes, categories, units, and opening stock levels.
            </p>

            <div className="mt-4 p-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer">
              <Upload className="w-6 h-6 text-slate-400 mx-auto mb-1" />
              <span className="text-xs font-bold text-[#0878C9] block">Choose CSV File</span>
              <span className="text-[10px] text-slate-400">or drag and drop here</span>
            </div>

            <div className="mt-5 flex items-center justify-end space-x-2">
              <button
                type="button"
                onClick={() => setIsExportModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  alert('CSV template downloaded.');
                  setIsExportModalOpen(false);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0878C9] hover:bg-[#062B59] text-white shadow-sm cursor-pointer"
              >
                Download Sample CSV
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 6: ADD STOCK QTY (STOCK INWARD) */}
      {/* ========================================================================= */}
      {isAddStockModalOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#0A4076] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white!">Add Stock Qty</h3>
                <p className="text-[11px] text-blue-100 mt-0.5">
                  {selectedItem.itemCode} — {selectedItem.itemName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddStockModalOpen(false)}
                className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddStockSubmit} className="p-5 space-y-4">
              {addStockForm.error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {addStockForm.error}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Current Stock</span>
                  <span className="text-base font-black text-slate-900">
                    {selectedItem.currentStock || 0} {selectedItem.uom || 'Nos'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-emerald-600 block">New Total After Add</span>
                  <span className="text-base font-black text-emerald-700">
                    {(selectedItem.currentStock || 0) + (Number(addStockForm.quantity) || 0)} {selectedItem.uom || 'Nos'}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Quantity to Add ({selectedItem.uom || 'Nos'}) *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={addStockForm.quantity}
                  onChange={(e) => setAddStockForm((p) => ({ ...p, quantity: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Supplier</label>
                  <input
                    type="text"
                    value={addStockForm.supplier}
                    onChange={(e) => setAddStockForm((p) => ({ ...p, supplier: e.target.value }))}
                    placeholder="Supplier name"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">GRN / Ref No.</label>
                  <input
                    type="text"
                    value={addStockForm.referenceNumber}
                    onChange={(e) => setAddStockForm((p) => ({ ...p, referenceNumber: e.target.value }))}
                    placeholder="Optional ref"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={addStockForm.remarks}
                  onChange={(e) => setAddStockForm((p) => ({ ...p, remarks: e.target.value }))}
                  placeholder="e.g. New batch received"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddStockModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addStockForm.submitting}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{addStockForm.submitting ? 'Adding...' : 'Add Stock Qty'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULL-SIZE PRODUCT IMAGE LIGHTBOX */}
      {previewImageItem && (
        <div
          onClick={() => setPreviewImageItem(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-200 cursor-default"
          >
            <div className="px-5 py-3.5 bg-[#0A4076] flex items-center justify-between">
              <div className="flex items-center space-x-2.5 min-w-0">
                <span className="px-2 py-0.5 rounded bg-white/15 text-white font-mono text-xs font-bold">
                  {previewImageItem.itemCode}
                </span>
                <h3 className="text-sm font-bold text-white! truncate">
                  {previewImageItem.itemName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImageItem(null)}
                className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
                title="Close preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-white p-6 flex items-center justify-center">
              <img
                src={getProductImage(previewImageItem)}
                alt={previewImageItem.itemName}
                className="max-h-[70vh] w-auto object-contain rounded-lg"
                onError={(e) => {
                  e.target.src = DEFAULT_PRODUCT_IMAGE;
                }}
              />
            </div>
            {previewImageItem.specification && (
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-600">
                <strong className="text-slate-800">Specification:</strong> {previewImageItem.specification}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
