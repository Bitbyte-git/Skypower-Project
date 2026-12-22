import { ManufacturingJob } from '../models/ManufacturingJob.js';
import { QualityInspection } from '../models/QualityInspection.js';
import { ProjectWorkflow } from '../models/ProjectWorkflow.js';
import { Department } from '../models/Department.js';
import { DepartmentApproval } from '../models/DepartmentApproval.js';
import { WorkflowHistory } from '../models/WorkflowHistory.js';
import { USER_ROLES } from '../constants/roles.js';
import { DEPARTMENT_APPROVAL_STATUSES } from '../constants/statuses.js';
import { uploadImageToCloudinary } from '../services/cloudinaryService.js';

const generateJobNumber = async () => {
  const year = new Date().getFullYear();
  const prefix = `JOB-${year}-`;
  const lastJob = await ManufacturingJob.findOne({ jobNumber: { $regex: `^${prefix}` } })
    .sort({ createdAt: -1 })
    .lean();
  let nextNum = 1;
  if (lastJob?.jobNumber) {
    const parts = lastJob.jobNumber.split('-');
    const parsed = parseInt(parts[2], 10);
    if (!Number.isNaN(parsed)) nextNum = parsed + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
};

const shouldMaskClientDetails = (role) => {
  return role === USER_ROLES.STOCK_ADMIN || role === USER_ROLES.MANUFACTURING;
};

const sanitizeEnquiryForRole = (enquiry, role) => {
  if (!enquiry) return null;
  const obj = typeof enquiry.toObject === 'function' ? enquiry.toObject() : { ...enquiry };
  if (shouldMaskClientDetails(role)) {
    delete obj.clientId;
    if (obj.clientSnapshot) {
      obj.clientSnapshot = { companyName: 'Confidential (Internal Project)' };
    }
  }
  return obj;
};

/**
 * 1. Get all project workflows for Stock Audit PDF upload (Stock Admin)
 *    & Accountant PDF acceptance -> dispatch to Manufacturing.
 */
export const getStockAuditProjects = async (req, res, next) => {
  try {
    const workflows = await ProjectWorkflow.find({})
      .populate({
        path: 'enquiryId',
        select: 'ern project products clientId clientSnapshot',
        populate: { path: 'clientId', select: 'companyName clientCode' }
      })
      .populate('stockAuditDetails.manufacturingJobId', 'jobNumber status overallProgressPercent materialsReceived')
      .sort({ updatedAt: -1 })
      .lean();

    const sanitized = workflows.map((wf) => ({
      ...wf,
      enquiryId: sanitizeEnquiryForRole(wf.enquiryId, req.user.role)
    }));

    return res.status(200).json({
      success: true,
      count: sanitized.length,
      projects: sanitized
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 2. Stock Admin uploads Stock Audit PDF (stored locally in /uploads/)
 *    and sends it to Accountant for acceptance.
 */
export const uploadStockAuditPdf = async (req, res, next) => {
  try {
    const { workflowId } = req.params;
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please attach a Stock Audit PDF file before submitting to Accountant.'
      });
    }

    const workflow = await ProjectWorkflow.findById(workflowId);
    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    const currentAuditStatus = workflow.stockAuditDetails?.stockAuditStatus;
    if (
      currentAuditStatus &&
      currentAuditStatus !== 'Pending Upload' &&
      currentAuditStatus !== 'Rejected by Accountant'
    ) {
      return res.status(400).json({
        success: false,
        message: `Stock Audit PDF has already been ${currentAuditStatus}. It can only be re-uploaded if rejected by the Accountant.`
      });
    }

    const cloudRes = await uploadImageToCloudinary(
      req.file.path,
      req.file.filename,
      'skypower_erp/stock_audit_pdfs'
    );
    const pdfUrl = cloudRes.url;
    const pdfName = req.file.originalname;

    workflow.stockAuditDetails = {
      ...(workflow.stockAuditDetails?.toObject ? workflow.stockAuditDetails.toObject() : workflow.stockAuditDetails || {}),
      stockAuditPdfUrl: pdfUrl,
      stockAuditPdfName: pdfName,
      stockAuditUploadedAt: new Date(),
      stockAuditUploadedBy: req.user._id,
      stockAuditUploadedByName: req.user.name,
      stockAuditStatus: 'Sent to Accountant'
    };

    await workflow.save();

    await WorkflowHistory.create({
      workflowId: workflow._id,
      enquiryId: workflow.enquiryId,
      projectTrackingId: workflow.projectTrackingId,
      departmentCode: 'STOCK_ADMIN',
      departmentName: 'Stores & Stock Admin',
      action: 'Stock Audit PDF Uploaded',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus: workflow.overallStatus,
      newStatus: workflow.overallStatus,
      remarks: `Stock Audit PDF (${pdfName}) uploaded by ${req.user.name} and sent to Accountant.`
    });

    return res.status(200).json({
      success: true,
      message: 'Stock Audit PDF uploaded and sent to Accountant for acceptance.',
      stockAuditDetails: workflow.stockAuditDetails
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 3. Accountant accepts (or rejects) the Stock Admin PDF.
 *    When ACCEPTED, automatically dispatches PDF & creates a ManufacturingJob
 *    for the Manufacturing & Production team.
 */
export const accountantStockPdfAction = async (req, res, next) => {
  try {
    const { workflowId } = req.params;
    const { action, remarks, priority, targetCompletionDate } = req.body;

    if (!['ACCEPT', 'REJECT'].includes(action)) {
      return res.status(400).json({
        success: false,
        message: "Action must be 'ACCEPT' or 'REJECT'."
      });
    }

    const workflow = await ProjectWorkflow.findById(workflowId);
    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    const audit = workflow.stockAuditDetails || {};
    if (!audit.stockAuditPdfUrl) {
      return res.status(400).json({
        success: false,
        message: 'No Stock Admin PDF has been uploaded for this project yet.'
      });
    }

    if (action === 'REJECT') {
      workflow.stockAuditDetails.stockAuditStatus = 'Rejected by Accountant';
      workflow.stockAuditDetails.accountantReviewedAt = new Date();
      workflow.stockAuditDetails.accountantReviewedBy = req.user._id;
      workflow.stockAuditDetails.accountantReviewedByName = req.user.name;
      workflow.stockAuditDetails.accountantRemarks = remarks || 'Returned to Stock Admin for revision.';
      await workflow.save();

      await WorkflowHistory.create({
        workflowId: workflow._id,
        enquiryId: workflow.enquiryId,
        projectTrackingId: workflow.projectTrackingId,
        departmentCode: 'ACCOUNTANT',
        departmentName: 'Accounts & Finance',
        action: 'Stock Audit PDF Rejected',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus: workflow.overallStatus,
        newStatus: workflow.overallStatus,
        remarks: workflow.stockAuditDetails.accountantRemarks
      });

      return res.status(200).json({
        success: true,
        message: 'Stock Audit PDF rejected and returned to Stock Admin.',
        stockAuditDetails: workflow.stockAuditDetails
      });
    }

    // ACCEPT -> Dispatch to Manufacturing & Production
    let job = await ManufacturingJob.findOne({ projectWorkflowId: workflow._id });
    if (!job) {
      const existingJobId = workflow.jobId;
      const isJobTaken = existingJobId ? await ManufacturingJob.exists({ jobNumber: existingJobId }) : false;
      const jobNumber = existingJobId && !isJobTaken ? existingJobId : await generateJobNumber();
      job = await ManufacturingJob.create({
        jobNumber,
        projectWorkflowId: workflow._id,
        projectTrackingId: workflow.projectTrackingId,
        enquiryId: workflow.enquiryId,
        stockAuditPdfUrl: audit.stockAuditPdfUrl,
        stockAuditPdfName: audit.stockAuditPdfName,
        stockAuditPdfDispatchedAt: new Date(),
        stockAuditPdfDispatchedBy: req.user.name,
        stockAuditPdfDispatchedByRole: req.user.role,
        priority: priority || 'Normal',
        targetCompletionDate: targetCompletionDate || null,
        status: 'Pending',
        createdBy: req.user._id,
        createdByName: req.user.name
      });
    } else {
      job.stockAuditPdfUrl = audit.stockAuditPdfUrl;
      job.stockAuditPdfName = audit.stockAuditPdfName;
      job.stockAuditPdfDispatchedAt = new Date();
      job.stockAuditPdfDispatchedBy = req.user.name;
      job.stockAuditPdfDispatchedByRole = req.user.role;
      if (priority) job.priority = priority;
      if (targetCompletionDate) job.targetCompletionDate = targetCompletionDate;
      await job.save();
    }

    workflow.stockAuditDetails.stockAuditStatus = 'Dispatched to Manufacturing';
    workflow.stockAuditDetails.accountantReviewedAt = new Date();
    workflow.stockAuditDetails.accountantReviewedBy = req.user._id;
    workflow.stockAuditDetails.accountantReviewedByName = req.user.name;
    workflow.stockAuditDetails.accountantRemarks = remarks || 'Accepted by Accountant and dispatched to Manufacturing & Production.';
    workflow.stockAuditDetails.dispatchedToManufacturingAt = new Date();
    workflow.stockAuditDetails.manufacturingJobId = job._id;

    // Advance ProjectWorkflow to Stage 6 (Manufacturing & Production) so tracking updates in real time
    if (workflow.currentDepartmentSequence <= 5) {
      const dept6 = await Department.findOne({ sequenceNumber: 6 });
      workflow.currentDepartmentSequence = 6;
      if (dept6) {
        workflow.currentDepartmentId = dept6._id;
        workflow.currentDepartmentCode = dept6.departmentCode;
      }
      workflow.completionPercentage = Math.max(workflow.completionPercentage || 0, 60);

      await DepartmentApproval.findOneAndUpdate(
        { workflowId: workflow._id, departmentSequence: 5 },
        {
          status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
          remarks: workflow.stockAuditDetails.accountantRemarks
        }
      );
      await DepartmentApproval.findOneAndUpdate(
        { workflowId: workflow._id, departmentSequence: 6 },
        {
          status: DEPARTMENT_APPROVAL_STATUSES.PENDING
        }
      );
    }

    await workflow.save();

    await WorkflowHistory.create({
      workflowId: workflow._id,
      enquiryId: workflow.enquiryId,
      projectTrackingId: workflow.projectTrackingId,
      departmentCode: 'ACCOUNTANT',
      departmentName: 'Accounts & Finance',
      action: 'Dispatched to Manufacturing',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus: workflow.overallStatus,
      newStatus: workflow.overallStatus,
      remarks: `Accountant accepted Stock PDF (${audit.stockAuditPdfName}) and dispatched Job ${job.jobNumber} to Manufacturing & Production.`
    });

    return res.status(200).json({
      success: true,
      message: `Stock PDF accepted and dispatched to Manufacturing & Production (${job.jobNumber}).`,
      stockAuditDetails: workflow.stockAuditDetails,
      job
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 4. Get all Manufacturing Jobs (for Manufacturing Team, Admin, Manager, Accountant, Stock Admin)
 */
export const getManufacturingJobs = async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const filter = {};
    if (status && status !== 'ALL') {
      filter.status = status;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ jobNumber: regex }, { projectTrackingId: regex }];
    }

    const jobs = await ManufacturingJob.find(filter)
      .populate({
        path: 'enquiryId',
        select: 'ern project products clientId clientSnapshot',
        populate: { path: 'clientId', select: 'companyName clientCode' }
      })
      .populate('projectWorkflowId', 'projectTrackingId currentDepartmentSequence currentDepartmentCode overallStatus drawingOADetails')
      .sort({ updatedAt: -1 })
      .lean();

    const sanitized = jobs.map((job) => ({
      ...job,
      enquiryId: sanitizeEnquiryForRole(job.enquiryId, req.user.role)
    }));

    const stats = {
      total: sanitized.length,
      pending: sanitized.filter((j) => j.status === 'Pending' || j.status === 'PDF Downloaded').length,
      inProduction: sanitized.filter((j) => j.status === 'In Production').length,
      onHold: sanitized.filter((j) => j.status === 'On Hold').length,
      completed: sanitized.filter((j) => j.status === 'Completed' || j.status === 'Dispatched to QC').length,
      openIssues: sanitized.reduce(
        (acc, j) => acc + (j.notes || []).filter((n) => !n.isResolved).length,
        0
      )
    };

    return res.status(200).json({
      success: true,
      stats,
      jobs: sanitized
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 5. Get single Manufacturing Job by ID
 */
export const getManufacturingJobById = async (req, res, next) => {
  try {
    const job = await ManufacturingJob.findById(req.params.id)
      .populate({
        path: 'enquiryId',
        select: 'ern project products clientId clientSnapshot',
        populate: { path: 'clientId', select: 'companyName clientCode' }
      })
      .populate('projectWorkflowId', 'projectTrackingId currentDepartmentSequence currentDepartmentCode overallStatus drawingOADetails')
      .lean();

    if (!job) {
      return res.status(404).json({ success: false, message: 'Manufacturing job not found.' });
    }

    job.enquiryId = sanitizeEnquiryForRole(job.enquiryId, req.user.role);
    return res.status(200).json({ success: true, job });
  } catch (err) {
    next(err);
  }
};

/**
 * 6. Record PDF download by Manufacturing & Production team
 */
export const recordPdfDownload = async (req, res, next) => {
  try {
    const job = await ManufacturingJob.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Manufacturing job not found.' });
    }
    if (job.status === 'Dispatched to QC') {
      return res.status(400).json({
        success: false,
        message: 'Job has been dispatched to 07. Quality & Testing and is locked unless reassigned back by QC.'
      });
    }

    job.pdfDownloadedAt = new Date();
    job.pdfDownloadedBy = req.user.name;
    if (job.status === 'Pending') {
      job.status = 'PDF Downloaded';
      job.currentStage = 'PDF Downloaded — Ready to Start';
    }
    await job.save();

    return res.status(200).json({
      success: true,
      message: 'PDF download recorded.',
      stockAuditPdfUrl: job.stockAuditPdfUrl,
      stockAuditPdfName: job.stockAuditPdfName,
      job
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 7. Update Material Receipt status
 */
export const updateMaterialReceipt = async (req, res, next) => {
  try {
    const { materialsReceived, materialsRemarks } = req.body;
    const job = await ManufacturingJob.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Manufacturing job not found.' });
    }
    if (job.status === 'Dispatched to QC') {
      return res.status(400).json({
        success: false,
        message: 'Job has been dispatched to 07. Quality & Testing and is locked unless reassigned back by QC.'
      });
    }

    if (materialsReceived) job.materialsReceived = materialsReceived;
    if (materialsRemarks !== undefined) job.materialsRemarks = materialsRemarks;
    job.materialsReceivedAt = new Date();
    job.materialsReceivedBy = req.user.name;
    await job.save();

    return res.status(200).json({
      success: true,
      message: `Material receipt status updated to "${job.materialsReceived}".`,
      job
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 8. Update Work Tracking (individual stage or full workStages array + job status)
 */
export const updateWorkTracking = async (req, res, next) => {
  try {
    const { workStages, stageCode, stageStatus, stageProgress, stageRemarks, status, priority, assignedToName } = req.body;
    const job = await ManufacturingJob.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Manufacturing job not found.' });
    }
    if (job.status === 'Dispatched to QC') {
      return res.status(400).json({
        success: false,
        message: 'Job has been dispatched to 07. Quality & Testing and is locked unless reassigned back by QC.'
      });
    }

    if (Array.isArray(workStages)) {
      job.workStages = workStages;
    } else if (stageCode) {
      const stage = job.workStages.find((s) => s.stageCode === stageCode);
      if (!stage) {
        return res.status(404).json({ success: false, message: `Work stage '${stageCode}' not found.` });
      }
      if (stageStatus) {
        stage.status = stageStatus;
        if (stageStatus === 'In Progress' && !stage.startedAt) stage.startedAt = new Date();
        if (stageStatus === 'Completed') {
          stage.completedAt = new Date();
          stage.completedBy = req.user.name;
          stage.progressPercent = 100;
        }
      }
      if (stageProgress !== undefined && stageStatus !== 'Completed') {
        stage.progressPercent = Math.min(100, Math.max(0, Number(stageProgress)));
      }
      if (stageRemarks !== undefined) stage.remarks = stageRemarks;
    }

    // Recompute overall progress from active (non-skipped) stages
    const activeStages = job.workStages.filter((s) => s.status !== 'Skipped');
    if (activeStages.length > 0) {
      const sum = activeStages.reduce((acc, s) => acc + (s.status === 'Completed' ? 100 : (s.progressPercent || 0)), 0);
      job.overallProgressPercent = Math.round(sum / activeStages.length);
    }

    // Determine current stage label
    const inProgress = job.workStages.find((s) => s.status === 'In Progress');
    const nextPending = job.workStages.find((s) => s.status === 'Not Started');
    if (job.overallProgressPercent === 100) {
      job.currentStage = 'Manufacturing Completed';
    } else if (inProgress) {
      job.currentStage = inProgress.stageName;
    } else if (nextPending) {
      job.currentStage = `Next: ${nextPending.stageName}`;
    }

    if (status) {
      job.status = status;
    } else if (job.overallProgressPercent === 100) {
      job.status = 'Completed';
      job.completedAt = job.completedAt || new Date();
    } else if (job.workStages.some((s) => s.status === 'In Progress' || s.status === 'Completed')) {
      job.status = 'In Production';
      if (!job.productionStartedAt) job.productionStartedAt = new Date();
    }

    if (priority) job.priority = priority;
    if (assignedToName !== undefined) job.assignedToName = assignedToName;

    await job.save();

    return res.status(200).json({
      success: true,
      message: 'Work tracking updated successfully.',
      job
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 9. Add a note / issue directed to a particular team (visible to Admin & target team)
 */
export const addManufacturingNote = async (req, res, next) => {
  try {
    const { content, targetTeam, priority } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ success: false, message: 'Note content is required.' });
    }

    const job = await ManufacturingJob.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Manufacturing job not found.' });
    }
    if (job.status === 'Dispatched to QC') {
      return res.status(400).json({
        success: false,
        message: 'Job has been dispatched to 07. Quality & Testing and is locked unless reassigned back by QC.'
      });
    }

    job.notes.push({
      content: content.trim(),
      targetTeam: targetTeam || 'GENERAL',
      priority: priority || 'Normal',
      addedBy: req.user._id,
      addedByName: req.user.name,
      addedByRole: req.user.role,
      addedAt: new Date()
    });

    await job.save();

    return res.status(201).json({
      success: true,
      message: `Note sent to ${targetTeam || 'GENERAL'}.`,
      job
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 10. Resolve a note / issue
 */
export const resolveManufacturingNote = async (req, res, next) => {
  try {
    const { id, noteId } = req.params;
    const job = await ManufacturingJob.findById(id);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Manufacturing job not found.' });
    }

    const note = job.notes.id(noteId);
    if (!note) {
      return res.status(404).json({ success: false, message: 'Note not found.' });
    }

    note.isResolved = true;
    note.resolvedAt = new Date();
    note.resolvedBy = req.user.name;
    await job.save();

    return res.status(200).json({
      success: true,
      message: 'Note marked as resolved.',
      job
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 11. Design Engineer sends uploaded Drawing PDF to Stock Admin
 */
export const sendDrawingToStockAdmin = async (req, res, next) => {
  try {
    const { workflowId } = req.params;
    const workflow = await ProjectWorkflow.findById(workflowId);
    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    if (!workflow.drawingOADetails?.drawingPdfUrl) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a Drawing PDF before sending to Stock Admin.'
      });
    }

    workflow.drawingOADetails.adminVerificationStatus = 'Sent to Stock Admin';
    workflow.drawingOADetails.sentToStockAdminAt = new Date();
    workflow.drawingOADetails.sentToStockAdminBy = req.user._id;
    workflow.drawingOADetails.sentToStockAdminByName = req.user.name;

    // Mark Stage 4 (DRAWING) as Accepted
    await DepartmentApproval.findOneAndUpdate(
      { workflowId: workflow._id, departmentSequence: 4 },
      {
        status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
        reviewedBy: req.user._id,
        reviewedByName: req.user.name,
        reviewedAt: new Date(),
        remarks: `Drawing PDF (${workflow.drawingOADetails.drawingPdfName}) uploaded and sent to Stock Admin.`
      }
    );

    // Advance workflow from Stage 4 -> Stage 5 (Stock Admin / Procurement & BOM) if not already past Stage 4
    if (workflow.currentDepartmentSequence <= 4) {
      const dept5 = await Department.findOne({ sequenceNumber: 5 });
      if (dept5) {
        workflow.currentDepartmentId = dept5._id;
        workflow.currentDepartmentCode = dept5.departmentCode;
      } else {
        workflow.currentDepartmentCode = 'PROCUREMENT_BOM';
      }
      workflow.currentDepartmentSequence = 5;
      workflow.overallStatus = 'Under Department Review';
      workflow.completionPercentage = 50;

      await DepartmentApproval.findOneAndUpdate(
        { workflowId: workflow._id, departmentSequence: 5 },
        { status: DEPARTMENT_APPROVAL_STATUSES.PENDING }
      );
    }

    await workflow.save();

    await WorkflowHistory.create({
      workflowId: workflow._id,
      enquiryId: workflow.enquiryId,
      projectTrackingId: workflow.projectTrackingId,
      departmentCode: 'DRAWING',
      departmentName: 'Engineering & Drawing',
      action: 'Drawing PDF Sent to Stock Admin',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus: workflow.overallStatus,
      newStatus: workflow.overallStatus,
      remarks: `Drawing PDF (${workflow.drawingOADetails.drawingPdfName}) sent to Stock Admin by ${req.user.name}.`
    });

    return res.status(200).json({
      success: true,
      message: 'Drawing PDF sent to Stock Admin successfully.',
      drawingOADetails: workflow.drawingOADetails
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 12. Get Manufacturing Notes filtered for the logged-in team (Admin/Manager see all)
 */
export const getTeamNotes = async (req, res, next) => {
  try {
    const role = req.user.role;
    let targetTeams = null; // null = Admin/Manager sees all

    if (role === USER_ROLES.STOCK_ADMIN) {
      targetTeams = ['STOCK_ADMIN', 'GENERAL'];
    } else if (role === USER_ROLES.ACCOUNTANT) {
      targetTeams = ['ACCOUNTANT', 'GENERAL'];
    } else if (role === USER_ROLES.MANUFACTURING) {
      targetTeams = ['MANUFACTURING', 'GENERAL'];
    } else if (
      role === USER_ROLES.DESIGN_ENGINEER ||
      role === USER_ROLES.ENGINEERING_MANAGER ||
      role === USER_ROLES.ENGINEERING_REVIEWER
    ) {
      targetTeams = ['ENGINEERING', 'GENERAL'];
    }

    const [jobs, inspections] = await Promise.all([
      ManufacturingJob.find({ 'notes.0': { $exists: true } })
        .select('jobNumber projectTrackingId notes')
        .sort({ updatedAt: -1 })
        .lean(),
      QualityInspection.find({ 'notes.0': { $exists: true } })
        .select('qcNumber projectTrackingId notes')
        .sort({ updatedAt: -1 })
        .lean()
    ]);

    const notes = [];
    // Manufacturing team should only see incoming notes from Quality & Testing, not its own outgoing notes
    if (role !== USER_ROLES.MANUFACTURING) {
      for (const job of jobs) {
        for (const n of job.notes || []) {
          if (targetTeams && !targetTeams.includes(n.targetTeam)) continue;
          notes.push({
            ...n,
            sourceType: 'MANUFACTURING',
            jobId: job._id,
            jobNumber: job.jobNumber,
            projectTrackingId: job.projectTrackingId
          });
        }
      }
    }

    for (const ins of inspections) {
      for (const n of ins.notes || []) {
        if (targetTeams && !targetTeams.includes(n.targetTeam)) continue;
        notes.push({
          ...n,
          sourceType: 'QUALITY',
          inspectionId: ins._id,
          jobNumber: ins.qcNumber,
          projectTrackingId: ins.projectTrackingId
        });
      }
    }

    notes.sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));

    return res.status(200).json({
      success: true,
      count: notes.length,
      notes
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 13. Manufacturing completes project & sends handover message to 07. Quality & Testing
 */
export const sendJobToQC = async (req, res, next) => {
  try {
    const { handoverMessage } = req.body;
    const job = await ManufacturingJob.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Manufacturing job not found.' });
    }
    if (job.status === 'Dispatched to QC') {
      return res.status(400).json({
        success: false,
        message: 'Job has been dispatched to 07. Quality & Testing and is locked unless reassigned back by QC.'
      });
    }

    job.status = 'Dispatched to QC';
    job.overallProgressPercent = 100;
    job.currentStage = 'Dispatched to 07. Quality & Testing';
    job.completedAt = job.completedAt || new Date();
    job.workStages.forEach((s) => {
      if (s.status !== 'Skipped' && s.status !== 'Completed') {
        s.status = 'Completed';
        s.progressPercent = 100;
        s.completedAt = s.completedAt || new Date();
        s.completedBy = s.completedBy || req.user.name;
      }
    });
    await job.save();

    let inspection = await QualityInspection.findOne({ manufacturingJobId: job._id });
    if (!inspection) {
      const year = new Date().getFullYear();
      const prefix = `QC-${year}-`;
      const last = await QualityInspection.findOne({ qcNumber: { $regex: `^${prefix}` } })
        .sort({ createdAt: -1 })
        .lean();
      let nextNum = 1;
      if (last?.qcNumber) {
        const parsed = parseInt(last.qcNumber.split('-')[2], 10);
        if (!Number.isNaN(parsed)) nextNum = parsed + 1;
      }
      const qcNumber = `${prefix}${String(nextNum).padStart(4, '0')}`;

      inspection = await QualityInspection.create({
        qcNumber,
        manufacturingJobId: job._id,
        projectWorkflowId: job.projectWorkflowId,
        projectTrackingId: job.projectTrackingId,
        enquiryId: job.enquiryId,
        handoverMessage: handoverMessage?.trim() || 'Manufacturing completed. Ready for Quality & Testing inspection.',
        handedOverAt: new Date(),
        handedOverBy: req.user.name,
        status: 'Pending Inspection',
        createdBy: req.user._id
      });
    } else {
      inspection.handoverMessage = handoverMessage?.trim() || inspection.handoverMessage;
      inspection.handedOverAt = new Date();
      inspection.handedOverBy = req.user.name;
      if (inspection.status === 'Rework / Reassigned') {
        inspection.status = 'Retesting';
      }
      await inspection.save();
    }

    // Advance ProjectWorkflow to Stage 7 (Quality & Testing)
    const wf = await ProjectWorkflow.findById(job.projectWorkflowId);
    if (wf) {
      const dept7 = await Department.findOne({ sequenceNumber: 7 });
      if (wf.currentDepartmentSequence <= 6) {
        wf.currentDepartmentSequence = 7;
        if (dept7) {
          wf.currentDepartmentId = dept7._id;
          wf.currentDepartmentCode = dept7.departmentCode;
        }
        wf.completionPercentage = Math.max(wf.completionPercentage || 0, 70);
        await wf.save();
      }

      await DepartmentApproval.findOneAndUpdate(
        { workflowId: wf._id, departmentSequence: 6 },
        {
          status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
          remarks: handoverMessage?.trim() || 'Manufacturing completed and handed over to 07. Quality & Testing.'
        }
      );
      await DepartmentApproval.findOneAndUpdate(
        { workflowId: wf._id, departmentSequence: 7 },
        { status: DEPARTMENT_APPROVAL_STATUSES.PENDING }
      );

      await WorkflowHistory.create({
        workflowId: wf._id,
        enquiryId: wf.enquiryId,
        projectTrackingId: wf.projectTrackingId,
        departmentCode: 'MANUFACTURING',
        departmentName: 'Manufacturing & Production',
        action: 'Dispatched to QC',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus: wf.overallStatus,
        newStatus: wf.overallStatus,
        remarks: `${job.jobNumber} completed & sent to 07. Quality & Testing (${inspection.qcNumber}).`
      });
    }

    return res.status(200).json({
      success: true,
      message: `Project completed and sent to 07. Quality & Testing (${inspection.qcNumber}).`,
      job,
      inspection
    });
  } catch (err) {
    next(err);
  }
};
