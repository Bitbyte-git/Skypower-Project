import mongoose from 'mongoose';

const serviceTicketSchema = new mongoose.Schema({
  ticketNumber: { type: String, required: true },
  issueType: {
    type: String,
    enum: ['Preventive Maintenance (PM)', 'Breakdown Service', 'Technical Support', 'Spare Parts Replacement'],
    default: 'Preventive Maintenance (PM)'
  },
  description: { type: String, required: true, trim: true },
  technicianName: { type: String, default: 'Senthil Nathan (Site Team Lead)' },
  reportedDate: { type: Date, default: Date.now },
  status: {
    type: String,
    enum: ['Open', 'In Progress', 'Resolved'],
    default: 'Open'
  },
  resolutionNotes: { type: String, default: '' },
  resolvedAt: { type: Date, default: null },
  resolvedBy: { type: String, default: '' }
});

const supportLogSchema = new mongoose.Schema({
  visitNumber: { type: Number, required: true },
  supportType: {
    type: String,
    enum: [
      'On-Site Visit',
      'Preventive Maintenance (PM)',
      'Breakdown Service',
      'Remote / Phone Support',
      'Spare Parts Replacement',
      'AMC Review / Update',
      'Ticket Update'
    ],
    default: 'On-Site Visit'
  },
  workDone: { type: String, required: true, trim: true },
  outcome: { type: String, default: '', trim: true },
  technicianName: { type: String, default: '' },
  supportDate: { type: Date, default: Date.now },
  loggedBy: { type: String, default: '' },
  loggedByRole: { type: String, default: '' }
}, { timestamps: true });

const afterSalesServiceSchema = new mongoose.Schema(
  {
    serviceContractNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    installationJobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InstallationService',
      required: true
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
    siteLocation: { type: String, default: '' },
    warrantyStartDate: { type: Date, default: Date.now },
    warrantyEndDate: {
      type: Date,
      default: () => new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
    },
    serviceStatus: {
      type: String,
      enum: ['Active Warranty', 'Under AMC', 'Expired / Closed'],
      default: 'Active Warranty',
      index: true
    },
    amcSchedule: {
      isAmcActive: { type: Boolean, default: false },
      nextVisitDate: { type: Date, default: null },
      visitType: { type: String, enum: ['PM', 'AMC'], default: 'PM' },
      visitStatus: { type: String, enum: ['Scheduled', 'Pending', 'Overdue', 'Completed'], default: 'Scheduled' },
      remarks: { type: String, default: '' }
    },
    serviceTickets: { type: [serviceTicketSchema], default: [] },
    supportLogs: { type: [supportLogSchema], default: [] },
    totalSupportCount: { type: Number, default: 0 },
    updatedByName: { type: String, default: '' }
  },
  { timestamps: true }
);

export const AfterSalesService = mongoose.model('AfterSalesService', afterSalesServiceSchema);
