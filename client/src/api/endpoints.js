/**
 * Centralized API Endpoint Registry
 * Maps ERP functional domains to their corresponding API route paths.
 */
export const ENDPOINTS = {
  // Authentication & Session
  AUTH: {
    LOGIN: '/auth/login',
    LOGOUT: '/auth/logout',
    ME: '/auth/me'
  },

  // 10-Department Workflow & Approvals
  WORKFLOW: {
    LIST: '/project-workflows',
    BY_ID: (id) => `/project-workflows/${id}`,
    DEPT_ACTION: (id) => `/project-workflows/${id}/department-action`,
    FORWARD: (id) => `/project-workflows/${id}/manager-forward`,
    RESUBMIT: (id) => `/project-workflows/${id}/sales-resubmit`,
    SUBMIT_MANAGER: (id) => `/project-workflows/${id}/submit-manager`
  },

  // Enquiry & CRM
  ENQUIRY: {
    LIST: '/workflow/enquiries',
    BY_ID: (id) => `/workflow/enquiry/${id}`,
    CLIENT: '/workflow/client',
    DRAFT: '/workflow/draft',
    OFFERING_REVISION: '/workflow/offering-revision',
    OFFERING_SEND: '/workflow/offering-send'
  },

  // Reports & Analytics
  REPORTS: {
    ANALYTICS: '/dashboard/reports',
    ADMIN_KPI: '/dashboard/admin'
  },

  // Module 2: Order Management & Customer POs
  ORDERS: {
    DASHBOARD_STATS: '/orders/dashboard-stats',
    LIST: '/orders',
    BY_ID: (id) => `/orders/${id}`,
    FROM_QUOTATION: '/orders/from-quotation',
    REGISTER_PO: (id) => `/orders/${id}/register-po`,
    VERIFY_PO: (id) => `/orders/${id}/verify-po`,
    CONFIRM: (id) => `/orders/${id}/confirm`,
    HOLD: (id) => `/orders/${id}/hold`,
    RESUME: (id) => `/orders/${id}/resume`,
    REVISION: (id) => `/orders/${id}/revision`,
    CANCEL: (id) => `/orders/${id}/cancel`,
    OA_PDF: (id) => `/orders/${id}/acknowledgement-pdf`,
    SEED: '/orders/seed-samples'
  },

  // Module 3: Advance Payment & Payment Management
  PAYMENTS: {
    DASHBOARD_STATS: '/payments/dashboard-stats',
    RECEIPTS: '/payments/receipts',
    RECEIPT_PDF: (id) => `/payments/receipts/${id}/pdf`,
    CANCEL_RECEIPT: (id) => `/payments/receipts/${id}/cancel`,
    PENDING: '/payments/pending',
    REPORTS: '/payments/reports',
    FOLLOWUPS: '/payments/followups',
    ORDER_SUMMARY: (orderId) => `/payments/orders/${orderId}`,
    ORDER_TERMS: (orderId) => `/payments/orders/${orderId}/terms`,
    RECORD_PAYMENT: (orderId) => `/payments/orders/${orderId}/record`,
    RECORD: '/payments/record',
    SEED: '/payments/seed-samples'
  },

  // Manufacturing & Production + Stock Audit PDF Flow
  MANUFACTURING: {
    SEND_DRAWING_TO_STOCK: (workflowId) => `/manufacturing/drawing/${workflowId}/send-to-stock-admin`,
    STOCK_AUDIT_PROJECTS: '/manufacturing/stock-audit/projects',
    UPLOAD_STOCK_PDF: (workflowId) => `/manufacturing/stock-audit/${workflowId}/upload`,
    ACCOUNTANT_PDF_ACTION: (workflowId) => `/manufacturing/stock-audit/${workflowId}/accountant-action`,
    JOBS: '/manufacturing/jobs',
    JOB_BY_ID: (id) => `/manufacturing/jobs/${id}`,
    DOWNLOAD_PDF: (id) => `/manufacturing/jobs/${id}/download-pdf`,
    UPDATE_MATERIALS: (id) => `/manufacturing/jobs/${id}/materials`,
    UPDATE_WORK_TRACKING: (id) => `/manufacturing/jobs/${id}/work-tracking`,
    ADD_NOTE: (id) => `/manufacturing/jobs/${id}/notes`,
    RESOLVE_NOTE: (id, noteId) => `/manufacturing/jobs/${id}/notes/${noteId}/resolve`,
    TEAM_NOTES: '/manufacturing/team-notes',
    SEND_TO_QC: (id) => `/manufacturing/jobs/${id}/send-to-qc`
  },

  // 07. Quality & Testing
  QUALITY: {
    INSPECTIONS: '/quality/inspections',
    UPDATE_TEST_CHECK: (id) => `/quality/inspections/${id}/test-check`,
    ADD_NOTE: (id) => `/quality/inspections/${id}/notes`,
    RESOLVE_NOTE: (id, noteId) => `/quality/inspections/${id}/notes/${noteId}/resolve`,
    RELEASE: (id) => `/quality/inspections/${id}/release`
  },

  // 08. Dispatch & Delivery
  DELIVERY: {
    DISPATCHES: '/delivery/dispatches',
    UPDATE_DISPATCH: (id) => `/delivery/dispatches/${id}`,
    ACCOUNTANT_PAYMENT_SUBMIT: (inspectionId) => `/delivery/accountant-payment-submit/${inspectionId}`,
    ADMIN_PAYMENT_ACTION: (inspectionId) => `/delivery/admin-payment-action/${inspectionId}`,
    ACCOUNTANT_DISPATCH: (inspectionId) => `/delivery/accountant-dispatch/${inspectionId}`
  },

  // 09. Installation & Services
  INSTALLATION: {
    JOBS: '/installation/jobs',
    UPDATE_JOB: (id) => `/installation/jobs/${id}`,
    UPLOAD_PHOTO: (id) => `/installation/jobs/${id}/photos`,
    AFTER_SALES: '/installation/after-sales',
    UPDATE_AFTER_SALES: (id) => `/installation/after-sales/${id}`,
    ADD_TICKET: (id) => `/installation/after-sales/${id}/tickets`,
    RESOLVE_TICKET: (id, ticketId) => `/installation/after-sales/${id}/tickets/${ticketId}/resolve`,
    ADD_SUPPORT_LOG: (id) => `/installation/after-sales/${id}/logs`
  }
};

