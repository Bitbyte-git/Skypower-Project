import { DeliveryDispatch } from '../models/DeliveryDispatch.js';
import { InstallationService } from '../models/InstallationService.js';
import { QualityInspection } from '../models/QualityInspection.js';
import { SalesOrder } from '../models/SalesOrder.js';
import { ProjectWorkflow } from '../models/ProjectWorkflow.js';
import { Department } from '../models/Department.js';
import { DepartmentApproval } from '../models/DepartmentApproval.js';
import { WorkflowHistory } from '../models/WorkflowHistory.js';
import { DEPARTMENT_APPROVAL_STATUSES } from '../constants/statuses.js';
import { generateDeliveryDispatchPDF } from '../services/deliveryPdfService.js';
import { uploadImageToCloudinary } from '../services/cloudinaryService.js';

export const getDeliveryDispatches = async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const filter = {};
    if (status && status !== 'ALL') filter.status = status;
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ dispatchNumber: regex }, { projectTrackingId: regex }];
    }

    const dispatches = await DeliveryDispatch.find(filter)
      .populate('qualityInspectionId', 'qcNumber status releasedAt releasedBy')
      .populate('manufacturingJobId', 'jobNumber')
      .populate('projectWorkflowId', 'projectTrackingId currentDepartmentSequence currentDepartmentCode overallStatus')
      .populate({
        path: 'enquiryId',
        select: 'ern project products clientId clientSnapshot',
        populate: { path: 'clientId', select: 'companyName clientCode siteAddress contactPerson mobile' }
      })
      .sort({ updatedAt: -1 })
      .lean();

    const stats = {
      total: dispatches.length,
      ready: dispatches.filter((d) => d.status === 'Ready for Dispatch').length,
      packing: dispatches.filter((d) => d.status === 'Packing & Loading').length,
      inTransit: dispatches.filter((d) => d.status === 'In Transit').length,
      delivered: dispatches.filter((d) => d.status === 'Delivered').length
    };

    return res.status(200).json({ success: true, stats, dispatches });
  } catch (err) {
    next(err);
  }
};

export const updateDeliveryDispatch = async (req, res, next) => {
  try {
    const { status, transporterName, vehicleNumber, lrDocketNumber, deliveryRemarks } = req.body;
    const dispatch = await DeliveryDispatch.findById(req.params.id);
    if (!dispatch) {
      return res.status(404).json({ success: false, message: 'Dispatch record not found.' });
    }

    if (transporterName !== undefined) dispatch.transporterName = transporterName;
    if (vehicleNumber !== undefined) dispatch.vehicleNumber = vehicleNumber;
    if (lrDocketNumber !== undefined) dispatch.lrDocketNumber = lrDocketNumber;
    if (deliveryRemarks !== undefined) dispatch.deliveryRemarks = deliveryRemarks;
    dispatch.updatedByName = req.user.name;

    if (status) {
      dispatch.status = status;
      if (status === 'In Transit' && !dispatch.dispatchedAt) {
        dispatch.dispatchedAt = new Date();
      }
      if (status === 'Delivered') {
        dispatch.dispatchedAt = dispatch.dispatchedAt || new Date();
        dispatch.deliveredAt = new Date();
      }
    }

    await dispatch.save();

    const wf = await ProjectWorkflow.findById(dispatch.projectWorkflowId);
    if (wf && status === 'In Transit') {
      await WorkflowHistory.create({
        workflowId: wf._id,
        enquiryId: wf.enquiryId,
        projectTrackingId: wf.projectTrackingId,
        departmentCode: 'DELIVERY',
        departmentName: 'Dispatch & Delivery',
        action: 'Dispatched for Delivery',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus: wf.overallStatus,
        newStatus: wf.overallStatus,
        remarks: `${dispatch.dispatchNumber} dispatched via ${dispatch.transporterName || 'Transport'} (${dispatch.vehicleNumber || 'Vehicle TBD'}).`
      });
    }

    if (wf && status === 'Delivered') {
      const dept9 = await Department.findOne({ sequenceNumber: 9 });
      if (wf.currentDepartmentSequence <= 8) {
        wf.currentDepartmentSequence = 9;
        if (dept9) {
          wf.currentDepartmentId = dept9._id;
          wf.currentDepartmentCode = dept9.departmentCode;
        }
        wf.completionPercentage = Math.max(wf.completionPercentage || 0, 90);
        await wf.save();
      }

      await DepartmentApproval.findOneAndUpdate(
        { workflowId: wf._id, departmentSequence: 8 },
        {
          status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
          remarks: dispatch.deliveryRemarks || `${dispatch.dispatchNumber} delivered to site.`
        }
      );
      await DepartmentApproval.findOneAndUpdate(
        { workflowId: wf._id, departmentSequence: 9 },
        { status: DEPARTMENT_APPROVAL_STATUSES.PENDING }
      );

      await WorkflowHistory.create({
        workflowId: wf._id,
        enquiryId: wf.enquiryId,
        projectTrackingId: wf.projectTrackingId,
        departmentCode: 'DELIVERY',
        departmentName: 'Dispatch & Delivery',
        action: 'Delivered',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus: wf.overallStatus,
        newStatus: wf.overallStatus,
        remarks: `${dispatch.dispatchNumber} delivered and moved to 09. Installation & Services.`
      });
    }

    // Automatically create 09. Installation & Services Job Card when Delivered
    if (status === 'Delivered') {
      const existingSvc = await InstallationService.findOne({ deliveryDispatchId: dispatch._id });
      if (!existingSvc) {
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
        const so = dispatch.enquiryId ? await SalesOrder.findOne({ enquiryId: dispatch.enquiryId }).lean() : null;
        await InstallationService.create({
          serviceJobNumber: `${svcPrefix}${String(nextSvcNum).padStart(4, '0')}`,
          deliveryDispatchId: dispatch._id,
          projectWorkflowId: dispatch.projectWorkflowId,
          projectTrackingId: dispatch.projectTrackingId,
          enquiryId: dispatch.enquiryId,
          siteLocation: so?.siteAddress || 'Client Site',
          status: 'Planned',
          remarks: dispatch.deliveryRemarks || 'Panel delivered. Ready for on-site installation & commissioning.'
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: `Dispatch status updated to "${dispatch.status}".`,
      dispatch
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 3A. Accountant uploads client final payment details + screenshot (saved to Cloudinary) -> Admin Clearance
 */
export const submitPaymentProofToAdmin = async (req, res, next) => {
  try {
    const { inspectionId } = req.params;
    const { amountCollected, paymentMode, referenceNumber, bankName, remarks } = req.body;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Payment screenshot is required before sending to Admin.'
      });
    }

    const inspection = await QualityInspection.findById(inspectionId);
    if (!inspection) {
      return res.status(404).json({ success: false, message: 'Quality inspection record not found.' });
    }

    const cloudRes = await uploadImageToCloudinary(req.file.path, req.file.filename);

    inspection.finalPaymentProof = {
      amountCollected: Number(amountCollected) || 0,
      paymentMode: paymentMode || 'RTGS',
      referenceNumber: referenceNumber || '',
      bankName: bankName || '',
      remarks: remarks || '',
      screenshotUrl: cloudRes.url,
      screenshotPublicId: cloudRes.publicId,
      screenshotStorage: cloudRes.storage,
      submittedAt: new Date(),
      submittedBy: req.user.name,
      adminStatus: 'Pending Admin Clearance',
      adminReviewedAt: null,
      adminReviewedBy: '',
      adminRemarks: ''
    };
    await inspection.save();

    return res.status(200).json({
      success: true,
      message: `Payment screenshot (${cloudRes.storage}) uploaded and sent to Admin for clearance.`,
      inspection
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 3B. Admin reviews & approves (or rejects) the Accountant's payment screenshot
 */
export const adminPaymentAction = async (req, res, next) => {
  try {
    const { inspectionId } = req.params;
    const { action, adminRemarks } = req.body;

    if (!['APPROVE', 'REJECT'].includes(action)) {
      return res.status(400).json({ success: false, message: "Action must be 'APPROVE' or 'REJECT'." });
    }

    const inspection = await QualityInspection.findById(inspectionId);
    if (!inspection) {
      return res.status(404).json({ success: false, message: 'Quality inspection record not found.' });
    }

    if (!inspection.finalPaymentProof?.screenshotUrl) {
      return res.status(400).json({ success: false, message: 'No payment screenshot uploaded by Accountant yet.' });
    }

    inspection.finalPaymentProof.adminStatus = action === 'APPROVE' ? 'Approved' : 'Rejected';
    inspection.finalPaymentProof.adminReviewedAt = new Date();
    inspection.finalPaymentProof.adminReviewedBy = req.user.name;
    inspection.finalPaymentProof.adminRemarks =
      adminRemarks || (action === 'APPROVE' ? 'Payment verified & approved by Admin.' : 'Rejected by Admin. Please re-verify payment.');
    await inspection.save();

    return res.status(200).json({
      success: true,
      message:
        action === 'APPROVE'
          ? 'Payment screenshot approved! Accountant can now prepare & send Delivery PDF.'
          : 'Payment proof rejected and returned to Accountant.',
      inspection
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 3C. Accountant confirms complete payment collected from client (after Admin approval),
 *     prepares/uploads Client Address + Product Detail PDF, and sends to 08. Dispatch & Delivery
 */
export const accountantClearAndDispatch = async (req, res, next) => {
  try {
    const { inspectionId } = req.params;
    const { accountantMessage } = req.body;

    const inspection = await QualityInspection.findById(inspectionId).populate({
      path: 'enquiryId',
      populate: { path: 'clientId' }
    });
    if (!inspection) {
      return res.status(404).json({ success: false, message: 'Quality inspection record not found.' });
    }

    if (inspection.finalPaymentProof?.adminStatus !== 'Approved') {
      return res.status(400).json({
        success: false,
        message: 'Admin must approve the uploaded payment screenshot before sending the Delivery PDF to Dispatch & Delivery.'
      });
    }

    const existing = await DeliveryDispatch.findOne({ qualityInspectionId: inspection._id });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: `Already cleared & dispatched to Delivery (${existing.dispatchNumber}).`
      });
    }

    const year = new Date().getFullYear();
    const prefix = `DEL-${year}-`;
    const lastDel = await DeliveryDispatch.findOne({ dispatchNumber: { $regex: `^${prefix}` } })
      .sort({ createdAt: -1 })
      .lean();
    let nextDelNum = 1;
    if (lastDel?.dispatchNumber) {
      const parsed = parseInt(lastDel.dispatchNumber.split('-')[2], 10);
      if (!Number.isNaN(parsed)) nextDelNum = parsed + 1;
    }
    const dispatchNumber = `${prefix}${String(nextDelNum).padStart(4, '0')}`;

    const enquiry = inspection.enquiryId || {};
    const client = enquiry.clientId || enquiry.clientSnapshot || {};
    const salesOrder = enquiry._id ? await SalesOrder.findOne({ enquiryId: enquiry._id }).lean() : null;
    const products = salesOrder?.products?.length ? salesOrder.products : enquiry.products || [];
    const projectTitle = enquiry.project?.projectName || enquiry.project?.title || salesOrder?.projectTitle || 'Switchgear Panel Project';
    const messageText =
      accountantMessage?.trim() ||
      'Complete payment collected & Admin verified. Proceed with packing and dispatch to client site.';

    let pdfUrl = '';
    let pdfName = '';
    if (req.file) {
      const cloudRes = await uploadImageToCloudinary(
        req.file.path,
        req.file.filename,
        'skypower_erp/delivery_pdfs'
      );
      pdfUrl = cloudRes.url;
      pdfName = req.file.originalname;
    } else {
      const pdfRes = await generateDeliveryDispatchPDF({
        dispatchNumber,
        projectTrackingId: inspection.projectTrackingId,
        qcNumber: inspection.qcNumber,
        orderNumber: salesOrder?.orderNumber || '',
        projectTitle,
        client,
        products,
        accountantMessage: messageText,
        accountantName: req.user.name
      });
      pdfUrl = pdfRes.relativeUrl;
      pdfName = pdfRes.fileName;
    }

    const dispatch = await DeliveryDispatch.create({
      dispatchNumber,
      qualityInspectionId: inspection._id,
      manufacturingJobId: inspection.manufacturingJobId,
      projectWorkflowId: inspection.projectWorkflowId,
      projectTrackingId: inspection.projectTrackingId,
      enquiryId: enquiry._id || inspection.enquiryId,
      qcReleaseMessage: inspection.releaseRemarks,
      releasedBy: inspection.releasedBy,
      releasedAt: inspection.releasedAt,
      accountantMessage: messageText,
      fullPaymentCollected: true,
      fullPaymentCollectedAt: new Date(),
      fullPaymentCollectedBy: req.user.name,
      deliveryPdfUrl: pdfUrl,
      deliveryPdfName: pdfName,
      status: 'Ready for Dispatch'
    });

    inspection.status = 'QC Passed & Released';
    inspection.accountantClearedAt = new Date();
    inspection.accountantClearedBy = req.user.name;
    await inspection.save();

    // Advance ProjectWorkflow to Stage 8 (DELIVERY)
    const wf = await ProjectWorkflow.findById(inspection.projectWorkflowId);
    if (wf) {
      const dept8 = await Department.findOne({ sequenceNumber: 8 });
      if (wf.currentDepartmentSequence <= 7) {
        wf.currentDepartmentSequence = 8;
        if (dept8) {
          wf.currentDepartmentId = dept8._id;
          wf.currentDepartmentCode = dept8.departmentCode;
        }
        wf.completionPercentage = Math.max(wf.completionPercentage || 0, 80);
        await wf.save();
      }
      await DepartmentApproval.findOneAndUpdate(
        { workflowId: wf._id, departmentSequence: 8 },
        { status: DEPARTMENT_APPROVAL_STATUSES.PENDING }
      );

      await WorkflowHistory.create({
        workflowId: wf._id,
        enquiryId: wf.enquiryId,
        projectTrackingId: wf.projectTrackingId,
        departmentCode: 'ACCOUNTANT',
        departmentName: 'Accounts & Finance',
        action: 'Dispatched for Delivery',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus: wf.overallStatus,
        newStatus: wf.overallStatus,
        remarks: `Full payment collected & Admin verified. Client Address & Product PDF (${pdfName}) sent to Dispatch & Delivery (${dispatchNumber}).`
      });
    }

    return res.status(201).json({
      success: true,
      message: `Delivery PDF (${pdfName}) sent to 08. Dispatch & Delivery (${dispatchNumber}).`,
      dispatch
    });
  } catch (err) {
    next(err);
  }
};
