import mongoose from 'mongoose';

const workflowHistorySchema = new mongoose.Schema(
  {
    workflowId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProjectWorkflow',
      required: true,
      index: true
    },
    enquiryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Enquiry',
      required: true,
      index: true
    },
    projectTrackingId: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    departmentCode: {
      type: String,
      required: true
    },
    departmentName: {
      type: String,
      required: true
    },
    action: {
      type: String,
      enum: [
        'Submitted',
        'Forwarded',
        'Accepted',
        'Rejected',
        'Returned',
        'Resubmitted',
        'Completed',
        'Drawing Uploaded',
        'Drawing Submitted to Execution',
        'Drawing Verified & Approved by Execution',
        'Drawing Revision Requested by Execution',
        'Approved Drawing Sent to Sales',
        'Drawing Rejected by Sales',
        'Drawing Reassigned to Engineer',
        'Drawing Sent to Customer',
        'Customer Accepted & Moved to Execution',
        'Execution Checklist Completed & Moved to PO Team',
        'Material List PDF Sent to Execution',
        'Current Inventory Price Sent to Admin',
        'Admin Generated New Quotation to Sales',
        'Sales Moved Quotation to Client',
        'Client Approved Quotation Sent to Admin',
        'Admin Forwarded Approved Quotation to PO Team',
        'Project, Drawing & Material List Sent to Assembly',
        'Assembly Status Updated',
        'Assembly Completed & Submitted to QC',
        'QC Status Updated',
        'QC Completed & Submitted to Sales',
        'Sales Handover PDF Sent to Installation & Service',
        'Verified',
        'Accepted & Forwarded to Advance Payment',
        'Accepted & Forwarded to Execution',
        'Re-Accepted & Forwarded to Execution',
        'Verified & Moved to Drawing Engineer',
        'Re-Accepted & Forwarded',
        'Drawing PDF Sent to Stock Admin',
        'Stock Audit PDF Uploaded',
        'Stock Audit PDF Rejected',
        'Dispatched to Manufacturing',
        'Dispatched to QC',
        'QC Reassigned',
        'QC Passed & Released',
        'Dispatched for Delivery',
        'Delivered',
        'Installation Status Updated',
        'Installation Handover Completed'
      ],
      required: true
    },
    actionBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    actionByName: {
      type: String,
      default: ''
    },
    actionByRole: {
      type: String,
      default: ''
    },
    previousStatus: {
      type: String,
      default: ''
    },
    newStatus: {
      type: String,
      default: ''
    },
    remarks: {
      type: String,
      default: ''
    },
    rejectionReason: {
      type: String,
      default: ''
    },
    attachmentUrl: {
      type: String,
      default: null
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false }
  }
);

workflowHistorySchema.index({ workflowId: 1, createdAt: 1 });
workflowHistorySchema.index({ projectTrackingId: 1, createdAt: 1 });

export const WorkflowHistory = mongoose.model('WorkflowHistory', workflowHistorySchema);

