import mongoose from 'mongoose';
import { PROJECT_WORKFLOW_STATUSES } from '../constants/statuses.js';

const projectWorkflowSchema = new mongoose.Schema(
  {
    projectTrackingId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    jobId: {
      type: String,
      trim: true,
      index: true
    },
    enquiryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Enquiry',
      required: true,
      unique: true,
      index: true
    },
    currentDepartmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department'
    },
    currentDepartmentCode: {
      type: String,
      default: 'SALES',
      trim: true
    },
    currentDepartmentSequence: {
      type: Number,
      default: 1,
      min: 1,
      max: 10
    },
    overallStatus: {
      type: String,
      enum: Object.values(PROJECT_WORKFLOW_STATUSES),
      default: PROJECT_WORKFLOW_STATUSES.DRAFT,
      required: true,
      index: true
    },
    lastRejectedDepartmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null
    },
    lastRejectedDepartmentCode: {
      type: String,
      default: null
    },
    rejectionReason: {
      type: String,
      default: null
    },
    rejectionRemarks: {
      type: String,
      default: null
    },
    rejectedAt: {
      type: Date,
      default: null
    },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    resubmittedAt: {
      type: Date,
      default: null
    },
    managerReviewedAt: {
      type: Date,
      default: null
    },
    managerForwardedAt: {
      type: Date,
      default: null
    },
    completedAt: {
      type: Date,
      default: null
    },
    completionPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    executionDetails: {
      status: {
        type: String,
        enum: ['Not Started', 'Pending Execution', 'In Execution', 'Cleared', 'Returned'],
        default: 'Not Started'
      },
      assignedAt: { type: Date, default: null },
      assignedByName: { type: String, default: '' },
      updatedAt: { type: Date, default: null },
      updatedByName: { type: String, default: '' },
      remarks: { type: String, default: '' },
      clearedAt: { type: Date, default: null },
      poChecklist: {
        customerApprovedDrawing: { type: Boolean, default: false },
        receiptOfProject: { type: Boolean, default: false },
        mfc: { type: Boolean, default: false },
        completedAt: { type: Date, default: null },
        completedByName: { type: String, default: '' },
        remarks: { type: String, default: '' }
      },
      sentToPOAfterDrawingAt: { type: Date, default: null },
      sentToPOAfterDrawingByName: { type: String, default: '' },
      materialListPdfUrl: { type: String, default: '' },
      materialListPdfName: { type: String, default: '' },
      materialListUploadedAt: { type: Date, default: null },
      materialListUploadedByName: { type: String, default: '' },
      materialListSentToExecutionAt: { type: Date, default: null },
      materialListSentToExecutionByName: { type: String, default: '' },
      materialListRemarks: { type: String, default: '' }
    },
    assemblyDetails: {
      status: {
        type: String,
        enum: ['Not Started', 'Pending Assembly', 'In Assembly', 'Completed'],
        default: 'Not Started'
      },
      sentAt: { type: Date, default: null },
      sentByName: { type: String, default: '' },
      remarks: { type: String, default: '' },
      updatedAt: { type: Date, default: null },
      updatedByName: { type: String, default: '' },
      completedAt: { type: Date, default: null },
      submittedToQCAt: { type: Date, default: null },
      submittedToQCByName: { type: String, default: '' }
    },
    qcDetails: {
      status: {
        type: String,
        enum: ['Not Started', 'Started', 'In Progress', 'Completed'],
        default: 'Not Started'
      },
      remarks: { type: String, default: '' },
      updatedAt: { type: Date, default: null },
      updatedByName: { type: String, default: '' },
      completedAt: { type: Date, default: null },
      submittedToSalesAt: { type: Date, default: null },
      submittedToSalesByName: { type: String, default: '' }
    },
    salesInstallationHandover: {
      pdfUrl: { type: String, default: '' },
      pdfName: { type: String, default: '' },
      uploadedAt: { type: Date, default: null },
      uploadedByName: { type: String, default: '' },
      sentAt: { type: Date, default: null },
      sentByName: { type: String, default: '' },
      remarks: { type: String, default: '' }
    },
    installationDetails: {
      status: {
        type: String,
        enum: ['Not Started', 'Started', 'Working', 'Completed'],
        default: 'Not Started'
      },
      remarks: { type: String, default: '' },
      updatedAt: { type: Date, default: null },
      updatedByName: { type: String, default: '' },
      completedAt: { type: Date, default: null }
    },
    advancePaymentDetails: {
      amount: { type: Number, default: 0 },
      percentage: { type: Number, default: 50 },
      paymentDate: { type: Date, default: null },
      paymentMode: { type: String, default: 'RTGS' },
      referenceNumber: { type: String, default: '' },
      bankName: { type: String, default: '' },
      status: {
        type: String,
        enum: ['Pending', 'Received', 'Cleared', 'Partially Received'],
        default: 'Pending'
      },
      clearedAt: { type: Date, default: null },
      clearedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      clearedByName: { type: String, default: '' },
      remarks: { type: String, default: '' }
    },
    drawingOADetails: {
      gaDrawingNumber: { type: String, default: '' },
      sldDrawingNumber: { type: String, default: '' },
      proformaInvoiceNumber: { type: String, default: '' },
      proformaInvoiceDate: { type: Date, default: null },
      orderAcknowledgementNumber: { type: String, default: '' },
      orderAcknowledgementDate: { type: Date, default: null },
      customerApprovalStatus: {
        type: String,
        enum: ['Pending Customer Approval', 'Approved with Code 1 (Clean)', 'Approved with Code 2 (Proceed with Comments)', 'Revision Required'],
        default: 'Approved with Code 1 (Clean)'
      },
      ctRatioConfirmed: { type: String, default: '' },
      targetDispatchDate: { type: Date, default: null },
      attachmentUrl: { type: String, default: '' },
      
      // Uploaded Drawing PDF & Admin Verification
      drawingPdfUrl: { type: String, default: '' },
      drawingPdfName: { type: String, default: '' },
      drawingPdfUploadedAt: { type: Date, default: null },
      drawingPdfUploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      drawingPdfUploadedByName: { type: String, default: '' },
      adminVerificationStatus: {
        type: String,
        enum: ['Pending Upload', 'Uploaded (Draft)', 'Pending Execution Verification', 'Pending Admin Verification', 'Sent to Stock Admin', 'Verified & Approved', 'Revision Required'],
        default: 'Pending Upload'
      },
      sentToStockAdminAt: { type: Date, default: null },
      sentToStockAdminBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      sentToStockAdminByName: { type: String, default: '' },
      sentToSalesAt: { type: Date, default: null },
      sentToSalesBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      sentToSalesByName: { type: String, default: '' },
      customerSubmittedAt: { type: Date, default: null },
      customerSubmittedByName: { type: String, default: '' },
      customerAcceptedAt: { type: Date, default: null },
      customerAcceptedByName: { type: String, default: '' },
      customerAcceptanceNotes: { type: String, default: '' },
      reassignedAt: { type: Date, default: null },
      reassignedByName: { type: String, default: '' },
      reassignedNote: { type: String, default: '' },
      adminVerifiedAt: { type: Date, default: null },
      adminVerifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      adminVerifiedByName: { type: String, default: '' },
      adminVerificationRemarks: { type: String, default: '' },

      approvedAt: { type: Date, default: null },
      approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      approvedByName: { type: String, default: '' },
      remarks: { type: String, default: '' }
    },
    stockAuditDetails: {
      stockAuditPdfUrl: { type: String, default: '' },
      stockAuditPdfName: { type: String, default: '' },
      stockAuditUploadedAt: { type: Date, default: null },
      stockAuditUploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      stockAuditUploadedByName: { type: String, default: '' },
      stockAuditStatus: {
        type: String,
        enum: [
          'Pending Upload',
          'Sent to Accountant',
          'Accepted by Accountant',
          'Rejected by Accountant',
          'Dispatched to Manufacturing'
        ],
        default: 'Pending Upload'
      },
      accountantReviewedAt: { type: Date, default: null },
      accountantReviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      accountantReviewedByName: { type: String, default: '' },
      accountantRemarks: { type: String, default: '' },
      dispatchedToManufacturingAt: { type: Date, default: null },
      manufacturingJobId: { type: mongoose.Schema.Types.ObjectId, ref: 'ManufacturingJob', default: null }
    }
  },
  {
    timestamps: true
  }
);

projectWorkflowSchema.index({ currentDepartmentSequence: 1 });
projectWorkflowSchema.index({ projectTrackingId: 1, overallStatus: 1 });

export const ProjectWorkflow = mongoose.model('ProjectWorkflow', projectWorkflowSchema);

