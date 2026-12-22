import { ProjectWorkflow } from '../models/ProjectWorkflow.js';
import { Department } from '../models/Department.js';
import { DepartmentApproval } from '../models/DepartmentApproval.js';
import { SalesOrder } from '../models/SalesOrder.js';
import { Enquiry } from '../models/Enquiry.js';
import { EngineeringProject } from '../models/EngineeringProject.js';
import { WorkflowHistory } from '../models/WorkflowHistory.js';
import { logActivity } from '../services/auditService.js';
import { USER_ROLES } from '../constants/roles.js';
import { DEPARTMENT_APPROVAL_STATUSES, PROJECT_WORKFLOW_STATUSES } from '../constants/statuses.js';
import { syncEngineeringProjectForOrder } from './engineeringController.js';

const sanitizeForExecution = (wf, role) => {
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
  if (!isPrivileged && obj.drawingOADetails) {
    const st = obj.drawingOADetails.adminVerificationStatus;
    if (!st || st === 'Pending Upload' || st === 'Uploaded (Draft)') {
      obj.drawingOADetails = {
        ...obj.drawingOADetails,
        drawingPdfUrl: '',
        drawingPdfName: ''
      };
    }
  }
  return obj;
};

const getExecutionPhase = (wf) => {
  if (wf.overallStatus === 'Completed' || (wf.currentDepartmentSequence >= 10 && wf.completionPercentage === 100)) {
    return 'COMPLETED';
  }
  const execStatus = wf.executionDetails?.status || 'Pending Execution';
  const seq = wf.currentDepartmentSequence || 2;
  const drawStatus = wf.drawingOADetails?.adminVerificationStatus || 'Pending Upload';
  const sentToSales = Boolean(wf.drawingOADetails?.sentToSalesAt);
  const customerAccepted = Boolean(wf.drawingOADetails?.customerAcceptedAt);
  const sentToPOAfterDrawing = Boolean(wf.executionDetails?.sentToPOAfterDrawingAt);

  if (seq < 4 && execStatus !== 'Cleared') {
    return 'PO_INTAKE';
  }
  if (['Pending Execution Verification', 'Pending Admin Verification'].includes(drawStatus)) {
    return 'DRAWING_VERIFY';
  }
  if (['Verified & Approved', 'Sent to Stock Admin'].includes(drawStatus) && !sentToSales) {
    return 'DRAWING_VERIFY';
  }
  if (sentToSales && !customerAccepted && seq <= 5) {
    return 'SENT_TO_SALES';
  }
  if (customerAccepted && !sentToPOAfterDrawing && seq <= 5) {
    return 'CUSTOMER_ACCEPTED';
  }
  if (seq >= 5 || ['Verified & Approved', 'Sent to Stock Admin'].includes(drawStatus)) {
    return 'POST_DRAWING';
  }
  return 'AWAITING_DRAWING';
};

export const getExecutionJobs = async (req, res, next) => {
  try {
    const { phase, search } = req.query;
    const filter = {
      $or: [
        { 'executionDetails.status': { $in: ['Pending Execution', 'In Execution', 'Cleared', 'Returned'] } },
        { currentDepartmentSequence: { $gte: 3 } }
      ]
    };

    const workflows = await ProjectWorkflow.find(filter)
      .populate('enquiryId', 'ern jobId project products technicalNotes enquiryRemarks expectedProjectValue')
      .sort({ updatedAt: -1 })
      .lean();

    const enqIds = workflows.map((w) => w.enquiryId?._id).filter(Boolean);
    const salesOrders = await SalesOrder.find({ enquiryId: { $in: enqIds } })
      .select('enquiryId orderNumber customerPO.poNumber products')
      .lean();
    const soByEnqId = new Map(salesOrders.map((so) => [String(so.enquiryId), so]));

    let items = workflows.map((wf) => {
      const sanitized = sanitizeForExecution(wf, req.user.role);
      const so = wf.enquiryId?._id ? soByEnqId.get(String(wf.enquiryId._id)) : null;
      if (so) {
        sanitized.orderNumber = so.orderNumber || '';
        sanitized.customerPONumber = so.customerPO?.poNumber || '';
        if (Array.isArray(so.products) && so.products.length > 0 && sanitized.enquiryId) {
          sanitized.salesOrderProducts = so.products;
        }
      }
      if (!sanitized.executionDetails || sanitized.executionDetails.status === 'Not Started') {
        sanitized.executionDetails = {
          ...(sanitized.executionDetails || {}),
          status: 'Pending Execution'
        };
      }
      sanitized.executionPhase = getExecutionPhase(sanitized);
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
      poIntake: items.filter((w) => w.executionPhase === 'PO_INTAKE').length,
      awaitingDrawing: items.filter((w) => w.executionPhase === 'AWAITING_DRAWING').length,
      drawingVerify: items.filter((w) => w.executionPhase === 'DRAWING_VERIFY').length,
      sentToSales: items.filter((w) => w.executionPhase === 'SENT_TO_SALES').length,
      postDrawing: items.filter((w) => w.executionPhase === 'POST_DRAWING').length,
      completed: items.filter((w) => w.executionPhase === 'COMPLETED').length
    };

    const filteredItems = phase && phase !== 'ALL'
      ? items.filter((w) => w.executionPhase === phase)
      : items;

    return res.status(200).json({ success: true, stats, jobs: filteredItems });
  } catch (err) {
    next(err);
  }
};

export const updateExecutionJob = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, remarks } = req.body;

    const wf = await ProjectWorkflow.findById(id);
    if (!wf) {
      return res.status(404).json({ success: false, message: 'Execution project not found.' });
    }

    if (
      req.user.role !== USER_ROLES.ADMIN &&
      (wf.executionDetails?.status === 'Cleared' || (wf.currentDepartmentSequence || 2) >= 4)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Execution record is locked because this project has already been moved to Drawing Engineer.'
      });
    }

    const allowedStatuses = ['Pending Execution', 'In Execution', 'Cleared', 'Returned'];
    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid execution status.' });
    }

    const nextStatus = status || wf.executionDetails?.status || 'In Execution';
    wf.executionDetails = {
      ...(wf.executionDetails?.toObject ? wf.executionDetails.toObject() : wf.executionDetails || {}),
      status: nextStatus,
      remarks: remarks !== undefined ? remarks : wf.executionDetails?.remarks || '',
      updatedAt: new Date(),
      updatedByName: req.user.name,
      clearedAt: nextStatus === 'Cleared' ? new Date() : wf.executionDetails?.clearedAt || null
    };

    if (nextStatus === 'Cleared' && wf.currentDepartmentSequence < 4) {
      const previousStatus = wf.overallStatus;
      const dept4 = await Department.findOne({ sequenceNumber: 4 });
      if (dept4) {
        wf.currentDepartmentId = dept4._id;
      }
      wf.currentDepartmentCode = 'DRAWING';
      wf.currentDepartmentSequence = 4;
      wf.overallStatus = PROJECT_WORKFLOW_STATUSES.UNDER_DEPARTMENT_REVIEW;
      wf.completionPercentage = 40;

      // Ensure Stage 3 is marked cleared/bypassed via Execution Dept and Stage 4 (Drawing Engineer) is Pending
      await DepartmentApproval.findOneAndUpdate(
        { workflowId: wf._id, departmentSequence: 3, status: { $ne: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED } },
        {
          status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
          remarks: 'Cleared by Execution Department for Engineering Drawing.'
        }
      );
      await DepartmentApproval.findOneAndUpdate(
        { workflowId: wf._id, departmentSequence: 4 },
        { status: DEPARTMENT_APPROVAL_STATUSES.PENDING }
      );

      // Auto-sync into Engineering Module so Design Engineer sees it immediately
      try {
        const order = await SalesOrder.findOne({
          $or: [{ enquiryId: wf.enquiryId }, { _id: wf.salesOrderId }]
        }).populate('clientId enquiryId');
        if (order) {
          await syncEngineeringProjectForOrder(order, req.user);
        }
      } catch (syncErr) {
        console.error('Error auto-syncing engineering project from Execution Dept:', syncErr);
      }

      await WorkflowHistory.create({
        workflowId: wf._id,
        enquiryId: wf.enquiryId,
        projectTrackingId: wf.projectTrackingId,
        departmentCode: 'EXECUTION',
        departmentName: 'Execution Department',
        action: 'Verified & Moved to Drawing Engineer',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus,
        newStatus: wf.overallStatus,
        remarks: remarks || 'Project verified by Execution Department and moved to Design & Drawing Engineer.'
      });
    }

    await wf.save();

    await logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      action: 'EXECUTION_UPDATED',
      entityType: 'ProjectWorkflow',
      entityId: wf._id,
      details: { jobId: wf.jobId, projectTrackingId: wf.projectTrackingId, status: nextStatus, remarks },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Execution status updated to ${nextStatus}.`,
      job: wf
    });
  } catch (err) {
    next(err);
  }
};

export const verifyDrawingByExecution = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { decision, remarks } = req.body;

    if (!['approve', 'reject'].includes(decision)) {
      return res.status(400).json({ success: false, message: 'Decision must be "approve" or "reject".' });
    }

    const wf = await ProjectWorkflow.findById(id);
    if (!wf) {
      return res.status(404).json({ success: false, message: 'Execution project not found.' });
    }

    if (!wf.drawingOADetails?.drawingPdfUrl) {
      return res.status(400).json({
        success: false,
        message: 'No Drawing PDF has been uploaded by the Design Engineer yet.'
      });
    }

    const previousStatus = wf.overallStatus;

    if (decision === 'approve') {
      wf.drawingOADetails = {
        ...(wf.drawingOADetails?.toObject ? wf.drawingOADetails.toObject() : wf.drawingOADetails || {}),
        adminVerificationStatus: 'Verified & Approved',
        adminVerifiedAt: new Date(),
        adminVerifiedBy: req.user._id,
        adminVerifiedByName: req.user.name,
        adminVerificationRemarks: remarks || 'Drawing PDF verified and approved by Execution Department.',
        approvedAt: new Date(),
        approvedBy: req.user._id,
        approvedByName: req.user.name
      };

      // Advance Stage 4 (DRAWING) -> Stage 5 if currently at Stage 4
      if ((wf.currentDepartmentSequence || 2) === 4) {
        const dept5 = await Department.findOne({ sequenceNumber: 5 });
        if (dept5) {
          wf.currentDepartmentId = dept5._id;
          wf.currentDepartmentCode = dept5.departmentCode;
        }
        wf.currentDepartmentSequence = 5;
        wf.overallStatus = PROJECT_WORKFLOW_STATUSES.UNDER_DEPARTMENT_REVIEW;
        wf.completionPercentage = 50;

        await DepartmentApproval.findOneAndUpdate(
          { workflowId: wf._id, departmentSequence: 4 },
          {
            status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
            reviewedBy: req.user._id,
            reviewedAt: new Date(),
            remarks: remarks || 'Drawing PDF verified and approved by Execution Department.'
          }
        );
        await DepartmentApproval.findOneAndUpdate(
          { workflowId: wf._id, departmentSequence: 5 },
          { status: DEPARTMENT_APPROVAL_STATUSES.PENDING }
        );
      }

      await wf.save();
      await Enquiry.findByIdAndUpdate(wf.enquiryId, {
        $set: { drawingOADetails: wf.drawingOADetails }
      });

      try {
        const linkedSo = await SalesOrder.findOne({ enquiryId: wf.enquiryId }).select('_id').lean();
        if (linkedSo) {
          await EngineeringProject.findOneAndUpdate(
            { salesOrderId: linkedSo._id },
            {
              status: 'Fully Approved',
              'stats.totalDrawings': 1,
              'stats.completedDrawings': 1,
              'stats.submittedDrawings': 1,
              'stats.approvedDrawings': 1,
              'stats.revisionPendingDrawings': 0
            }
          );
        }
      } catch (engErr) {
        console.error('Error syncing EngineeringProject on drawing approval:', engErr);
      }

      await WorkflowHistory.create({
        workflowId: wf._id,
        enquiryId: wf.enquiryId,
        projectTrackingId: wf.projectTrackingId,
        departmentCode: 'EXECUTION',
        departmentName: 'Execution Department',
        action: 'Drawing Verified & Approved by Execution',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus,
        newStatus: wf.overallStatus,
        remarks: remarks || `Drawing PDF (${wf.drawingOADetails.drawingPdfName || 'Drawing.pdf'}) verified and approved by Execution Department.`
      });

      return res.status(200).json({
        success: true,
        message: 'Drawing PDF verified and approved by Execution Department!',
        job: wf
      });
    }

    // decision === 'reject' -> request revision from Design Engineer
    const revisionNote = (remarks || '').trim() || 'Revision required by Execution Department.';
    wf.drawingOADetails = {
      ...(wf.drawingOADetails?.toObject ? wf.drawingOADetails.toObject() : wf.drawingOADetails || {}),
      adminVerificationStatus: 'Revision Required',
      adminVerifiedAt: new Date(),
      adminVerifiedBy: req.user._id,
      adminVerifiedByName: req.user.name,
      adminVerificationRemarks: revisionNote,
      reassignedAt: null,
      reassignedByName: '',
      reassignedNote: ''
    };

    await wf.save();
    await Enquiry.findByIdAndUpdate(wf.enquiryId, {
      $set: { drawingOADetails: wf.drawingOADetails }
    });

    try {
      const linkedSo = await SalesOrder.findOne({ enquiryId: wf.enquiryId }).select('_id').lean();
      if (linkedSo) {
        await EngineeringProject.findOneAndUpdate(
          { salesOrderId: linkedSo._id },
          {
            status: 'Revision In Progress',
            'stats.totalDrawings': 1,
            'stats.approvedDrawings': 0,
            'stats.revisionPendingDrawings': 1
          }
        );
      }
    } catch (engErr) {
      console.error('Error syncing EngineeringProject on drawing revision:', engErr);
    }

    await WorkflowHistory.create({
      workflowId: wf._id,
      enquiryId: wf.enquiryId,
      projectTrackingId: wf.projectTrackingId,
      departmentCode: 'EXECUTION',
      departmentName: 'Execution Department',
      action: 'Drawing Revision Requested by Execution',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus,
      newStatus: wf.overallStatus,
      remarks: revisionNote
    });

    return res.status(200).json({
      success: true,
      message: 'Drawing revision requested. Design Engineer has been notified to re-upload.',
      job: wf
    });
  } catch (err) {
    next(err);
  }
};

export const sendApprovedDrawingToSales = async (req, res, next) => {
  try {
    const { id } = req.params;
    const wf = await ProjectWorkflow.findById(id);
    if (!wf) {
      return res.status(404).json({ success: false, message: 'Execution project not found.' });
    }

    const draw = wf.drawingOADetails || {};
    if (!draw.drawingPdfUrl || !['Verified & Approved', 'Sent to Stock Admin'].includes(draw.adminVerificationStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Drawing PDF must be verified & approved by Execution Department before sending to Sales.'
      });
    }

    wf.drawingOADetails = {
      ...(draw.toObject ? draw.toObject() : draw),
      sentToSalesAt: new Date(),
      sentToSalesBy: req.user._id,
      sentToSalesByName: req.user.name
    };

    await wf.save();
    await Enquiry.findByIdAndUpdate(wf.enquiryId, {
      $set: { drawingOADetails: wf.drawingOADetails }
    });

    await WorkflowHistory.create({
      workflowId: wf._id,
      enquiryId: wf.enquiryId,
      projectTrackingId: wf.projectTrackingId,
      departmentCode: 'EXECUTION',
      departmentName: 'Execution Department',
      action: 'Approved Drawing Sent to Sales',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus: wf.overallStatus,
      newStatus: wf.overallStatus,
      remarks: `Approved Drawing PDF (${draw.drawingPdfName || 'Drawing.pdf'}) sent to Sales Module by ${req.user.name}.`
    });

    return res.status(200).json({
      success: true,
      message: 'Approved Drawing PDF sent to Sales Module!',
      job: wf
    });
  } catch (err) {
    next(err);
  }
};

export const reassignDrawingWork = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;

    const wf = await ProjectWorkflow.findById(id);
    if (!wf) {
      return res.status(404).json({ success: false, message: 'Execution project not found.' });
    }

    const previousStatus = wf.overallStatus;
    const note = (remarks || '').trim() || 'Revision work reassigned to Design & Drawing Engineer.';

    wf.drawingOADetails = {
      ...(wf.drawingOADetails?.toObject ? wf.drawingOADetails.toObject() : wf.drawingOADetails || {}),
      adminVerificationStatus: 'Revision Required',
      reassignedAt: new Date(),
      reassignedByName: req.user.name,
      reassignedNote: note
    };

    const dept4 = await Department.findOne({ sequenceNumber: 4 });
    if (dept4) {
      wf.currentDepartmentId = dept4._id;
      wf.currentDepartmentCode = dept4.departmentCode;
    } else {
      wf.currentDepartmentCode = 'DRAWING';
    }
    wf.currentDepartmentSequence = 4;
    wf.overallStatus = PROJECT_WORKFLOW_STATUSES.UNDER_DEPARTMENT_REVIEW;
    wf.completionPercentage = 40;

    await DepartmentApproval.findOneAndUpdate(
      { workflowId: wf._id, departmentSequence: 4 },
      {
        status: DEPARTMENT_APPROVAL_STATUSES.PENDING,
        remarks: note
      }
    );

    await wf.save();
    await Enquiry.findByIdAndUpdate(wf.enquiryId, {
      $set: { drawingOADetails: wf.drawingOADetails }
    });

    try {
      const linkedSo = await SalesOrder.findOne({ enquiryId: wf.enquiryId }).select('_id').lean();
      if (linkedSo) {
        await EngineeringProject.findOneAndUpdate(
          { salesOrderId: linkedSo._id },
          {
            status: 'Revision In Progress',
            'stats.approvedDrawings': 0,
            'stats.revisionPendingDrawings': 1
          }
        );
      }
    } catch (engErr) {
      console.error('Error syncing EngineeringProject on reassign:', engErr);
    }

    await WorkflowHistory.create({
      workflowId: wf._id,
      enquiryId: wf.enquiryId,
      projectTrackingId: wf.projectTrackingId,
      departmentCode: 'EXECUTION',
      departmentName: 'Execution Department',
      action: 'Drawing Reassigned to Engineer',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus,
      newStatus: wf.overallStatus,
      remarks: note
    });

    return res.status(200).json({
      success: true,
      message: 'Revision work reassigned to Design & Drawing Engineer!',
      job: wf
    });
  } catch (err) {
    next(err);
  }
};

export const sendToPOAfterDrawing = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { customerApprovedDrawing, receiptOfProject, mfc, remarks } = req.body;

    if (!customerApprovedDrawing || !receiptOfProject || !mfc) {
      return res.status(400).json({
        success: false,
        message: 'All 3 checklist items (1. Customer Approved drawing, 2. Receipt of Project, 3. MFC) must be checked before moving to PO Team.'
      });
    }

    const wf = await ProjectWorkflow.findById(id);
    if (!wf) {
      return res.status(404).json({ success: false, message: 'Execution project not found.' });
    }

    if (!wf.drawingOADetails?.customerAcceptedAt) {
      return res.status(400).json({
        success: false,
        message: 'Sales Team must confirm customer acceptance of the drawing before moving to PO Team.'
      });
    }

    const previousStatus = wf.overallStatus;
    const note = (remarks || '').trim() || 'Checklist completed (Customer Approved drawing, Receipt of Project, MFC) and moved to PO Team.';

    wf.executionDetails = {
      ...(wf.executionDetails?.toObject ? wf.executionDetails.toObject() : wf.executionDetails || {}),
      status: 'In Execution',
      updatedByName: req.user.name,
      updatedAt: new Date(),
      poChecklist: {
        customerApprovedDrawing: true,
        receiptOfProject: true,
        mfc: true,
        completedAt: new Date(),
        completedByName: req.user.name,
        remarks: note
      },
      sentToPOAfterDrawingAt: new Date(),
      sentToPOAfterDrawingByName: req.user.name
    };

    await wf.save();

    await WorkflowHistory.create({
      workflowId: wf._id,
      enquiryId: wf.enquiryId,
      projectTrackingId: wf.projectTrackingId,
      departmentCode: 'EXECUTION',
      departmentName: 'Execution Department',
      action: 'Execution Checklist Completed & Moved to PO Team',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus,
      newStatus: wf.overallStatus,
      remarks: note
    });

    return res.status(200).json({
      success: true,
      message: 'Checklist completed! Project details & Drawing PDF moved to PO Team.',
      job: wf
    });
  } catch (err) {
    next(err);
  }
};

export const sendToAssemblyDept = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;

    const wf = await ProjectWorkflow.findById(id);
    if (!wf) {
      return res.status(404).json({ success: false, message: 'Execution project not found.' });
    }

    if (!wf.executionDetails?.materialListSentToExecutionAt || !wf.executionDetails?.materialListPdfUrl) {
      return res.status(400).json({
        success: false,
        message: 'PO Team must send the Material List PDF before forwarding to Assembly Department.'
      });
    }

    const previousStatus = wf.overallStatus;
    const note = (remarks || '').trim() || 'Project details, Approved Drawing PDF & Material List PDF forwarded to Assembly Department.';

    wf.executionDetails = {
      ...(wf.executionDetails?.toObject ? wf.executionDetails.toObject() : wf.executionDetails || {}),
      status: 'Cleared',
      updatedByName: req.user.name,
      updatedAt: new Date()
    };
    wf.currentDepartmentCode = 'ASSEMBLY';
    wf.assemblyDetails = {
      ...(wf.assemblyDetails?.toObject ? wf.assemblyDetails.toObject() : wf.assemblyDetails || {}),
      status: 'Pending Assembly',
      sentAt: new Date(),
      sentByName: req.user.name,
      remarks: note
    };

    await wf.save();

    await WorkflowHistory.create({
      workflowId: wf._id,
      enquiryId: wf.enquiryId,
      projectTrackingId: wf.projectTrackingId,
      departmentCode: 'EXECUTION',
      departmentName: 'Execution Department',
      action: 'Project, Drawing & Material List Sent to Assembly',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus,
      newStatus: wf.overallStatus,
      remarks: note
    });

    return res.status(200).json({
      success: true,
      message: 'Project details, Drawing PDF & Material List PDF sent to Assembly Department!',
      job: wf
    });
  } catch (err) {
    next(err);
  }
};
