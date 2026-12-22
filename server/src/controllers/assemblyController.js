import { ProjectWorkflow } from '../models/ProjectWorkflow.js';
import { SalesOrder } from '../models/SalesOrder.js';
import { Department } from '../models/Department.js';
import { DepartmentApproval } from '../models/DepartmentApproval.js';
import { QualityInspection } from '../models/QualityInspection.js';
import { WorkflowHistory } from '../models/WorkflowHistory.js';
import { USER_ROLES } from '../constants/roles.js';
import { DEPARTMENT_APPROVAL_STATUSES, PROJECT_WORKFLOW_STATUSES } from '../constants/statuses.js';
import { generateQCNumber } from './qualityController.js';

const sanitizeForAssembly = (wf, role) => {
  const obj = wf.toObject ? wf.toObject() : { ...wf };
  const isPrivileged = [USER_ROLES.ADMIN, USER_ROLES.MANAGER, USER_ROLES.SALES].includes(role);
  if (!isPrivileged && obj.enquiryId && typeof obj.enquiryId === 'object') {
    obj.enquiryId = {
      _id: obj.enquiryId._id,
      ern: obj.enquiryId.ern,
      jobId: obj.enquiryId.jobId,
      project: obj.enquiryId.project,
      technicalNotes: obj.enquiryId.technicalNotes,
      enquiryRemarks: obj.enquiryId.enquiryRemarks,
      products: (obj.enquiryId.products || []).map((p) => ({
        productName: p.productName,
        kilovolt: p.kilovolt,
        ampere: p.ampere,
        kiloampere: p.kiloampere,
        durationSec: p.durationSec,
        usage: p.usage,
        ebMetering: p.ebMetering,
        quantity: p.quantity,
        unit: p.unit,
        panelType: p.panelType,
        ctSpecification: p.ctSpecification,
        ptSpecification: p.ptSpecification,
        relaySpecification: p.relaySpecification,
        technicalSpecifications: p.technicalSpecifications,
        productDescription: p.productDescription
      }))
    };
  }
  return obj;
};

export const getAssemblyJobs = async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const filter = {
      $or: [
        { 'assemblyDetails.sentAt': { $ne: null } },
        { 'assemblyDetails.status': { $in: ['Pending Assembly', 'In Assembly', 'Completed'] } }
      ]
    };

    const workflows = await ProjectWorkflow.find(filter)
      .populate('enquiryId', 'ern jobId project products technicalNotes enquiryRemarks')
      .sort({ 'assemblyDetails.sentAt': -1, updatedAt: -1 })
      .lean();

    const enqIds = workflows.map((w) => w.enquiryId?._id).filter(Boolean);
    const salesOrders = enqIds.length > 0
      ? await SalesOrder.find({ enquiryId: { $in: enqIds } })
          .select('enquiryId orderNumber customerPO.poNumber products')
          .lean()
      : [];
    const soByEnqId = new Map(salesOrders.map((so) => [String(so.enquiryId), so]));

    let items = workflows.map((wf) => {
      const sanitized = sanitizeForAssembly(wf, req.user.role);
      const so = wf.enquiryId?._id ? soByEnqId.get(String(wf.enquiryId._id)) : null;
      if (so) {
        sanitized.orderNumber = so.orderNumber || '';
        sanitized.customerPONumber = so.customerPO?.poNumber || '';
        if (Array.isArray(so.products) && so.products.length > 0) {
          sanitized.salesOrderProducts = so.products;
        }
      }
      if (!sanitized.assemblyDetails || sanitized.assemblyDetails.status === 'Not Started') {
        sanitized.assemblyDetails = {
          ...(sanitized.assemblyDetails || {}),
          status: 'Pending Assembly'
        };
      }
      return sanitized;
    });

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter((w) => {
        const jobId = (w.jobId || w.enquiryId?.jobId || '').toLowerCase();
        const prj = (w.projectTrackingId || '').toLowerCase();
        const title = (w.enquiryId?.project?.projectName || '').toLowerCase();
        return jobId.includes(q) || prj.includes(q) || title.includes(q);
      });
    }

    const stats = {
      total: items.length,
      pending: items.filter((w) => w.assemblyDetails?.status === 'Pending Assembly').length,
      inAssembly: items.filter((w) => w.assemblyDetails?.status === 'In Assembly').length,
      completed: items.filter((w) => w.assemblyDetails?.status === 'Completed').length
    };

    const filteredItems = status && status !== 'ALL'
      ? items.filter((w) => w.assemblyDetails?.status === status)
      : items;

    return res.status(200).json({ success: true, stats, jobs: filteredItems });
  } catch (err) {
    next(err);
  }
};

export const updateAssemblyJob = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, remarks } = req.body;

    const allowed = ['Pending Assembly', 'In Assembly', 'Completed'];
    if (status && !allowed.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid assembly status.' });
    }

    const wf = await ProjectWorkflow.findById(id);
    if (!wf) {
      return res.status(404).json({ success: false, message: 'Assembly project not found.' });
    }

    if (req.user.role !== USER_ROLES.ADMIN && wf.assemblyDetails?.submittedToQCAt) {
      return res.status(403).json({
        success: false,
        message: 'Assembly record is locked because it has already been submitted to QC Department.'
      });
    }

    const nextStatus = status || wf.assemblyDetails?.status || 'In Assembly';
    const note = (remarks || '').trim();
    const isCompletedSubmit = nextStatus === 'Completed';

    wf.assemblyDetails = {
      ...(wf.assemblyDetails?.toObject ? wf.assemblyDetails.toObject() : wf.assemblyDetails || {}),
      status: nextStatus,
      remarks: note || wf.assemblyDetails?.remarks || '',
      updatedAt: new Date(),
      updatedByName: req.user.name,
      completedAt: isCompletedSubmit ? new Date() : wf.assemblyDetails?.completedAt || null,
      submittedToQCAt: isCompletedSubmit ? new Date() : wf.assemblyDetails?.submittedToQCAt || null,
      submittedToQCByName: isCompletedSubmit ? req.user.name : wf.assemblyDetails?.submittedToQCByName || ''
    };

    if (isCompletedSubmit) {
      const dept8 = await Department.findOne({ sequenceNumber: 8 });
      if (dept8) {
        wf.currentDepartmentId = dept8._id;
        wf.currentDepartmentCode = dept8.departmentCode;
      } else {
        wf.currentDepartmentCode = 'TESTING';
      }
      wf.currentDepartmentSequence = 8;
      wf.overallStatus = PROJECT_WORKFLOW_STATUSES.UNDER_DEPARTMENT_REVIEW;
      wf.completionPercentage = 80;

      await DepartmentApproval.updateMany(
        { workflowId: wf._id, departmentSequence: { $in: [5, 6, 7] }, status: { $ne: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED } },
        {
          status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
          remarks: note || 'Assembly completed & submitted to QC Department.'
        }
      );
      await DepartmentApproval.findOneAndUpdate(
        { workflowId: wf._id, departmentSequence: 8 },
        { status: DEPARTMENT_APPROVAL_STATUSES.PENDING }
      );

      // Ensure QualityInspection record exists so QC Dept sees it immediately
      const existingQC = await QualityInspection.findOne({ projectWorkflowId: wf._id });
      if (!existingQC) {
        const qcNumber = await generateQCNumber();
        await QualityInspection.create({
          qcNumber,
          manufacturingJobId: wf.stockAuditDetails?.manufacturingJobId || null,
          projectWorkflowId: wf._id,
          projectTrackingId: wf.projectTrackingId,
          enquiryId: wf.enquiryId,
          status: 'Pending Inspection',
          tests: [
            { testName: 'Visual & Mechanical Dimensional Check', testCode: 'QC-VIS-01', status: 'Pending' },
            { testName: 'High Voltage (HV) Dielectric Test', testCode: 'QC-HV-02', status: 'Pending' },
            { testName: 'Insulation Resistance (IR) Megger Test', testCode: 'QC-IR-03', status: 'Pending' },
            { testName: 'Functional & Relay Trip Circuit Test', testCode: 'QC-FN-04', status: 'Pending' }
          ]
        });
      }
    }

    await wf.save();

    await WorkflowHistory.create({
      workflowId: wf._id,
      enquiryId: wf.enquiryId,
      projectTrackingId: wf.projectTrackingId,
      departmentCode: 'ASSEMBLY',
      departmentName: 'Assembly Department',
      action: isCompletedSubmit ? 'Assembly Completed & Submitted to QC' : 'Assembly Status Updated',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus: wf.overallStatus,
      newStatus: wf.overallStatus,
      remarks: note || (isCompletedSubmit ? `Assembly completed and submitted to QC Dept by ${req.user.name}.` : `Assembly status updated to ${nextStatus} by ${req.user.name}.`)
    });

    return res.status(200).json({
      success: true,
      message: isCompletedSubmit
        ? 'Assembly completed and submitted to QC Department!'
        : `Assembly status updated to ${nextStatus}.`,
      job: wf
    });
  } catch (err) {
    next(err);
  }
};
