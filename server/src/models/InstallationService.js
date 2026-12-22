import mongoose from 'mongoose';

const installationStageSchema = new mongoose.Schema({
  stageNumber: { type: String, required: true },
  stageCode: { type: String, required: true },
  stageName: { type: String, required: true },
  badgeLabel: { type: String, default: '' },
  status: {
    type: String,
    enum: ['Pending', 'In Progress', 'Completed'],
    default: 'Pending'
  },
  completedAt: { type: Date, default: null },
  completedBy: { type: String, default: '' },
  remarks: { type: String, default: '' }
});

const sparePartSchema = new mongoose.Schema({
  itemName: { type: String, required: true, trim: true },
  requiredQty: { type: Number, default: 1, min: 0 },
  issuedQty: { type: Number, default: 0, min: 0 },
  balanceQty: { type: Number, default: 1, min: 0 }
});

const sitePhotoSchema = new mongoose.Schema({
  url: { type: String, required: true },
  caption: { type: String, default: '' },
  uploadedAt: { type: Date, default: Date.now },
  uploadedBy: { type: String, default: '' }
});

const installationServiceSchema = new mongoose.Schema(
  {
    serviceJobNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    deliveryDispatchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DeliveryDispatch',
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

    serviceType: {
      type: String,
      enum: [
        'Installation & Commissioning',
        'Breakdown Service',
        'Preventive Maintenance (PM)',
        'Annual Maintenance Contract (AMC)',
        'Technical Support'
      ],
      default: 'Installation & Commissioning'
    },
    siteLocation: { type: String, default: '' },
    assignedTeam: { type: String, default: 'Senthil Nathan (Site Team Lead)' },
    scheduleDate: { type: Date, default: null },

    status: {
      type: String,
      enum: ['Planned', 'In Progress', 'Testing', 'Handover Completed', 'Under AMC', 'Closed'],
      default: 'Planned',
      index: true
    },

    stages: {
      type: [installationStageSchema],
      default: [
        { stageNumber: '01', stageCode: 'PLANNING', stageName: 'Installation Planning', badgeLabel: 'Plan Approved', status: 'Pending' },
        { stageNumber: '02', stageCode: 'SITE_PREP', stageName: 'Site Preparation', badgeLabel: 'Site Ready', status: 'Pending' },
        { stageNumber: '03', stageCode: 'EXECUTION', stageName: 'Installation Execution', badgeLabel: 'Installation In Progress', status: 'Pending' },
        { stageNumber: '04', stageCode: 'COMMISSIONING', stageName: 'Testing & Commissioning', badgeLabel: 'Commissioned', status: 'Pending' },
        { stageNumber: '05', stageCode: 'HANDOVER', stageName: 'Customer Handover', badgeLabel: 'Handover Completed', status: 'Pending' }
      ]
    },

    spareParts: { type: [sparePartSchema], default: [] },
    sitePhotos: { type: [sitePhotoSchema], default: [] },

    amcSchedule: {
      isAmcActive: { type: Boolean, default: false },
      nextVisitDate: { type: Date, default: null },
      visitType: { type: String, enum: ['PM', 'AMC'], default: 'PM' },
      visitStatus: { type: String, enum: ['Scheduled', 'Pending', 'Overdue', 'Completed'], default: 'Scheduled' },
      remarks: { type: String, default: '' }
    },

    remarks: { type: String, default: '' },
    handoverCompletedAt: { type: Date, default: null },
    handoverBy: { type: String, default: '' },
    updatedByName: { type: String, default: '' }
  },
  { timestamps: true }
);

export const InstallationService = mongoose.model('InstallationService', installationServiceSchema);
