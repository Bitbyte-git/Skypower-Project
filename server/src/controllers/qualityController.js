import { QualityInspection } from '../models/QualityInspection.js';
import { ManufacturingJob } from '../models/ManufacturingJob.js';
import { ProjectWorkflow } from '../models/ProjectWorkflow.js';
import { Department } from '../models/Department.js';
import { DepartmentApproval } from '../models/DepartmentApproval.js';
import { WorkflowHistory } from '../models/WorkflowHistory.js';
import { USER_ROLES } from '../constants/roles.js';
import { DEPARTMENT_APPROVAL_STATUSES } from '../constants/statuses.js';

export const generateQCNumber = async () => {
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
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
};

const sanitizeEnquiry = (enquiry, role) => {
  if (!enquiry) return null;
  const obj = typeof enquiry.toObject === 'function' ? enquiry.toObject() : { ...enquiry };
  if ([USER_ROLES.STOCK_ADMIN, USER_ROLES.MANUFACTURING, USER_ROLES.QUALITY_TESTING, USER_ROLES.PO_TEAM].includes(role)) {
    delete obj.clientId;
    if (obj.clientSnapshot) obj.clientSnapshot = { companyName: 'Confidential (Internal Project)' };
  }
  return obj;
};

/**
 * 1. Get all Quality & Testing Inspections
 */
export const getQualityInspections = async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const baseFilter = {};
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      baseFilter.$or = [{ qcNumber: regex }, { projectTrackingId: regex }];
    }

    const allInspections = await QualityInspection.find(baseFilter)
      .populate('manufacturingJobId', 'jobNumber status stockAuditPdfUrl stockAuditPdfName')
      .populate('projectWorkflowId', 'projectTrackingId jobId currentDepartmentSequence currentDepartmentCode overallStatus drawingOADetails executionDetails qcDetails')
      .populate({
        path: 'enquiryId',
        select: 'ern project products clientId clientSnapshot',
        populate: { path: 'clientId', select: 'companyName clientCode siteAddress billingAddress contactPerson mobile' }
      })
      .sort({ updatedAt: -1 })
      .lean();

    const stats = {
      total: allInspections.length,
      pending: allInspections.filter((i) => i.status === 'Pending Inspection').length,
      testing: allInspections.filter((i) => i.status === 'Testing in Progress' || i.status === 'Retesting').length,
      reassigned: allInspections.filter((i) => i.status === 'Rework / Reassigned').length,
      released: allInspections.filter((i) => i.status === 'Sent to Accountant' || i.status === 'QC Passed & Released').length,
      openDefects: allInspections.reduce((acc, i) => acc + (i.notes || []).filter((n) => !n.isResolved).length, 0)
    };

    const filtered = status && status !== 'ALL'
      ? allInspections.filter((i) => i.status === status)
      : allInspections;

    const sanitized = filtered.map((ins) => ({
      ...ins,
      enquiryId: sanitizeEnquiry(ins.enquiryId, req.user.role)
    }));

    return res.status(200).json({ success: true, stats, inspections: sanitized });
  } catch (err) {
    next(err);
  }
};

/**
 * 2. Update a test check in the Quality Inspection
 */
export const updateTestCheck = async (req, res, next) => {
  try {
    const { testCode, status, readings, remarks } = req.body;
    const inspection = await QualityInspection.findById(req.params.id);
    if (!inspection) {
      return res.status(404).json({ success: false, message: 'Quality inspection record not found.' });
    }

    const check = inspection.testChecks.find((c) => c.testCode === testCode);
    if (!check) {
      return res.status(404).json({ success: false, message: `Test check '${testCode}' not found.` });
    }

    if (status) {
      check.status = status;
      check.testedAt = new Date();
      check.testedBy = req.user.name;
    }
    if (readings !== undefined) check.readings = readings;
    if (remarks !== undefined) check.remarks = remarks;

    const total = inspection.testChecks.length;
    const passed = inspection.testChecks.filter((c) => c.status === 'Passed').length;
    inspection.overallPassPercent = total > 0 ? Math.round((passed / total) * 100) : 0;

    if (inspection.status === 'Pending Inspection' || inspection.status === 'Rework / Reassigned') {
      inspection.status = inspection.testChecks.some((c) => c.status === 'Retesting')
        ? 'Retesting'
        : 'Testing in Progress';
    }

    await inspection.save();

    return res.status(200).json({
      success: true,
      message: 'Test check updated.',
      inspection
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 3. Add Defect / Issue Note to any Team + Optional Work Reassignment
 */
export const addQualityNoteAndReassign = async (req, res, next) => {
  try {
    const { content, targetTeam, priority, reassignWork } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ success: false, message: 'Note / defect description is required.' });
    }

    const inspection = await QualityInspection.findById(req.params.id);
    if (!inspection) {
      return res.status(404).json({ success: false, message: 'Quality inspection record not found.' });
    }

    const team = targetTeam || 'MANUFACTURING';
    const isReassign = Boolean(reassignWork);

    inspection.notes.push({
      content: content.trim(),
      targetTeam: team,
      priority: priority || (isReassign ? 'High' : 'Normal'),
      isReassignment: isReassign,
      addedBy: req.user._id,
      addedByName: req.user.name,
      addedByRole: req.user.role,
      addedAt: new Date()
    });

    if (isReassign) {
      inspection.status = 'Rework / Reassigned';
      inspection.reassignedToTeam = team;
      inspection.reassignmentReason = content.trim();
      inspection.reassignedAt = new Date();
      inspection.reassignedBy = req.user.name;

      // If reassigned back to Manufacturing, put ManufacturingJob back on hold / rework & attach note
      if (team === 'MANUFACTURING' && inspection.manufacturingJobId) {
        const job = await ManufacturingJob.findById(inspection.manufacturingJobId);
        if (job) {
          job.status = 'On Hold';
          job.currentStage = `QC Rework Requested: ${content.trim().slice(0, 60)}`;
          job.notes.push({
            content: `[QC REASSIGNMENT] ${content.trim()}`,
            targetTeam: 'GENERAL',
            priority: priority || 'High',
            addedBy: req.user._id,
            addedByName: req.user.name,
            addedByRole: req.user.role,
            addedAt: new Date()
          });
          await job.save();
        }
      }

      // Log reassignment in WorkflowHistory
      const wf = await ProjectWorkflow.findById(inspection.projectWorkflowId);
      if (wf) {
        await WorkflowHistory.create({
          workflowId: wf._id,
          enquiryId: wf.enquiryId,
          projectTrackingId: wf.projectTrackingId,
          departmentCode: 'QUALITY_TESTING',
          departmentName: 'Quality & Testing',
          action: 'QC Reassigned',
          actionBy: req.user._id,
          actionByName: req.user.name,
          actionByRole: req.user.role,
          previousStatus: wf.overallStatus,
          newStatus: wf.overallStatus,
          remarks: `QC reassigned work to ${team}: ${content.trim()}`
        });
      }
    }

    await inspection.save();

    return res.status(201).json({
      success: true,
      message: isReassign
        ? `Defect logged & work reassigned to ${team}.`
        : `Note sent to ${team}.`,
      inspection
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 4. Resolve a Quality Note (and move to Retesting if previously Reassigned)
 */
export const resolveQualityNote = async (req, res, next) => {
  try {
    const { id, noteId } = req.params;
    const inspection = await QualityInspection.findById(id);
    if (!inspection) {
      return res.status(404).json({ success: false, message: 'Quality inspection record not found.' });
    }

    const note = inspection.notes.id(noteId);
    if (!note) {
      return res.status(404).json({ success: false, message: 'Note not found.' });
    }

    note.isResolved = true;
    note.resolvedAt = new Date();
    note.resolvedBy = req.user.name;

    const remainingOpen = inspection.notes.filter((n) => !n.isResolved).length;
    if (remainingOpen === 0 && inspection.status === 'Rework / Reassigned') {
      inspection.status = 'Retesting';
    }

    await inspection.save();

    return res.status(200).json({
      success: true,
      message: 'Quality note marked as resolved.',
      inspection
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 5. Final QC Release -> Move Project to Next Team (Stage 8)
 */
export const releaseToNextTeam = async (req, res, next) => {
  try {
    const { releaseRemarks } = req.body;
    const inspection = await QualityInspection.findById(req.params.id);
    if (!inspection) {
      return res.status(404).json({ success: false, message: 'Quality inspection record not found.' });
    }

    const openReassignments = (inspection.notes || []).filter((n) => n.isReassignment && !n.isResolved);
    if (openReassignments.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot release: there are unresolved QC reassignment defects. Please resolve & retest first.'
      });
    }

    inspection.status = 'Sent to Accountant';
    inspection.releasedAt = new Date();
    inspection.releasedBy = req.user.name;
    inspection.releaseRemarks = releaseRemarks || 'All QC inspections and tests completed. Sent to Accountant for final payment collection.';
    inspection.overallPassPercent = 100;
    inspection.testChecks.forEach((c) => {
      if (c.status !== 'Passed') {
        c.status = 'Passed';
        c.testedAt = c.testedAt || new Date();
        c.testedBy = c.testedBy || req.user.name;
      }
    });
    await inspection.save();

    // Mark Stage 7 (Quality & Testing) Accepted and log handoff to Accountant
    const wf = await ProjectWorkflow.findById(inspection.projectWorkflowId);
    if (wf) {
      await DepartmentApproval.findOneAndUpdate(
        { workflowId: wf._id, departmentSequence: 7 },
        {
          status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
          remarks: inspection.releaseRemarks
        }
      );

      await WorkflowHistory.create({
        workflowId: wf._id,
        enquiryId: wf.enquiryId,
        projectTrackingId: wf.projectTrackingId,
        departmentCode: 'QUALITY_TESTING',
        departmentName: 'Quality & Testing',
        action: 'QC Passed & Released',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus: wf.overallStatus,
        newStatus: wf.overallStatus,
        remarks: `${inspection.qcNumber} testing completed & sent to Accountant for full payment collection.`
      });
    }

    return res.status(200).json({
      success: true,
      message: `${inspection.qcNumber} testing completed & sent to Accountant for final payment collection.`,
      inspection
    });
  } catch (err) {
    next(err);
  }
};

export const updateSimpleQCStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, remarks } = req.body;

    const allowed = ['Started', 'In Progress', 'Completed'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: 'Status must be Started, In Progress, or Completed.' });
    }

    const inspection = await QualityInspection.findById(id);
    if (!inspection) {
      return res.status(404).json({ success: false, message: 'Quality inspection not found.' });
    }

    if (req.user.role !== USER_ROLES.ADMIN && inspection.status === 'QC Passed & Released') {
      return res.status(403).json({
        success: false,
        message: 'QC inspection is locked because it has already been completed.'
      });
    }

    const note = (remarks || '').trim();
    const isCompleted = status === 'Completed';

    inspection.status = isCompleted ? 'QC Passed & Released' : 'Testing in Progress';
    if (isCompleted) {
      inspection.overallPassPercent = 100;
      inspection.passedAt = new Date();
      inspection.passedBy = req.user._id;
      inspection.passedByName = req.user.name;
      inspection.handoverMessage = note || inspection.handoverMessage;
    }
    await inspection.save();

    const wf = await ProjectWorkflow.findById(inspection.projectWorkflowId);
    if (wf) {
      wf.qcDetails = {
        status,
        remarks: note || wf.qcDetails?.remarks || '',
        updatedAt: new Date(),
        updatedByName: req.user.name,
        completedAt: isCompleted ? new Date() : wf.qcDetails?.completedAt || null,
        submittedToSalesAt: isCompleted ? new Date() : wf.qcDetails?.submittedToSalesAt || null,
        submittedToSalesByName: isCompleted ? req.user.name : wf.qcDetails?.submittedToSalesByName || ''
      };

      if (isCompleted && (wf.currentDepartmentSequence || 8) < 9) {
        const dept9 = await Department.findOne({ sequenceNumber: 9 });
        if (dept9) {
          wf.currentDepartmentId = dept9._id;
          wf.currentDepartmentCode = dept9.departmentCode;
        } else {
          wf.currentDepartmentCode = 'DELIVERY';
        }
        wf.currentDepartmentSequence = 9;
        wf.completionPercentage = 90;

        await DepartmentApproval.findOneAndUpdate(
          { workflowId: wf._id, departmentSequence: 8 },
          {
            status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
            reviewedBy: req.user._id,
            reviewedAt: new Date(),
            remarks: note || 'QC Testing completed.'
          }
        );
        await DepartmentApproval.findOneAndUpdate(
          { workflowId: wf._id, departmentSequence: 9 },
          { status: DEPARTMENT_APPROVAL_STATUSES.PENDING }
        );
      }

      await wf.save();

      await WorkflowHistory.create({
        workflowId: wf._id,
        enquiryId: wf.enquiryId,
        projectTrackingId: wf.projectTrackingId,
        departmentCode: 'QUALITY_TESTING',
        departmentName: 'Quality & Testing',
        action: isCompleted ? 'QC Completed & Submitted to Sales' : 'QC Status Updated',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus: wf.overallStatus,
        newStatus: wf.overallStatus,
        remarks: note || (isCompleted ? `QC completed and submitted to Sales Dept by ${req.user.name}.` : `QC status updated to ${status} by ${req.user.name}.`)
      });
    }

    return res.status(200).json({
      success: true,
      message: isCompleted
        ? 'QC completed and submitted to Sales Department!'
        : `QC status updated to ${status}.`,
      inspection
    });
  } catch (err) {
    next(err);
  }
};
