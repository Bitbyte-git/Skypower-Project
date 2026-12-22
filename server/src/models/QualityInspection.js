import mongoose from 'mongoose';

const qcNoteSchema = new mongoose.Schema({
  content: { type: String, required: true, trim: true },
  targetTeam: {
    type: String,
    enum: ['MANUFACTURING', 'STOCK_ADMIN', 'ACCOUNTANT', 'ENGINEERING', 'ADMIN', 'GENERAL'],
    default: 'MANUFACTURING'
  },
  priority: {
    type: String,
    enum: ['Low', 'Normal', 'High', 'Urgent'],
    default: 'Normal'
  },
  isReassignment: { type: Boolean, default: false },
  addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  addedByName: { type: String, default: '' },
  addedByRole: { type: String, default: '' },
  addedAt: { type: Date, default: Date.now },
  isResolved: { type: Boolean, default: false },
  resolvedAt: { type: Date, default: null },
  resolvedBy: { type: String, default: '' }
});

const testCheckSchema = new mongoose.Schema({
  testName: { type: String, required: true },
  testCode: { type: String, required: true },
  status: {
    type: String,
    enum: ['Pending', 'In Progress', 'Passed', 'Failed', 'Retesting'],
    default: 'Pending'
  },
  readings: { type: String, default: '' },
  remarks: { type: String, default: '' },
  testedAt: { type: Date, default: null },
  testedBy: { type: String, default: '' }
});

const qualityInspectionSchema = new mongoose.Schema(
  {
    qcNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    manufacturingJobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ManufacturingJob',
      required: false,
      default: null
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

    // Handover message from Manufacturing
    handoverMessage: { type: String, default: '' },
    handedOverAt: { type: Date, default: Date.now },
    handedOverBy: { type: String, default: '' },

    // Test Checklist
    testChecks: {
      type: [testCheckSchema],
      default: [
        { testName: 'Visual & Mechanical Inspection', testCode: 'VISUAL_MECH', status: 'Pending' },
        { testName: 'Insulation Resistance (IR / Megger) Test', testCode: 'IR_TEST', status: 'Pending' },
        { testName: 'High Voltage (HV) Dielectric Test', testCode: 'HV_TEST', status: 'Pending' },
        { testName: 'Functional & Control Interlock Test', testCode: 'FUNC_TEST', status: 'Pending' },
        { testName: 'Protection Relay & Metering Calibration', testCode: 'RELAY_TEST', status: 'Pending' },
        { testName: 'Final QC Release Sign-Off', testCode: 'FINAL_RELEASE', status: 'Pending' }
      ]
    },

    status: {
      type: String,
      enum: [
        'Pending Inspection',
        'Testing in Progress',
        'Rework / Reassigned',
        'Retesting',
        'Sent to Accountant',
        'QC Passed & Released'
      ],
      default: 'Pending Inspection',
      index: true
    },

    accountantClearedAt: { type: Date, default: null },
    accountantClearedBy: { type: String, default: '' },

    // Final Payment Proof uploaded by Accountant -> Admin Approval (Screenshot saved in Cloudinary)
    finalPaymentProof: {
      amountCollected: { type: Number, default: 0 },
      paymentMode: { type: String, default: 'RTGS' },
      referenceNumber: { type: String, default: '' },
      bankName: { type: String, default: '' },
      remarks: { type: String, default: '' },
      screenshotUrl: { type: String, default: '' },
      screenshotPublicId: { type: String, default: '' },
      screenshotStorage: { type: String, default: 'local' },
      submittedAt: { type: Date, default: null },
      submittedBy: { type: String, default: '' },
      adminStatus: {
        type: String,
        enum: ['Pending Upload', 'Pending Admin Clearance', 'Approved', 'Rejected'],
        default: 'Pending Upload'
      },
      adminReviewedAt: { type: Date, default: null },
      adminReviewedBy: { type: String, default: '' },
      adminRemarks: { type: String, default: '' }
    },

    overallPassPercent: { type: Number, default: 0, min: 0, max: 100 },

    // Reassignment tracking
    reassignedToTeam: { type: String, default: '' },
    reassignmentReason: { type: String, default: '' },
    reassignedAt: { type: Date, default: null },
    reassignedBy: { type: String, default: '' },

    // Final release tracking
    releasedAt: { type: Date, default: null },
    releasedBy: { type: String, default: '' },
    releaseRemarks: { type: String, default: '' },

    // Defect / Team notes
    notes: { type: [qcNoteSchema], default: [] },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
);

export const QualityInspection = mongoose.model('QualityInspection', qualityInspectionSchema);
