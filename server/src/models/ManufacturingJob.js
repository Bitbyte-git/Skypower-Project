import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema({
  content: { type: String, required: true, trim: true },
  targetTeam: {
    type: String,
    enum: ['STOCK_ADMIN', 'ACCOUNTANT', 'ENGINEERING', 'ADMIN', 'GENERAL'],
    default: 'GENERAL'
  },
  priority: {
    type: String,
    enum: ['Low', 'Normal', 'High', 'Urgent'],
    default: 'Normal'
  },
  addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  addedByName: { type: String, default: '' },
  addedByRole: { type: String, default: '' },
  addedAt: { type: Date, default: Date.now },
  isResolved: { type: Boolean, default: false },
  resolvedAt: { type: Date, default: null },
  resolvedBy: { type: String, default: '' }
});

const workStageSchema = new mongoose.Schema({
  stageName: { type: String, required: true },
  stageCode: { type: String, required: true },
  status: {
    type: String,
    enum: ['Not Started', 'In Progress', 'Completed', 'On Hold', 'Skipped'],
    default: 'Not Started'
  },
  startedAt: { type: Date, default: null },
  completedAt: { type: Date, default: null },
  completedBy: { type: String, default: '' },
  remarks: { type: String, default: '' },
  progressPercent: { type: Number, default: 0, min: 0, max: 100 }
});

const manufacturingJobSchema = new mongoose.Schema(
  {
    jobNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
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

    // Stock Audit PDF dispatched by accountant
    stockAuditPdfUrl: { type: String, default: '' },
    stockAuditPdfName: { type: String, default: '' },
    stockAuditPdfDispatchedAt: { type: Date, default: null },
    stockAuditPdfDispatchedBy: { type: String, default: '' },      // Accountant name
    stockAuditPdfDispatchedByRole: { type: String, default: '' },

    // Material receipt status
    materialsReceived: {
      type: String,
      enum: ['Pending', 'Partially Received', 'Fully Received', 'Issue Reported'],
      default: 'Pending'
    },
    materialsReceivedAt: { type: Date, default: null },
    materialsReceivedBy: { type: String, default: '' },
    materialsRemarks: { type: String, default: '' },

    // Work Stages Tracking
    workStages: {
      type: [workStageSchema],
      default: [
        { stageName: 'Enclosure Fabrication',   stageCode: 'ENCLOSURE_FAB',   status: 'Not Started', progressPercent: 0 },
        { stageName: 'Enclosure Preparation',   stageCode: 'ENCLOSURE_PREP',  status: 'Not Started', progressPercent: 0 },
        { stageName: 'Component Mounting',       stageCode: 'COMP_MOUNTING',   status: 'Not Started', progressPercent: 0 },
        { stageName: 'Busbar Work',              stageCode: 'BUSBAR',          status: 'Not Started', progressPercent: 0 },
        { stageName: 'Wiring',                   stageCode: 'WIRING',          status: 'Not Started', progressPercent: 0 },
        { stageName: 'Panel Assembly',           stageCode: 'ASSEMBLY',        status: 'Not Started', progressPercent: 0 },
        { stageName: 'Internal Inspection',      stageCode: 'INSPECTION',      status: 'Not Started', progressPercent: 0 },
        { stageName: 'Production Handover',      stageCode: 'HANDOVER',        status: 'Not Started', progressPercent: 0 }
      ]
    },

    // Overall job status
    status: {
      type: String,
      enum: ['Pending', 'PDF Downloaded', 'In Production', 'On Hold', 'Completed', 'Dispatched to QC'],
      default: 'Pending',
      index: true
    },

    overallProgressPercent: { type: Number, default: 0, min: 0, max: 100 },
    currentStage: { type: String, default: 'Pending Material Receipt' },

    // Priority
    priority: {
      type: String,
      enum: ['Low', 'Normal', 'High', 'Urgent'],
      default: 'Normal'
    },

    // Dates
    targetCompletionDate: { type: Date, default: null },
    productionStartedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },

    // Assigned team member
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    assignedToName: { type: String, default: '' },

    // PDF download tracking
    pdfDownloadedAt: { type: Date, default: null },
    pdfDownloadedBy: { type: String, default: '' },

    // Notes to other teams
    notes: { type: [noteSchema], default: [] },

    // Created/updated by
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdByName: { type: String, default: '' }
  },
  { timestamps: true }
);

manufacturingJobSchema.index({ status: 1, projectTrackingId: 1 });

export const ManufacturingJob = mongoose.model('ManufacturingJob', manufacturingJobSchema);
