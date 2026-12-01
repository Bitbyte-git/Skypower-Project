import mongoose from 'mongoose';

const deliveryDispatchSchema = new mongoose.Schema(
  {
    dispatchNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    qualityInspectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'QualityInspection',
      required: true
    },
    manufacturingJobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ManufacturingJob'
    },
    projectWorkflowId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProjectWorkflow',
      required: true
    },
    projectTrackingId: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    enquiryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Enquiry'
    },

    // Handover message from 07. Quality & Testing & Accountant Payment Clearance
    qcReleaseMessage: { type: String, default: '' },
    releasedBy: { type: String, default: '' },
    releasedAt: { type: Date, default: Date.now },

    accountantMessage: { type: String, default: '' },
    fullPaymentCollected: { type: Boolean, default: true },
    fullPaymentCollectedAt: { type: Date, default: null },
    fullPaymentCollectedBy: { type: String, default: '' },
    deliveryPdfUrl: { type: String, default: '' },
    deliveryPdfName: { type: String, default: '' },

    // Dispatch & Logistics tracking
    status: {
      type: String,
      enum: ['Ready for Dispatch', 'Packing & Loading', 'In Transit', 'Delivered'],
      default: 'Ready for Dispatch',
      index: true
    },
    transporterName: { type: String, default: '' },
    vehicleNumber: { type: String, default: '' },
    lrDocketNumber: { type: String, default: '' },
    dispatchedAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    deliveryRemarks: { type: String, default: '' },
    updatedByName: { type: String, default: '' }
  },
  { timestamps: true }
);

export const DeliveryDispatch = mongoose.model('DeliveryDispatch', deliveryDispatchSchema);
