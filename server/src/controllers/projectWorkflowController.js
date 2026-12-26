import { ProjectWorkflow } from '../models/ProjectWorkflow.js';
import { Department } from '../models/Department.js';
import { DepartmentApproval } from '../models/DepartmentApproval.js';
import { WorkflowHistory } from '../models/WorkflowHistory.js';
import { Enquiry } from '../models/Enquiry.js';
import { Client } from '../models/Client.js';
import { PurchaseOrder } from '../models/PurchaseOrder.js';
import { SalesOrder } from '../models/SalesOrder.js';
import { EngineeringProject } from '../models/EngineeringProject.js';
import { InstallationService } from '../models/InstallationService.js';
import {
  PROJECT_WORKFLOW_STATUSES,
  DEPARTMENT_APPROVAL_STATUSES
} from '../constants/statuses.js';
import { USER_ROLES } from '../constants/roles.js';
import { syncEngineeringProjectForOrder } from './engineeringController.js';
import { uploadImageToCloudinary } from '../services/cloudinaryService.js';

// Departments permitted to view full client identity and contact information
// STRICT RULE: Sales & Marketing, Accountant, Drawing/OA, Delivery, and Installation visualize client details.
const CLIENT_VISIBLE_DEPARTMENTS = ['SALES', 'ACCOUNTANT', 'DRAWING', 'DELIVERY', 'INSTALLATION'];

/**
 * Sanitizes client data based strictly on requesting department.
 * Production departments (PO, Drawing, CT/PT, Fabrication, Metering Door, Testing)
 * only get technical specifications, ratings, line items, and tracking status.
 */
function sanitizeEnquiryClient(enquiry, departmentCode) {
  if (!enquiry) return null;
  const enqObj = enquiry.toObject ? enquiry.toObject() : { ...enquiry };

  const isClientVisibleDept = departmentCode && CLIENT_VISIBLE_DEPARTMENTS.includes(departmentCode.toUpperCase());

  // ONLY Sales & Marketing, Accountant, Delivery, and Installation can access client details
  if (isClientVisibleDept) {
    return enqObj;
  }

  // All other departments: completely strip client company, contact person, mobile, and email
  if (enqObj.clientId) {
    if (typeof enqObj.clientId === 'object') {
      enqObj.clientId = {
        _id: enqObj.clientId._id,
        clientId: enqObj.clientId.clientId || enqObj.clientCustomId,
        companyName: null,
        customerType: enqObj.clientId.customerType || enqObj.customerType || 'Contractor',
        contactPerson: null,
        mobile: null,
        email: null,
        siteAddress: enqObj.project?.projectSiteAddress || 'Site Delivery Location',
        billingAddress: null
      };
    } else {
      enqObj.clientId = null;
    }
  }

  if (enqObj.client) {
    enqObj.client = {
      clientId: enqObj.client.clientId || enqObj.clientCustomId,
      companyName: null,
      customerType: enqObj.client.customerType,
      contactPerson: null,
      mobile: null,
      email: null
    };
  }

  return enqObj;
}

/**
 * 1. Get all 10 master departments in sequence
 */
export const getDepartments = async (req, res, next) => {
  try {
    const departments = await Department.find({ isActive: true }).sort({ sequenceNumber: 1 });
    return res.status(200).json({
      success: true,
      departments
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 2. Get list of project workflows with filters and backend data visibility enforcement
 */
export const getProjectWorkflows = async (req, res, next) => {
  try {
    const { departmentCode, departmentSequence, status, search, page = 1, limit = 200 } = req.query;

    const query = {};

    // PO Team can strictly only see projects whose commercial requisition was Approved by Admin
    if (req.user?.role === USER_ROLES.PO_TEAM) {
      const approvedEnquiries = await Enquiry.find({ approvalStatus: 'Approved' }).select('_id');
      const approvedEnquiryIds = approvedEnquiries.map((e) => e._id);
      query.enquiryId = { $in: approvedEnquiryIds };
    }

    // 1. Department-level filtering based on DepartmentApproval records
    if ((departmentSequence && departmentSequence !== 'ALL') || (departmentCode && departmentCode !== 'ALL')) {
      let targetSeq = (departmentSequence && departmentSequence !== 'ALL') ? Number(departmentSequence) : null;

      if (!targetSeq && departmentCode && departmentCode !== 'ALL') {
        const foundDept = await Department.findOne({ departmentCode: departmentCode.toUpperCase() });
        if (foundDept) targetSeq = foundDept.sequenceNumber;
      }

      if (targetSeq) {
        const approvalFilter = { departmentSequence: targetSeq };

        if (status && ['Pending', 'Accepted', 'Rejected'].includes(status)) {
          approvalFilter.status = status;
        } else {
          // All projects that have reached or passed through this department (exclude Waiting)
          approvalFilter.status = { $in: ['Pending', 'Accepted', 'Rejected'] };
        }

        const matchingApprovals = await DepartmentApproval.find(approvalFilter).select('workflowId');
        const matchingWorkflowIds = matchingApprovals.map((a) => a.workflowId);
        query._id = { $in: matchingWorkflowIds };
      }
    }

    // 2. Overall Status filter (when requested specifically or outside department scope)
    if (status && Object.values(PROJECT_WORKFLOW_STATUSES).includes(status)) {
      query.overallStatus = status;
    }

    // 3. Search query filter
    if (search && search.trim()) {
      const s = search.trim();
      query.$or = [
        { projectTrackingId: new RegExp(s, 'i') }
      ];
    }

    const workflows = await ProjectWorkflow.find(query)
      .populate({
        path: 'enquiryId',
        populate: { path: 'clientId' }
      })
      .populate('currentDepartmentId')
      .populate('lastRejectedDepartmentId')
      .sort({ projectTrackingId: -1 })
      .skip((Number(page) - 1) * Number(limit))
      .limit(Number(limit));

    const totalCount = await ProjectWorkflow.countDocuments(query);

    // Fetch department approvals for each workflow to attach approval matrix
    const workflowIds = workflows.map((w) => w._id);
    const allApprovals = await DepartmentApproval.find({ workflowId: { $in: workflowIds } }).sort({
      departmentSequence: 1
    });

    const approvalsByWorkflow = {};
    allApprovals.forEach((app) => {
      if (!approvalsByWorkflow[app.workflowId.toString()]) {
        approvalsByWorkflow[app.workflowId.toString()] = [];
      }
      approvalsByWorkflow[app.workflowId.toString()].push(app);
    });

    // Sanitize client details if viewing as production department and user is not Manager/Admin
    const sanitizedWorkflows = workflows.map((w) => {
      const wObj = w.toObject();
      wObj.approvals = approvalsByWorkflow[w._id.toString()] || [];

      // Determine active department code for data masking
      let activeDeptCode = departmentCode;
      if (!activeDeptCode && departmentSequence) {
        const dSeq = Number(departmentSequence);
        const map = {
          1: 'SALES',
          2: 'PO_TEAM',
          3: 'ACCOUNTANT',
          4: 'DRAWING',
          5: 'CT_PT',
          6: 'FABRICATION',
          7: 'METERING_DOOR',
          8: 'TESTING',
          9: 'DELIVERY',
          10: 'INSTALLATION'
        };
        activeDeptCode = map[dSeq];
      }
      if (!activeDeptCode) {
        activeDeptCode = [USER_ROLES.SALES, USER_ROLES.ADMIN, USER_ROLES.MANAGER].includes(req.user.role)
          ? 'SALES'
          : w.currentDepartmentCode;
      }
      wObj.enquiryId = sanitizeEnquiryClient(wObj.enquiryId, activeDeptCode);

      return wObj;
    });

    // Priority sorting:
    // 1. Pending requests at the top (sequential by projectTrackingId)
    // 2. Accepted requests in the middle (sequential by projectTrackingId)
    // 3. Rejected requests at the bottom (sequential by projectTrackingId)
    const targetSeqNum = departmentSequence ? Number(departmentSequence) : null;
    if (targetSeqNum) {
      const statusRank = { Pending: 1, Accepted: 2, Rejected: 3, Waiting: 4 };
      sanitizedWorkflows.sort((a, b) => {
        const appA = (a.approvals || []).find((x) => x.departmentSequence === targetSeqNum);
        const appB = (b.approvals || []).find((x) => x.departmentSequence === targetSeqNum);
        const stA = appA?.status || (a.currentDepartmentSequence === targetSeqNum ? 'Pending' : 'Waiting');
        const stB = appB?.status || (b.currentDepartmentSequence === targetSeqNum ? 'Pending' : 'Waiting');

        const rankA = statusRank[stA] || 99;
        const rankB = statusRank[stB] || 99;

        if (rankA !== rankB) {
          return rankA - rankB;
        }

        const idA = a.projectTrackingId || '';
        const idB = b.projectTrackingId || '';
        return idA.localeCompare(idB, undefined, { numeric: true, sensitivity: 'base' });
      });
    }

    return res.status(200).json({
      success: true,
      totalCount,
      workflows: sanitizedWorkflows
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 3. Get single project workflow by ID, tracking ID, or enquiry ID
 */
export const getProjectWorkflowById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { viewDepartment } = req.query;

    let workflow = null;
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      workflow = await ProjectWorkflow.findOne({
        $or: [{ _id: id }, { enquiryId: id }]
      })
        .populate({
          path: 'enquiryId',
          populate: { path: 'clientId' }
        })
        .populate('currentDepartmentId')
        .populate('lastRejectedDepartmentId');
    } else {
      const trimmedId = id.trim();
      const enq = await Enquiry.findOne({ ern: trimmedId }).select('_id');
      const orConditions = [{ projectTrackingId: trimmedId }];
      if (enq) {
        orConditions.push({ enquiryId: enq._id });
      }
      workflow = await ProjectWorkflow.findOne({ $or: orConditions })
        .populate({
          path: 'enquiryId',
          populate: { path: 'clientId' }
        })
        .populate('currentDepartmentId')
        .populate('lastRejectedDepartmentId');
    }

    if (!workflow) {
      return res.status(404).json({
        success: false,
        message: 'Project workflow record not found.'
      });
    }

    const [approvals, history, poRecord] = await Promise.all([
      DepartmentApproval.find({ workflowId: workflow._id })
        .populate('reviewedBy', 'name role email')
        .populate({ path: 'actionBy', select: 'name role email', strictPopulate: false })
        .sort({ departmentSequence: 1 }),
      WorkflowHistory.find({ workflowId: workflow._id })
        .populate({ path: 'actionBy', select: 'name role email', strictPopulate: false })
        .sort({ createdAt: -1 }),
      workflow.enquiryId
        ? PurchaseOrder.findOne({ enquiryId: workflow.enquiryId._id || workflow.enquiryId })
            .select('poId jobId finalApprovedAmount poPricingStatus poVerifiedTotalAmount adminQuotationNumber adminQuotationAmount poPriceRemarks clientApprovalRemarks')
            .lean()
        : null
    ]);

    const workflowObj = workflow.toObject();
    workflowObj.approvals = approvals;
    workflowObj.history = history;
    workflowObj.poDetails = poRecord || null;

    // Apply strict client & commercial data sanitization rule
    const isRestrictedRole = [USER_ROLES.STOCK_ADMIN, USER_ROLES.MANUFACTURING, USER_ROLES.PO_TEAM].includes(req.user.role);
    const hidePricingRoles = [USER_ROLES.STOCK_ADMIN, USER_ROLES.MANUFACTURING, USER_ROLES.QUALITY_TESTING, USER_ROLES.DELIVERY, USER_ROLES.INSTALLATION];
    const isClientPrivilegedRole = [USER_ROLES.SALES, USER_ROLES.ADMIN, USER_ROLES.MANAGER].includes(req.user.role);
    const targetDeptCode = isRestrictedRole
      ? req.user.role
      : isClientPrivilegedRole
      ? (viewDepartment || 'SALES')
      : (viewDepartment || workflow.currentDepartmentCode);
    workflowObj.enquiryId = sanitizeEnquiryClient(workflowObj.enquiryId, targetDeptCode);
    if (hidePricingRoles.includes(req.user.role)) {
      workflowObj.advancePaymentDetails = {
        status: workflowObj.advancePaymentDetails?.status || 'Pending',
        clearedAt: workflowObj.advancePaymentDetails?.clearedAt || null
      };
      if (workflowObj.enquiryId) {
        delete workflowObj.enquiryId.expectedProjectValue;
        delete workflowObj.enquiryId.offerPricing;
        delete workflowObj.enquiryId.pricing;
      }
    }

    return res.status(200).json({
      success: true,
      workflow: workflowObj
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 4. Submit for Manager Review (Sales & Marketing Step 1)
 */
export const submitForManagerReview = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;

    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });

    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    const currentVerifyStatus = workflow.drawingOADetails?.adminVerificationStatus;
    if (
      req.user.role !== 'ADMIN' &&
      ['Pending Execution Verification', 'Pending Admin Verification', 'Verified & Approved', 'Sent to Stock Admin'].includes(currentVerifyStatus)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Drawing PDF is locked because it has already been submitted to Execution Department.'
      });
    }

    if (
      workflow.overallStatus !== PROJECT_WORKFLOW_STATUSES.DRAFT &&
      workflow.overallStatus !== PROJECT_WORKFLOW_STATUSES.RETURNED_FOR_CORRECTION
    ) {
      return res.status(400).json({
        success: false,
        message: `Project cannot be submitted from status '${workflow.overallStatus}'. Current status must be Draft or Returned for Review.`
      });
    }

    const previousStatus = workflow.overallStatus;
    workflow.overallStatus = PROJECT_WORKFLOW_STATUSES.PENDING_MANAGER_REVIEW;

    // Mark Sales & Marketing department approval as Accepted
    await DepartmentApproval.findOneAndUpdate(
      { workflowId: workflow._id, departmentSequence: 1 },
      {
        status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
        remarks: remarks || 'Project draft verified and submitted for Manager Review.'
      }
    );

    await workflow.save();

    // Log history
    await WorkflowHistory.create({
      workflowId: workflow._id,
      enquiryId: workflow.enquiryId,
      projectTrackingId: workflow.projectTrackingId,
      departmentCode: 'SALES',
      departmentName: 'Sales & Marketing',
      action: 'Submitted',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus,
      newStatus: PROJECT_WORKFLOW_STATUSES.PENDING_MANAGER_REVIEW,
      remarks: remarks || 'Submitted for Manager Review.'
    });

    return res.status(200).json({
      success: true,
      message: `Project ${workflow.projectTrackingId} successfully submitted for Manager Review.`,
      workflow
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 5. Manager Review & Forwarding
 * Forwards project to PO team (initial) OR resumes directly at the department that rejected it.
 */
export const managerForward = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;

    if (req.user.role !== USER_ROLES.MANAGER && req.user.role !== USER_ROLES.ADMIN) {
      return res.status(403).json({
        success: false,
        message: 'Only Managers and Admins can forward projects to department workflow.'
      });
    }

    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });

    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    const currentVerifyStatus = workflow.drawingOADetails?.adminVerificationStatus;
    if (
      req.user.role !== 'ADMIN' &&
      ['Pending Execution Verification', 'Pending Admin Verification', 'Verified & Approved', 'Sent to Stock Admin'].includes(currentVerifyStatus)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Drawing PDF is locked because it has already been submitted to Execution Department.'
      });
    }

    const previousStatus = workflow.overallStatus;
    let targetSequence = 2; // Default to PO Team (Sequence 2)
    let isResumption = false;

    // If project was previously rejected, RESUME directly at that department!
    if (workflow.lastRejectedDepartmentId || workflow.lastRejectedDepartmentCode) {
      const rejectedDept = await Department.findOne({
        $or: [
          { _id: workflow.lastRejectedDepartmentId },
          { departmentCode: workflow.lastRejectedDepartmentCode }
        ]
      });

      if (rejectedDept) {
        targetSequence = rejectedDept.sequenceNumber;
        isResumption = true;
      }
    }

    const targetDept = await Department.findOne({ sequenceNumber: targetSequence });
    if (!targetDept) {
      return res.status(500).json({ success: false, message: `Target department sequence ${targetSequence} not found.` });
    }

    // Update workflow
    workflow.currentDepartmentId = targetDept._id;
    workflow.currentDepartmentCode = targetDept.departmentCode;
    workflow.currentDepartmentSequence = targetDept.sequenceNumber;
    workflow.overallStatus =
      targetSequence === 2
        ? PROJECT_WORKFLOW_STATUSES.PENDING_PO_APPROVAL
        : PROJECT_WORKFLOW_STATUSES.UNDER_DEPARTMENT_REVIEW;
    workflow.managerReviewedAt = new Date();
    workflow.managerForwardedAt = new Date();
    workflow.completionPercentage = Math.round((targetSequence / 10) * 100);

    // Update department approval status to PENDING
    await DepartmentApproval.findOneAndUpdate(
      { workflowId: workflow._id, departmentSequence: targetSequence },
      {
        status: DEPARTMENT_APPROVAL_STATUSES.PENDING,
        reviewedBy: null,
        reviewedAt: null
      }
    );

    await workflow.save();

    // Log history
    await WorkflowHistory.create({
      workflowId: workflow._id,
      enquiryId: workflow.enquiryId,
      projectTrackingId: workflow.projectTrackingId,
      departmentCode: 'MANAGER',
      departmentName: 'Manager Review',
      action: 'Forwarded',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus,
      newStatus: workflow.overallStatus,
      remarks: remarks || (isResumption
        ? `Manager verified rework and forwarded back to ${targetDept.departmentName} (Resumption at Stage ${targetSequence}).`
        : `Manager approved and forwarded project to ${targetDept.departmentName}.`)
    });

    return res.status(200).json({
      success: true,
      message: `Project forwarded to ${targetDept.departmentName} (Sequence ${targetSequence}).`,
      workflow
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 6. Department Action: ACCEPT or REJECT
 * Department 2 to 10 sequential approvals.
 * REJECT requires mandatory rejectionReason and remarks, returning project to Sales.
 * Resubmitted projects retain previous approvals and resume at rejected department.
 */
export const departmentAction = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      action,
      departmentSequence,
      remarks,
      rejectionReason,
      responsibleDepartmentSequence,
      attachmentUrl
    } = req.body;

    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });

    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    const currentVerifyStatus = workflow.drawingOADetails?.adminVerificationStatus;
    if (
      req.user.role !== 'ADMIN' &&
      ['Pending Execution Verification', 'Pending Admin Verification', 'Verified & Approved', 'Sent to Stock Admin'].includes(currentVerifyStatus)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Drawing PDF is locked because it has already been submitted to Execution Department.'
      });
    }

    const currentSeq = departmentSequence ? Number(departmentSequence) : workflow.currentDepartmentSequence;
    const isManagerOrAdmin = req.user.role === USER_ROLES.MANAGER || req.user.role === USER_ROLES.ADMIN;
    const isAccountantForStage3 = req.user.role === USER_ROLES.ACCOUNTANT && currentSeq === 3;
    const isPOTeamForStage2 = req.user.role === USER_ROLES.PO_TEAM && currentSeq === 2;

    // General Manager and Admin can approve any stage; Accountant for Stage 3; PO Team for Stage 2
    if (!isManagerOrAdmin && !isAccountantForStage3 && !isPOTeamForStage2) {
      return res.status(403).json({
        success: false,
        message: req.user.role === USER_ROLES.ACCOUNTANT
          ? 'Access denied: Accounts team is strictly authorized to approve and record Stage 3: Advance Payment.'
          : req.user.role === USER_ROLES.PO_TEAM
          ? 'Access denied: PO Team is authorized to verify and approve Stage 2: Purchase Order review.'
          : 'Access denied: Only General Manager, Admin, and authorized department roles can approve or reject workflow stages.'
      });
    }

    if (!['ACCEPT', 'REJECT', 'REACCEPT'].includes(action)) {
      return res.status(400).json({
        success: false,
        message: "Invalid action. Must be 'ACCEPT', 'REJECT', or 'REACCEPT'."
      });
    }

    const currentDept = await Department.findOne({ sequenceNumber: currentSeq });

    if (!currentDept) {
      return res.status(404).json({ success: false, message: `Department for sequence ${currentSeq} not found.` });
    }

    const previousStatus = workflow.overallStatus;

    if (action === 'ACCEPT' || action === 'REACCEPT') {
      if (action === 'REACCEPT' && (!remarks || !remarks.trim())) {
        return res.status(400).json({
          success: false,
          message: 'Re-assignment & resolution remarks are strictly mandatory when re-accepting a rejected project.'
        });
      }

      // 1. Mark current department approval as ACCEPTED
      await DepartmentApproval.findOneAndUpdate(
        { workflowId: workflow._id, departmentSequence: currentSeq },
        {
          status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
          remarks: remarks || (action === 'REACCEPT' ? `${currentDept.departmentName} re-assignment & rework verified.` : `${currentDept.departmentName} approval verified.`),
          attachmentUrl: attachmentUrl || null
        }
      );

      // If Stage 2 (PO Team): sync PurchaseOrder record to Completed and update SalesOrder
      if (currentSeq === 2) {
        await PurchaseOrder.findOneAndUpdate(
          { enquiryId: workflow.enquiryId },
          {
            $set: { status: 'Completed', updatedAt: new Date() },
            $push: {
              timeline: {
                status: 'Completed',
                notes: remarks || 'Purchase Order verified and cleared for Stage 3 Advance Payment.',
                updatedBy: req.user._id,
                updatedAt: new Date()
              }
            }
          }
        );

        await SalesOrder.findOneAndUpdate(
          { enquiryId: workflow.enquiryId },
          {
            $set: {
              status: 'Verified',
              'verification.isVerified': true,
              'verification.status': 'Verified',
              updatedAt: new Date()
            }
          }
        );
      }

      // If re-accepting, clear earlier rejection state
      if (action === 'REACCEPT') {
        workflow.rejectionReason = null;
        workflow.rejectionRemarks = null;
        workflow.lastRejectedDepartmentId = null;
        workflow.lastRejectedDepartmentCode = null;
        workflow.rejectedAt = null;
        workflow.rejectedBy = null;
      }

      // If Stage 2 (PO Team) approves, forward to Execution Department (before Stage 3: Advance Payment)
      if (currentSeq === 2) {
        workflow.currentDepartmentCode = 'EXECUTION';
        workflow.overallStatus = PROJECT_WORKFLOW_STATUSES.UNDER_DEPARTMENT_REVIEW;
        workflow.completionPercentage = 25;
        workflow.executionDetails = {
          ...(workflow.executionDetails?.toObject ? workflow.executionDetails.toObject() : workflow.executionDetails || {}),
          status: 'Pending Execution',
          assignedAt: new Date(),
          assignedByName: req.user.name,
          remarks: remarks || 'Approved by PO Team and forwarded to Execution Department.'
        };
        await workflow.save();

        await WorkflowHistory.create({
          workflowId: workflow._id,
          enquiryId: workflow.enquiryId,
          projectTrackingId: workflow.projectTrackingId,
          departmentCode: currentDept.departmentCode,
          departmentName: currentDept.departmentName,
          action: action === 'REACCEPT' ? 'Re-Accepted & Forwarded to Execution' : 'Accepted & Forwarded to Execution',
          actionBy: req.user._id,
          actionByName: req.user.name,
          actionByRole: req.user.role,
          previousStatus,
          newStatus: workflow.overallStatus,
          remarks: remarks || 'Approved by PO Team and forwarded to Execution Department.'
        });

        return res.status(200).json({
          success: true,
          message: `PO Team approved ${workflow.projectTrackingId} and forwarded it to Execution Department!`,
          workflow
        });
      }

      // If Stage 3 (Advance Payment) or advancePaymentDetails passed
      if (req.body.advancePaymentDetails || currentSeq === 3) {
        const apData = req.body.advancePaymentDetails || {};
        workflow.advancePaymentDetails = {
          ...(workflow.advancePaymentDetails || {}),
          ...apData,
          clearedAt: apData.clearedAt || new Date(),
          clearedBy: req.user._id,
          clearedByName: req.user.name,
          status: apData.status || 'Cleared'
        };
        await Enquiry.findByIdAndUpdate(workflow.enquiryId, {
          $set: { advancePaymentDetails: workflow.advancePaymentDetails }
        });
      }

      // If Stage 4 (Drawing / Order Acknowledgement) or drawingOADetails passed
      if (req.body.drawingOADetails || currentSeq === 4) {
        const drawData = req.body.drawingOADetails || {};
        const currentDrawingPdf = drawData.drawingPdfUrl || workflow.drawingOADetails?.drawingPdfUrl;

        // Strict: Drawing PDF must be uploaded before Execution Dept / Admin can verify or advance to Stage 5
        if (!currentDrawingPdf) {
          return res.status(400).json({
            success: false,
            message: 'Drawing PDF is required: The Design Engineer must upload the official Drawing PDF before verification and approval.'
          });
        }

        // Strict: Only Execution Dept, Admin, or General Manager can perform the final verification to move to Stage 5
        if (!['EXECUTION', 'ADMIN', 'MANAGER'].includes(req.user.role)) {
          return res.status(403).json({
            success: false,
            message: 'Drawing PDF has been uploaded and is pending Execution Department verification. Only Execution Department, Administrator, or Operations Manager can verify drawings and advance the project to Stage 5.'
          });
        }

        workflow.drawingOADetails = {
          ...(workflow.drawingOADetails || {}),
          ...drawData,
          drawingPdfUrl: currentDrawingPdf,
          adminVerificationStatus: 'Verified & Approved',
          adminVerifiedAt: new Date(),
          adminVerifiedBy: req.user._id,
          adminVerifiedByName: req.user.name,
          adminVerificationRemarks: remarks || `Drawing PDF verified and approved by ${req.user.role === 'EXECUTION' ? 'Execution Department' : req.user.name}.`,
          approvedAt: drawData.approvedAt || new Date(),
          approvedBy: req.user._id,
          approvedByName: req.user.name
        };
        await Enquiry.findByIdAndUpdate(workflow.enquiryId, {
          $set: { drawingOADetails: workflow.drawingOADetails }
        });
      }

      // If Installation (Sequence 10), complete the workflow!
      if (currentSeq === 10) {
        workflow.overallStatus = PROJECT_WORKFLOW_STATUSES.COMPLETED;
        workflow.completedAt = new Date();
        workflow.completionPercentage = 100;
        await workflow.save();

        await WorkflowHistory.create({
          workflowId: workflow._id,
          enquiryId: workflow.enquiryId,
          projectTrackingId: workflow.projectTrackingId,
          departmentCode: currentDept.departmentCode,
          departmentName: currentDept.departmentName,
          action: action === 'REACCEPT' ? 'Re-Accepted & Completed' : 'Completed',
          actionBy: req.user._id,
          actionByName: req.user.name,
          actionByRole: req.user.role,
          previousStatus,
          newStatus: PROJECT_WORKFLOW_STATUSES.COMPLETED,
          remarks: remarks || (action === 'REACCEPT' ? 'Re-assigned, re-accepted, and project workflow finished successfully.' : 'Final Installation completed. Project workflow finished successfully.')
        });

        return res.status(200).json({
          success: true,
          message: `Project ${workflow.projectTrackingId} successfully ${action === 'REACCEPT' ? 're-accepted and completed' : 'approved and completed'} by Installation team!`,
          workflow
        });
      }

      // Move to Next Department (currentSeq + 1)
      const nextSeq = currentSeq + 1;
      const nextDept = await Department.findOne({ sequenceNumber: nextSeq });

      if (nextDept) {
        workflow.currentDepartmentId = nextDept._id;
        workflow.currentDepartmentCode = nextDept.departmentCode;
        workflow.currentDepartmentSequence = nextSeq;
        workflow.overallStatus = PROJECT_WORKFLOW_STATUSES.UNDER_DEPARTMENT_REVIEW;
        workflow.completionPercentage = Math.round((nextSeq / 10) * 100);

        // Update next department approval status to PENDING
        await DepartmentApproval.findOneAndUpdate(
          { workflowId: workflow._id, departmentSequence: nextSeq },
          {
            status: DEPARTMENT_APPROVAL_STATUSES.PENDING
          }
        );

        // Auto-sync into Module 04 (Engineering & Drawing Approval) once PO is cleared (Stage 3+)
        if (nextSeq >= 3) {
          try {
            const order = await SalesOrder.findOne({
              $or: [{ enquiryId: workflow.enquiryId }, { _id: workflow.salesOrderId }]
            }).populate('clientId enquiryId');
            if (order) {
              await syncEngineeringProjectForOrder(order, req.user);
            }
          } catch (syncErr) {
            console.error('Error auto-syncing engineering project at Stage 4:', syncErr);
          }
        }
      }

      await workflow.save();

      // Log history
      await WorkflowHistory.create({
        workflowId: workflow._id,
        enquiryId: workflow.enquiryId,
        projectTrackingId: workflow.projectTrackingId,
        departmentCode: currentDept.departmentCode,
        departmentName: currentDept.departmentName,
        action: action === 'REACCEPT' ? 'Re-Accepted & Forwarded' : 'Accepted',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus,
        newStatus: workflow.overallStatus,
        remarks: remarks || (action === 'REACCEPT'
          ? `Re-assigned with resolution remarks and re-accepted at ${currentDept.departmentName}. Moved forward to ${nextDept?.departmentName || 'next stage'}.`
          : `${currentDept.departmentName} stage approved and forwarded to next department.`)
      });

      return res.status(200).json({
        success: true,
        message: action === 'REACCEPT'
          ? `Project successfully re-assigned, re-accepted at ${currentDept.departmentName}, and forwarded to ${nextDept?.departmentName || 'next stage'}.`
          : `${currentDept.departmentName} approved. Project moved to ${nextDept?.departmentName || 'next stage'}.`,
        workflow
      });
    }

    if (action === 'REJECT') {
      // Rejection reason and remarks are strictly mandatory
      if (!rejectionReason || !rejectionReason.trim() || !remarks || !remarks.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Both Rejection Reason and Detailed Remarks are strictly mandatory when rejecting a project.'
        });
      }

      // Determine responsible/target department for correction (among all 10 departments)
      const respSeq = responsibleDepartmentSequence
        ? Number(responsibleDepartmentSequence)
        : currentSeq;
      const respDept = (await Department.findOne({ sequenceNumber: respSeq })) || currentDept;

      // Mark current department as REJECTED
      await DepartmentApproval.findOneAndUpdate(
        { workflowId: workflow._id, departmentSequence: currentSeq },
        {
          status: DEPARTMENT_APPROVAL_STATUSES.REJECTED,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
          remarks: remarks.trim(),
          rejectionReason: rejectionReason.trim(),
          attachmentUrl: attachmentUrl || null
        }
      );

      // Return project to Sales & Marketing with rejection details and responsible department
      workflow.overallStatus = PROJECT_WORKFLOW_STATUSES.RETURNED_FOR_CORRECTION;
      workflow.lastRejectedDepartmentId = respDept._id;
      workflow.lastRejectedDepartmentCode = respDept.departmentCode;
      workflow.rejectionReason = rejectionReason.trim();
      workflow.rejectionRemarks = remarks.trim();
      workflow.rejectedAt = new Date();
      workflow.rejectedBy = req.user._id;

      await workflow.save();

      // Log history
      await WorkflowHistory.create({
        workflowId: workflow._id,
        enquiryId: workflow.enquiryId,
        projectTrackingId: workflow.projectTrackingId,
        departmentCode: currentDept.departmentCode,
        departmentName: currentDept.departmentName,
        action: 'Rejected',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus,
        newStatus: PROJECT_WORKFLOW_STATUSES.RETURNED_FOR_CORRECTION,
        rejectionReason: rejectionReason.trim(),
        remarks: `[Correction Stage: ${respDept.departmentName}] ${remarks.trim()}`
      });

      return res.status(200).json({
        success: true,
        message: `Project rejected by ${currentDept.departmentName} (Correction assigned to: ${respDept.departmentName}) and returned to Sales & Marketing.`,
        workflow
      });
    }
  } catch (err) {
    next(err);
  }
};

/**
 * 7. Sales & Marketing Resubmission after Rework
 */
export const salesResubmit = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { remarks, updatedProjectData } = req.body;

    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });

    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    const currentVerifyStatus = workflow.drawingOADetails?.adminVerificationStatus;
    if (
      req.user.role !== 'ADMIN' &&
      ['Pending Execution Verification', 'Pending Admin Verification', 'Verified & Approved', 'Sent to Stock Admin'].includes(currentVerifyStatus)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Drawing PDF is locked because it has already been submitted to Execution Department.'
      });
    }

    if (workflow.overallStatus !== PROJECT_WORKFLOW_STATUSES.RETURNED_FOR_CORRECTION) {
      return res.status(400).json({
        success: false,
        message: `Only projects in '${PROJECT_WORKFLOW_STATUSES.RETURNED_FOR_CORRECTION}' status can be resubmitted.`
      });
    }

    // Optionally update enquiry details if rework changes were made
    if (updatedProjectData && workflow.enquiryId) {
      await Enquiry.findByIdAndUpdate(workflow.enquiryId, {
        $set: updatedProjectData
      });
    }

    const previousStatus = workflow.overallStatus;
    workflow.overallStatus = PROJECT_WORKFLOW_STATUSES.PENDING_MANAGER_REVIEW;
    workflow.resubmittedAt = new Date();
    await workflow.save();

    await WorkflowHistory.create({
      workflowId: workflow._id,
      enquiryId: workflow.enquiryId,
      projectTrackingId: workflow.projectTrackingId,
      departmentCode: 'SALES',
      departmentName: 'Sales & Marketing',
      action: 'Resubmitted',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus,
      newStatus: PROJECT_WORKFLOW_STATUSES.PENDING_MANAGER_REVIEW,
      remarks: remarks || 'Rework completed by Sales & Marketing. Resubmitted for Manager Review.'
    });

    return res.status(200).json({
      success: true,
      message: `Project ${workflow.projectTrackingId} resubmitted for Manager Review.`,
      workflow
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 8. Dashboard Statistics
 */
export const getDashboardStats = async (req, res, next) => {
  try {
    const [
      totalProjects,
      draftCount,
      pendingManagerReview,
      underDepartmentReview,
      returnedForSalesReview,
      completedCount,
      departments
    ] = await Promise.all([
      ProjectWorkflow.countDocuments(),
      ProjectWorkflow.countDocuments({ overallStatus: PROJECT_WORKFLOW_STATUSES.DRAFT }),
      ProjectWorkflow.countDocuments({ overallStatus: PROJECT_WORKFLOW_STATUSES.PENDING_MANAGER_REVIEW }),
      ProjectWorkflow.countDocuments({
        overallStatus: {
          $in: [PROJECT_WORKFLOW_STATUSES.PENDING_PO_APPROVAL, PROJECT_WORKFLOW_STATUSES.UNDER_DEPARTMENT_REVIEW]
        }
      }),
      ProjectWorkflow.countDocuments({ overallStatus: PROJECT_WORKFLOW_STATUSES.RETURNED_FOR_CORRECTION }),
      ProjectWorkflow.countDocuments({ overallStatus: PROJECT_WORKFLOW_STATUSES.COMPLETED }),
      Department.find({ isActive: true }).sort({ sequenceNumber: 1 })
    ]);

    // Count pending per department
    const departmentPending = {};
    for (const d of departments) {
      const count = await DepartmentApproval.countDocuments({
        departmentSequence: d.sequenceNumber,
        status: DEPARTMENT_APPROVAL_STATUSES.PENDING
      });
      departmentPending[d.departmentCode] = {
        name: d.departmentName,
        sequence: d.sequenceNumber,
        count
      };
    }

    return res.status(200).json({
      success: true,
      stats: {
        totalProjects,
        draftCount,
        pendingManagerReview,
        underDepartmentReview,
        returnedForSalesReview,
        completedCount,
        departmentPending
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Update Advance Payment Details
 */
export const updateAdvancePayment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { advancePaymentDetails } = req.body;

    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });

    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    const currentVerifyStatus = workflow.drawingOADetails?.adminVerificationStatus;
    if (
      req.user.role !== 'ADMIN' &&
      ['Pending Execution Verification', 'Pending Admin Verification', 'Verified & Approved', 'Sent to Stock Admin'].includes(currentVerifyStatus)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Drawing PDF is locked because it has already been submitted to Execution Department.'
      });
    }

    workflow.advancePaymentDetails = {
      ...(workflow.advancePaymentDetails || {}),
      ...advancePaymentDetails,
      updatedAt: new Date(),
      updatedBy: req.user._id,
      updatedByName: req.user.name
    };

    await workflow.save();
    await Enquiry.findByIdAndUpdate(workflow.enquiryId, {
      $set: { advancePaymentDetails: workflow.advancePaymentDetails }
    });

    return res.status(200).json({
      success: true,
      message: 'Advance Payment details saved successfully.',
      workflow
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Update Drawing & Order Acknowledgement Details
 */
export const updateDrawingOADetails = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { drawingOADetails } = req.body;

    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });

    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    const currentVerifyStatus = workflow.drawingOADetails?.adminVerificationStatus;
    if (
      req.user.role !== 'ADMIN' &&
      ['Pending Execution Verification', 'Pending Admin Verification', 'Verified & Approved', 'Sent to Stock Admin'].includes(currentVerifyStatus)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Drawing PDF is locked because it has already been submitted to Execution Department.'
      });
    }

    workflow.drawingOADetails = {
      ...(workflow.drawingOADetails || {}),
      ...(drawingOADetails || {}),
      approvedAt: drawingOADetails?.approvedAt || new Date(),
      approvedBy: req.user._id,
      approvedByName: req.user.name
    };

    await workflow.save();
    await Enquiry.findByIdAndUpdate(workflow.enquiryId, {
      $set: { drawingOADetails: workflow.drawingOADetails }
    });

    return res.status(200).json({
      success: true,
      message: 'Drawing & Order Acknowledgement details saved successfully.',
      workflow
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Upload Drawing PDF for Stage 4 (Drawing / OA)
 */
export const uploadWorkflowDrawingPdf = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please select a Drawing PDF file to upload.' });
    }

    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });

    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    const currentVerifyStatus = workflow.drawingOADetails?.adminVerificationStatus;
    if (
      req.user.role !== 'ADMIN' &&
      ['Pending Execution Verification', 'Pending Admin Verification', 'Verified & Approved', 'Sent to Stock Admin'].includes(currentVerifyStatus)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Drawing PDF is locked because it has already been submitted to Execution Department.'
      });
    }

    const cloudRes = await uploadImageToCloudinary(
      req.file.path,
      req.file.filename,
      'skypower_erp/drawing_pdfs',
      req.file.mimetype
    );
    const drawingPdfUrl = cloudRes.url;
    const drawingPdfName = req.file.originalname;

    let meta = {};
    if (req.body.drawingOADetails) {
      try {
        meta = typeof req.body.drawingOADetails === 'string' ? JSON.parse(req.body.drawingOADetails) : req.body.drawingOADetails;
      } catch (e) {
        meta = {};
      }
    }

    workflow.drawingOADetails = {
      ...(workflow.drawingOADetails || {}),
      ...meta,
      drawingPdfUrl,
      drawingPdfName,
      drawingPdfUploadedAt: new Date(),
      drawingPdfUploadedBy: req.user._id,
      drawingPdfUploadedByName: req.user.name,
      adminVerificationStatus: 'Uploaded (Draft)',
      reassignedAt: null,
      reassignedByName: '',
      reassignedNote: '',
      customerSubmittedAt: null,
      customerSubmittedByName: '',
      customerAcceptedAt: null,
      customerAcceptedByName: '',
      customerAcceptanceNotes: ''
    };

    await workflow.save();
    await Enquiry.findByIdAndUpdate(workflow.enquiryId, {
      $set: { drawingOADetails: workflow.drawingOADetails }
    });

    // Record in WorkflowHistory
    await WorkflowHistory.create({
      workflowId: workflow._id,
      enquiryId: workflow.enquiryId,
      projectTrackingId: workflow.projectTrackingId,
      departmentCode: 'DRAWING',
      departmentName: 'Drawing / Order Acknowledgement',
      action: 'Drawing Uploaded',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus: workflow.overallStatus,
      newStatus: workflow.overallStatus,
      remarks: `Drawing PDF (${drawingPdfName}) uploaded as draft by ${req.user.name}. Ready to submit to Execution Department.`
    });

    return res.status(200).json({
      success: true,
      message: 'Drawing PDF uploaded as draft. Click "Submit to Execution Dept" when ready.',
      drawingOADetails: workflow.drawingOADetails,
      workflow
    });
  } catch (err) {
    next(err);
  }
};

export const submitDrawingToExecution = async (req, res, next) => {
  try {
    const { id } = req.params;
    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });

    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    if (!workflow.drawingOADetails?.drawingPdfUrl) {
      return res.status(400).json({ success: false, message: 'Please upload a Drawing PDF before submitting.' });
    }

    const currentStatus = workflow.drawingOADetails.adminVerificationStatus || 'Pending Upload';
    if (!['Pending Upload', 'Uploaded (Draft)', 'Revision Required'].includes(currentStatus)) {
      return res.status(400).json({
        success: false,
        message: `Drawing PDF has already been submitted (Status: ${currentStatus}).`
      });
    }

    workflow.drawingOADetails = {
      ...(workflow.drawingOADetails?.toObject ? workflow.drawingOADetails.toObject() : workflow.drawingOADetails || {}),
      adminVerificationStatus: 'Pending Execution Verification',
      adminVerificationRemarks: ''
    };

    await workflow.save();
    await Enquiry.findByIdAndUpdate(workflow.enquiryId, {
      $set: { drawingOADetails: workflow.drawingOADetails }
    });

    await WorkflowHistory.create({
      workflowId: workflow._id,
      enquiryId: workflow.enquiryId,
      projectTrackingId: workflow.projectTrackingId,
      departmentCode: 'DRAWING',
      departmentName: 'Drawing / Order Acknowledgement',
      action: 'Drawing Submitted to Execution',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus: workflow.overallStatus,
      newStatus: workflow.overallStatus,
      remarks: `Drawing PDF (${workflow.drawingOADetails.drawingPdfName || 'Drawing.pdf'}) submitted to Execution Department by ${req.user.name}.`
    });

    return res.status(200).json({
      success: true,
      message: 'Drawing PDF submitted to Execution Department for verification & approval!',
      drawingOADetails: workflow.drawingOADetails,
      workflow
    });
  } catch (err) {
    next(err);
  }
};

export const removeWorkflowDrawingPdf = async (req, res, next) => {
  try {
    const { id } = req.params;
    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });

    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    const currentStatus = workflow.drawingOADetails?.adminVerificationStatus || 'Pending Upload';
    if (
      req.user.role !== 'ADMIN' &&
      ['Pending Execution Verification', 'Pending Admin Verification', 'Verified & Approved', 'Sent to Stock Admin'].includes(currentStatus)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Cannot remove Drawing PDF because it has already been submitted to Execution Department.'
      });
    }

    workflow.drawingOADetails = {
      ...(workflow.drawingOADetails?.toObject ? workflow.drawingOADetails.toObject() : workflow.drawingOADetails || {}),
      drawingPdfUrl: '',
      drawingPdfName: '',
      drawingPdfUploadedAt: null,
      drawingPdfUploadedBy: null,
      drawingPdfUploadedByName: '',
      adminVerificationStatus: 'Pending Upload',
      adminVerificationRemarks: ''
    };

    await workflow.save();
    await Enquiry.findByIdAndUpdate(workflow.enquiryId, {
      $set: { drawingOADetails: workflow.drawingOADetails }
    });

    return res.status(200).json({
      success: true,
      message: 'Draft Drawing PDF removed.',
      drawingOADetails: workflow.drawingOADetails,
      workflow
    });
  } catch (err) {
    next(err);
  }
};

export const salesRejectDrawing = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;

    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });

    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    if (!workflow.drawingOADetails?.drawingPdfUrl) {
      return res.status(400).json({ success: false, message: 'No Drawing PDF found on this project.' });
    }

    const previousStatus = workflow.overallStatus;
    const reasonText = (remarks || '').trim() || 'Client/Sales revision required.';
    const fullNote = `Rejected by Sales (${req.user.name}): ${reasonText}`;

    workflow.drawingOADetails = {
      ...(workflow.drawingOADetails?.toObject ? workflow.drawingOADetails.toObject() : workflow.drawingOADetails || {}),
      adminVerificationStatus: 'Revision Required',
      adminVerificationRemarks: fullNote,
      sentToSalesAt: null,
      reassignedAt: null,
      reassignedByName: '',
      reassignedNote: '',
      customerSubmittedAt: null,
      customerSubmittedByName: '',
      customerAcceptedAt: null,
      customerAcceptedByName: '',
      customerAcceptanceNotes: ''
    };

    // Return workflow stage back to Stage 4 (DRAWING) so Design Engineer can re-upload
    const dept4 = await Department.findOne({ sequenceNumber: 4 });
    if (dept4) {
      workflow.currentDepartmentId = dept4._id;
      workflow.currentDepartmentCode = dept4.departmentCode;
    } else {
      workflow.currentDepartmentCode = 'DRAWING';
    }
    workflow.currentDepartmentSequence = 4;
    workflow.overallStatus = PROJECT_WORKFLOW_STATUSES.UNDER_DEPARTMENT_REVIEW;
    workflow.completionPercentage = 40;

    await DepartmentApproval.findOneAndUpdate(
      { workflowId: workflow._id, departmentSequence: 4 },
      {
        status: DEPARTMENT_APPROVAL_STATUSES.RETURNED,
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
        remarks: fullNote
      }
    );

    await workflow.save();
    await Enquiry.findByIdAndUpdate(workflow.enquiryId, {
      $set: { drawingOADetails: workflow.drawingOADetails }
    });

    try {
      const linkedSo = await SalesOrder.findOne({ enquiryId: workflow.enquiryId }).select('_id').lean();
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
      console.error('Error syncing EngineeringProject on Sales drawing rejection:', engErr);
    }

    await WorkflowHistory.create({
      workflowId: workflow._id,
      enquiryId: workflow.enquiryId,
      projectTrackingId: workflow.projectTrackingId,
      departmentCode: 'SALES',
      departmentName: 'Sales & Marketing',
      action: 'Drawing Rejected by Sales',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus,
      newStatus: workflow.overallStatus,
      remarks: fullNote
    });

    return res.status(200).json({
      success: true,
      message: 'Drawing rejected and returned to Design Engineer & Execution Dept for revision.',
      workflow
    });
  } catch (err) {
    next(err);
  }
};

export const salesSendDrawingToCustomer = async (req, res, next) => {
  try {
    const { id } = req.params;
    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });

    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    if (!workflow.drawingOADetails?.drawingPdfUrl) {
      return res.status(400).json({ success: false, message: 'No Drawing PDF found on this project.' });
    }

    workflow.drawingOADetails = {
      ...(workflow.drawingOADetails?.toObject ? workflow.drawingOADetails.toObject() : workflow.drawingOADetails || {}),
      customerApprovalStatus: 'Pending Customer Approval',
      customerSubmittedAt: new Date(),
      customerSubmittedByName: req.user.name
    };

    await workflow.save();
    await Enquiry.findByIdAndUpdate(workflow.enquiryId, {
      $set: { drawingOADetails: workflow.drawingOADetails }
    });

    await WorkflowHistory.create({
      workflowId: workflow._id,
      enquiryId: workflow.enquiryId,
      projectTrackingId: workflow.projectTrackingId,
      departmentCode: 'SALES',
      departmentName: 'Sales & Marketing',
      action: 'Drawing Sent to Customer',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus: workflow.overallStatus,
      newStatus: workflow.overallStatus,
      remarks: `Approved Drawing PDF sent to customer by ${req.user.name}.`
    });

    return res.status(200).json({
      success: true,
      message: 'Drawing PDF marked as sent to customer!',
      workflow
    });
  } catch (err) {
    next(err);
  }
};

export const salesCustomerAcceptedDrawing = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;

    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });

    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    if (!workflow.drawingOADetails?.drawingPdfUrl) {
      return res.status(400).json({ success: false, message: 'No Drawing PDF found on this project.' });
    }

    const notes = (remarks || '').trim() || 'Customer accepted the drawing.';

    workflow.drawingOADetails = {
      ...(workflow.drawingOADetails?.toObject ? workflow.drawingOADetails.toObject() : workflow.drawingOADetails || {}),
      customerApprovalStatus: 'Approved with Code 1 (Clean)',
      customerSubmittedAt: workflow.drawingOADetails?.customerSubmittedAt || new Date(),
      customerSubmittedByName: workflow.drawingOADetails?.customerSubmittedByName || req.user.name,
      customerAcceptedAt: new Date(),
      customerAcceptedByName: req.user.name,
      customerAcceptanceNotes: notes
    };

    await workflow.save();
    await Enquiry.findByIdAndUpdate(workflow.enquiryId, {
      $set: { drawingOADetails: workflow.drawingOADetails }
    });

    await WorkflowHistory.create({
      workflowId: workflow._id,
      enquiryId: workflow.enquiryId,
      projectTrackingId: workflow.projectTrackingId,
      departmentCode: 'SALES',
      departmentName: 'Sales & Marketing',
      action: 'Customer Accepted & Moved to Execution',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus: workflow.overallStatus,
      newStatus: workflow.overallStatus,
      remarks: `Customer accepted drawing (${req.user.name}): ${notes}`
    });

    return res.status(200).json({
      success: true,
      message: 'Customer acceptance recorded and moved to Execution Department!',
      workflow
    });
  } catch (err) {
    next(err);
  }
};

export const salesUploadInstallationPdf = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please select a PDF file to upload.' });
    }

    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });
    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    if (req.user.role !== USER_ROLES.ADMIN && workflow.salesInstallationHandover?.sentAt) {
      return res.status(403).json({
        success: false,
        message: 'Handover PDF is locked because it has already been sent to Installation & Service.'
      });
    }

    const cloudRes = await uploadImageToCloudinary(
      req.file.path,
      req.file.filename,
      'skypower_erp/installation_handover',
      req.file.mimetype
    );

    workflow.salesInstallationHandover = {
      ...(workflow.salesInstallationHandover?.toObject
        ? workflow.salesInstallationHandover.toObject()
        : workflow.salesInstallationHandover || {}),
      pdfUrl: cloudRes.url,
      pdfName: req.file.originalname,
      uploadedAt: new Date(),
      uploadedByName: req.user.name
    };
    await workflow.save();

    return res.status(200).json({
      success: true,
      message: 'PDF uploaded! Click "Send PDF to Installation & Service" when ready.',
      pdfUrl: cloudRes.url,
      pdfName: req.file.originalname,
      workflow
    });
  } catch (err) {
    next(err);
  }
};

export const salesSendToInstallation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;

    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });
    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    if (!workflow.salesInstallationHandover?.pdfUrl) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a PDF before sending to Installation & Service.'
      });
    }

    const previousStatus = workflow.overallStatus;
    const note = (remarks || '').trim() || `Handover PDF (${workflow.salesInstallationHandover.pdfName || 'Document.pdf'}) forwarded to Installation & Service.`;

    workflow.salesInstallationHandover = {
      ...(workflow.salesInstallationHandover?.toObject
        ? workflow.salesInstallationHandover.toObject()
        : workflow.salesInstallationHandover || {}),
      sentAt: new Date(),
      sentByName: req.user.name,
      remarks: note
    };

    const dept10 = await Department.findOne({ sequenceNumber: 10 });
    if (dept10) {
      workflow.currentDepartmentId = dept10._id;
      workflow.currentDepartmentCode = dept10.departmentCode;
    } else {
      workflow.currentDepartmentCode = 'INSTALLATION';
    }
    workflow.currentDepartmentSequence = 10;
    workflow.overallStatus = PROJECT_WORKFLOW_STATUSES.UNDER_DEPARTMENT_REVIEW;
    workflow.completionPercentage = 95;

    await DepartmentApproval.findOneAndUpdate(
      { workflowId: workflow._id, departmentSequence: 9, status: { $ne: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED } },
      {
        status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
        remarks: 'Cleared via Sales handover to Installation & Service.'
      }
    );
    await DepartmentApproval.findOneAndUpdate(
      { workflowId: workflow._id, departmentSequence: 10 },
      { status: DEPARTMENT_APPROVAL_STATUSES.PENDING }
    );

    await workflow.save();

    // Ensure an InstallationService record exists
    const existingInst = await InstallationService.findOne({ projectWorkflowId: workflow._id });
    if (!existingInst) {
      const year = new Date().getFullYear();
      const svcPrefix = `SVC-${year}-`;
      const lastSvc = await InstallationService.findOne({ serviceJobNumber: { $regex: `^${svcPrefix}` } })
        .sort({ createdAt: -1 })
        .lean();
      let nextSvcNum = 1;
      if (lastSvc?.serviceJobNumber) {
        const parsed = parseInt(lastSvc.serviceJobNumber.split('-')[2], 10);
        if (!Number.isNaN(parsed)) nextSvcNum = parsed + 1;
      }
      const so = workflow.enquiryId ? await SalesOrder.findOne({ enquiryId: workflow.enquiryId }).lean() : null;
      await InstallationService.create({
        serviceJobNumber: `${svcPrefix}${String(nextSvcNum).padStart(4, '0')}`,
        deliveryDispatchId: null,
        projectWorkflowId: workflow._id,
        projectTrackingId: workflow.projectTrackingId,
        enquiryId: workflow.enquiryId,
        siteLocation: so?.siteAddress || 'Client Site',
        status: 'Planned',
        remarks: note
      });
    }

    await WorkflowHistory.create({
      workflowId: workflow._id,
      enquiryId: workflow.enquiryId,
      projectTrackingId: workflow.projectTrackingId,
      departmentCode: 'SALES',
      departmentName: 'Sales & Marketing',
      action: 'Sales Handover PDF Sent to Installation & Service',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus,
      newStatus: workflow.overallStatus,
      remarks: note
    });

    return res.status(200).json({
      success: true,
      message: 'Handover PDF sent to Installation & Service Module!',
      workflow
    });
  } catch (err) {
    next(err);
  }
};

export const salesRemoveInstallationPdf = async (req, res, next) => {
  try {
    const { id } = req.params;
    const workflow = await ProjectWorkflow.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { projectTrackingId: id }]
    });
    if (!workflow) {
      return res.status(404).json({ success: false, message: 'Project workflow not found.' });
    }

    if (req.user.role !== USER_ROLES.ADMIN && workflow.salesInstallationHandover?.sentAt) {
      return res.status(403).json({
        success: false,
        message: 'Cannot remove PDF because it has already been sent to Installation & Service.'
      });
    }

    workflow.salesInstallationHandover = {
      pdfUrl: '',
      pdfName: '',
      uploadedAt: null,
      uploadedByName: '',
      sentAt: null,
      sentByName: '',
      remarks: ''
    };
    await workflow.save();

    return res.status(200).json({
      success: true,
      message: 'Draft handover PDF removed.',
      workflow
    });
  } catch (err) {
    next(err);
  }
};


