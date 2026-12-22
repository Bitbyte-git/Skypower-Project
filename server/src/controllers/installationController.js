import { InstallationService } from '../models/InstallationService.js';
import { AfterSalesService } from '../models/AfterSalesService.js';
import { DeliveryDispatch } from '../models/DeliveryDispatch.js';
import { SalesOrder } from '../models/SalesOrder.js';
import { Enquiry } from '../models/Enquiry.js';
import { ProjectWorkflow } from '../models/ProjectWorkflow.js';
import { Department } from '../models/Department.js';
import { DepartmentApproval } from '../models/DepartmentApproval.js';
import { WorkflowHistory } from '../models/WorkflowHistory.js';
import { DEPARTMENT_APPROVAL_STATUSES, PROJECT_WORKFLOW_STATUSES, COMMERCIAL_STATUSES } from '../constants/statuses.js';
import { uploadImageToCloudinary } from '../services/cloudinaryService.js';

export const getInstallationJobs = async (req, res, next) => {
  try {
    // Auto-sync any Delivered dispatches that don't have an InstallationService job card yet
    const deliveredDispatches = await DeliveryDispatch.find({ status: 'Delivered' }).lean();
    for (const disp of deliveredDispatches) {
      const exists = await InstallationService.findOne({ deliveryDispatchId: disp._id }).select('_id').lean();
      if (!exists) {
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
        const so = disp.enquiryId ? await SalesOrder.findOne({ enquiryId: disp.enquiryId }).lean() : null;
        await InstallationService.create({
          serviceJobNumber: `${svcPrefix}${String(nextSvcNum).padStart(4, '0')}`,
          deliveryDispatchId: disp._id,
          projectWorkflowId: disp.projectWorkflowId,
          projectTrackingId: disp.projectTrackingId,
          enquiryId: disp.enquiryId,
          siteLocation: so?.siteAddress || 'Client Site',
          status: 'Planned',
          remarks: disp.deliveryRemarks || 'Panel delivered. Ready for on-site installation & commissioning.'
        });
      }
    }

    // Also auto-sync any Sales handover submitted directly to Installation & Service
    const salesHandoverWfs = await ProjectWorkflow.find({ 'salesInstallationHandover.sentAt': { $ne: null } });
    for (const wf of salesHandoverWfs) {
      const exists = await InstallationService.findOne({ projectWorkflowId: wf._id });
      if (!exists) {
        const count = await InstallationService.countDocuments();
        const year = new Date().getFullYear();
        const serviceJobNumber = `SVC-${year}-${String(count + 1).padStart(4, '0')}`;
        await InstallationService.create({
          serviceJobNumber,
          projectWorkflowId: wf._id,
          projectTrackingId: wf.projectTrackingId,
          enquiryId: wf.enquiryId,
          status: 'Planned',
          remarks: wf.salesInstallationHandover?.remarks || 'Handover PDF submitted by Sales Team for installation.'
        });
      }
    }

    const { status, search } = req.query;
    const baseFilter = {};

    const allJobsRaw = await InstallationService.find(baseFilter)
      .populate('deliveryDispatchId', 'dispatchNumber deliveredAt deliveryPdfUrl deliveryPdfName transporterName vehicleNumber lrDocketNumber')
      .populate('projectWorkflowId', 'projectTrackingId jobId currentDepartmentSequence currentDepartmentCode overallStatus drawingOADetails stockAuditDetails salesInstallationHandover installationDetails')
      .populate({
        path: 'enquiryId',
        select: 'ern jobId project products clientId clientSnapshot',
        populate: { path: 'clientId', select: 'companyName clientCode siteAddress billingAddress contactPerson mobile email gstNumber' }
      })
      .sort({ updatedAt: -1 })
      .lean();

    const searchQ = search && search.trim() ? search.trim().toLowerCase() : '';
    const allJobs = searchQ
      ? allJobsRaw.filter((j) =>
          (j.serviceJobNumber || '').toLowerCase().includes(searchQ) ||
          (j.projectTrackingId || '').toLowerCase().includes(searchQ) ||
          (j.projectWorkflowId?.jobId || '').toLowerCase().includes(searchQ) ||
          (j.enquiryId?.jobId || '').toLowerCase().includes(searchQ)
        )
      : allJobsRaw;

    const stats = {
      total: allJobs.length,
      planned: allJobs.filter((j) => j.status === 'Planned').length,
      inProgress: allJobs.filter((j) => j.status === 'In Progress').length,
      testing: allJobs.filter((j) => j.status === 'Testing').length,
      handoverCompleted: allJobs.filter((j) => j.status === 'Handover Completed' || j.status === 'Closed' || j.status === 'Under AMC').length
    };

    const jobs = status && status !== 'ALL'
      ? allJobs.filter((j) => j.status === status)
      : allJobs;

    // Attach SalesOrder summary for each job
    const enqIds = jobs.map((j) => j.enquiryId?._id).filter(Boolean);
    const salesOrders = enqIds.length
      ? await SalesOrder.find({ enquiryId: { $in: enqIds } })
          .select('enquiryId orderNumber customerPO.poNumber products.productName products.productDescription products.quantity products.unit products.voltageRating products.currentRating products.breakingCapacity')
          .lean()
      : [];
    const soMap = {};
    salesOrders.forEach((so) => {
      soMap[String(so.enquiryId)] = so;
    });
    jobs.forEach((j) => {
      j.salesOrder = j.enquiryId?._id ? soMap[String(j.enquiryId._id)] || null : null;
      j.stages = (j.stages || []).filter((s) => s.stageCode !== 'AFTER_SALES');
    });

    return res.status(200).json({ success: true, stats, jobs });
  } catch (err) {
    next(err);
  }
};

export const updateInstallationJob = async (req, res, next) => {
  try {
    const {
      serviceType,
      siteLocation,
      assignedTeam,
      scheduleDate,
      status,
      stageCode,
      stageStatus,
      stageRemarks,
      spareParts,
      amcSchedule,
      remarks,
      installationStatus,
      sendNoteToExecutionAdmin
    } = req.body;

    const job = await InstallationService.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Installation & Service job not found.' });
    }

    if (serviceType) job.serviceType = serviceType;
    if (siteLocation !== undefined) job.siteLocation = siteLocation;
    if (assignedTeam !== undefined) job.assignedTeam = assignedTeam;
    if (scheduleDate !== undefined) job.scheduleDate = scheduleDate || null;
    if (remarks !== undefined) job.remarks = remarks;
    if (Array.isArray(spareParts)) {
      job.spareParts = spareParts.map((sp) => ({
        itemName: sp.itemName,
        requiredQty: Number(sp.requiredQty) || 0,
        issuedQty: Number(sp.issuedQty) || 0,
        balanceQty: Math.max(0, (Number(sp.requiredQty) || 0) - (Number(sp.issuedQty) || 0))
      }));
    }
    if (amcSchedule) {
      job.amcSchedule = {
        ...(job.amcSchedule?.toObject ? job.amcSchedule.toObject() : job.amcSchedule || {}),
        ...amcSchedule
      };
    }

    if (stageCode) {
      const stage = job.stages.find((s) => s.stageCode === stageCode);
      if (stage) {
        if (stageStatus) {
          stage.status = stageStatus;
          if (stageStatus === 'Completed') {
            stage.completedAt = new Date();
            stage.completedBy = req.user.name;
          }
        }
        if (stageRemarks !== undefined) stage.remarks = stageRemarks;
      }
    }

    if (installationStatus) {
      if (installationStatus === 'Completed') {
        job.status = 'Handover Completed';
        job.handoverCompletedAt = job.handoverCompletedAt || new Date();
        job.handoverBy = job.handoverBy || req.user.name;
      } else if (installationStatus === 'Working') {
        job.status = 'In Progress';
      } else if (installationStatus === 'Started') {
        job.status = 'Planned';
      }
    } else if (status) {
      job.status = status;
      if (status === 'Handover Completed' || status === 'Closed') {
        job.handoverCompletedAt = job.handoverCompletedAt || new Date();
        job.handoverBy = job.handoverBy || req.user.name;
      }
    } else if (stageCode) {
      // Auto-derive status from stages if not explicitly passed
      if (job.stages.find((s) => s.stageCode === 'HANDOVER')?.status === 'Completed') {
        job.status = 'Handover Completed';
        job.handoverCompletedAt = job.handoverCompletedAt || new Date();
        job.handoverBy = job.handoverBy || req.user.name;
      } else if (job.stages.find((s) => s.stageCode === 'COMMISSIONING')?.status === 'In Progress') {
        job.status = 'Testing';
      } else if (job.stages.some((s) => s.status === 'In Progress' || s.status === 'Completed')) {
        job.status = 'In Progress';
      }
    }

    job.updatedByName = req.user.name;
    await job.save();

    // Always sync installationDetails to ProjectWorkflow so Execution Dept & Admin see every note/status
    const wf = job.projectWorkflowId ? await ProjectWorkflow.findById(job.projectWorkflowId) : null;
    if (wf && (installationStatus || sendNoteToExecutionAdmin || remarks !== undefined || status)) {
      const derivedInstStatus =
        installationStatus ||
        (['Handover Completed', 'Under AMC', 'Closed'].includes(job.status)
          ? 'Completed'
          : job.status === 'In Progress' || job.status === 'Testing'
          ? 'Working'
          : 'Started');

      wf.installationDetails = {
        status: derivedInstStatus,
        remarks: remarks !== undefined ? remarks : wf.installationDetails?.remarks || job.remarks || '',
        updatedAt: new Date(),
        updatedByName: req.user.name,
        completedAt:
          derivedInstStatus === 'Completed'
            ? wf.installationDetails?.completedAt || new Date()
            : wf.installationDetails?.completedAt || null
      };

      if (sendNoteToExecutionAdmin && !['Handover Completed', 'Under AMC', 'Closed'].includes(job.status)) {
        await wf.save();
        await WorkflowHistory.create({
          workflowId: wf._id,
          enquiryId: wf.enquiryId,
          projectTrackingId: wf.projectTrackingId,
          departmentCode: 'INSTALLATION',
          departmentName: 'Installation & Services',
          action: 'Installation Status Updated',
          actionBy: req.user._id,
          actionByName: req.user.name,
          actionByRole: req.user.role,
          previousStatus: wf.overallStatus,
          newStatus: wf.overallStatus,
          remarks: `${job.serviceJobNumber} [${derivedInstStatus}]: ${wf.installationDetails.remarks || 'Updated by Installation Team'}`
        });
      } else if (!['Handover Completed', 'Under AMC', 'Closed'].includes(job.status)) {
        await wf.save();
      }
    }

    // If Handover Completed or Under AMC or Closed -> mark ProjectWorkflow Stage 9/10 & SalesOrder completed (Project Ended)
    // and auto-create separate AfterSalesService (1+ Yr Warranty / AMC) record
    let afterSalesContract = null;
    if (['Handover Completed', 'Under AMC', 'Closed'].includes(job.status)) {
      if (wf) {
        const prevWfStatus = wf.overallStatus;
        const dept10 = await Department.findOne({ sequenceNumber: 10 });
        wf.currentDepartmentSequence = dept10 ? 10 : 9;
        if (dept10) {
          wf.currentDepartmentId = dept10._id;
          wf.currentDepartmentCode = dept10.departmentCode;
        }
        wf.overallStatus = PROJECT_WORKFLOW_STATUSES.COMPLETED;
        wf.completionPercentage = 100;
        wf.completedAt = wf.completedAt || new Date();
        await wf.save();

        await DepartmentApproval.updateMany(
          { workflowId: wf._id, status: { $ne: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED } },
          {
            status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
            reviewedBy: req.user._id,
            reviewedAt: new Date(),
            remarks: `${job.serviceJobNumber} completed by ${req.user.name}. Project Fully Completed.`
          }
        );

        if (prevWfStatus !== PROJECT_WORKFLOW_STATUSES.COMPLETED) {
          await WorkflowHistory.create({
            workflowId: wf._id,
            enquiryId: wf.enquiryId,
            projectTrackingId: wf.projectTrackingId,
            departmentCode: 'INSTALLATION',
            departmentName: 'Installation & Services',
            action: 'Installation Handover Completed',
            actionBy: req.user._id,
            actionByName: req.user.name,
            actionByRole: req.user.role,
            previousStatus: prevWfStatus,
            newStatus: PROJECT_WORKFLOW_STATUSES.COMPLETED,
            remarks: `${job.serviceJobNumber} customer handover completed. Project ended & moved to After-Sales Warranty/AMC.`
          });
        }
      }

      if (job.enquiryId) {
        await SalesOrder.findOneAndUpdate(
          { enquiryId: job.enquiryId },
          { status: 'Completed' }
        );
        await Enquiry.findByIdAndUpdate(job.enquiryId, {
          commercialStatus: COMMERCIAL_STATUSES.WON
        });
      }

      afterSalesContract = await ensureAfterSalesContract(job, req.user.name);
    }

    const jobObj = job.toObject();
    jobObj.stages = (jobObj.stages || []).filter((s) => s.stageCode !== 'AFTER_SALES');

    return res.status(200).json({
      success: true,
      message: ['Handover Completed', 'Closed'].includes(job.status)
        ? `Customer Handover completed! Project ended (100%) and After-Sales contract ${afterSalesContract?.serviceContractNumber || ''} created.`
        : `Service Job Card updated (${job.status}).`,
      job: jobObj,
      afterSalesContract
    });
  } catch (err) {
    next(err);
  }
};

export const uploadSitePhoto = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please select a site photo image.' });
    }
    const job = await InstallationService.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Installation & Service job not found.' });
    }

    const img = await uploadImageToCloudinary(
      req.file.path,
      req.file.filename,
      'skypower_erp/installation_photos'
    );

    job.sitePhotos.push({
      url: img.url,
      caption: req.body.caption || req.file.originalname,
      uploadedAt: new Date(),
      uploadedBy: req.user.name
    });
    job.updatedByName = req.user.name;
    await job.save();

    return res.status(200).json({
      success: true,
      message: 'Site photo uploaded.',
      job
    });
  } catch (err) {
    next(err);
  }
};

// Helper: Ensure a separate AfterSalesService (1+ Yr Warranty / AMC) record exists once handover is completed
async function ensureAfterSalesContract(job, userName = '') {
  const existing = await AfterSalesService.findOne({ installationJobId: job._id });
  if (existing) return existing;

  const year = new Date().getFullYear();
  const prefix = `AMC-${year}-`;
  const last = await AfterSalesService.findOne({ serviceContractNumber: { $regex: `^${prefix}` } })
    .sort({ createdAt: -1 })
    .lean();
  let nextNum = 1;
  if (last?.serviceContractNumber) {
    const parsed = parseInt(last.serviceContractNumber.split('-')[2], 10);
    if (!Number.isNaN(parsed)) nextNum = parsed + 1;
  }

  const startDate = job.handoverCompletedAt ? new Date(job.handoverCompletedAt) : new Date();
  const endDate = new Date(startDate.getTime() + 365 * 24 * 60 * 60 * 1000);

  return AfterSalesService.create({
    serviceContractNumber: `${prefix}${String(nextNum).padStart(4, '0')}`,
    installationJobId: job._id,
    projectWorkflowId: job.projectWorkflowId,
    projectTrackingId: job.projectTrackingId,
    enquiryId: job.enquiryId,
    siteLocation: job.siteLocation || 'Client Site',
    warrantyStartDate: startDate,
    warrantyEndDate: endDate,
    serviceStatus: job.amcSchedule?.isAmcActive ? 'Under AMC' : 'Active Warranty',
    amcSchedule: job.amcSchedule || {
      isAmcActive: false,
      visitType: 'PM',
      visitStatus: 'Scheduled',
      remarks: '1-Year Standard Warranty & Preventive Maintenance'
    },
    updatedByName: userName || job.updatedByName || ''
  });
}

// ---------------------------------------------------------------------------
// Separate After-Sales Service & Support (1+ Yr Warranty / AMC / Tickets)
// ---------------------------------------------------------------------------

export const getAfterSalesServices = async (req, res, next) => {
  try {
    // Auto-sync any handed-over InstallationService jobs into AfterSalesService
    const completedJobs = await InstallationService.find({
      status: { $in: ['Handover Completed', 'Under AMC', 'Closed'] }
    }).lean();

    for (const job of completedJobs) {
      await ensureAfterSalesContract(job, job.updatedByName);
    }

    const { status, search } = req.query;
    const filter = {};
    if (status && status !== 'ALL') filter.serviceStatus = status;

    const rawContracts = await AfterSalesService.find(filter)
      .populate('installationJobId', 'serviceJobNumber handoverCompletedAt handoverBy assignedTeam')
      .populate('projectWorkflowId', 'projectTrackingId jobId overallStatus completedAt')
      .populate({
        path: 'enquiryId',
        select: 'ern jobId project products clientId clientSnapshot',
        populate: { path: 'clientId', select: 'companyName clientCode siteAddress contactPerson mobile email' }
      })
      .sort({ updatedAt: -1 })
      .lean();

    const searchQ = search && search.trim() ? search.trim().toLowerCase() : '';
    const contracts = searchQ
      ? rawContracts.filter((c) =>
          (c.serviceContractNumber || '').toLowerCase().includes(searchQ) ||
          (c.projectTrackingId || '').toLowerCase().includes(searchQ) ||
          (c.projectWorkflowId?.jobId || '').toLowerCase().includes(searchQ) ||
          (c.enquiryId?.jobId || '').toLowerCase().includes(searchQ) ||
          (c.siteLocation || '').toLowerCase().includes(searchQ)
        )
      : rawContracts;

    // Attach non-priced SalesOrder product summary
    const enqIds = contracts.map((c) => c.enquiryId?._id).filter(Boolean);
    const salesOrders = enqIds.length
      ? await SalesOrder.find({ enquiryId: { $in: enqIds } })
          .select('enquiryId orderNumber customerPO.poNumber products.productName products.productDescription products.quantity products.unit products.voltageRating products.currentRating')
          .lean()
      : [];
    const soMap = {};
    salesOrders.forEach((so) => {
      soMap[String(so.enquiryId)] = so;
    });
    contracts.forEach((c) => {
      c.salesOrder = c.enquiryId?._id ? soMap[String(c.enquiryId._id)] || null : null;
    });

    const stats = {
      total: contracts.length,
      activeWarranty: contracts.filter((c) => c.serviceStatus === 'Active Warranty').length,
      underAmc: contracts.filter((c) => c.serviceStatus === 'Under AMC').length,
      expired: contracts.filter((c) => c.serviceStatus === 'Expired / Closed').length,
      openTickets: contracts.reduce(
        (sum, c) => sum + (c.serviceTickets || []).filter((t) => t.status !== 'Resolved').length,
        0
      ),
      totalSupportActivities: contracts.reduce(
        (sum, c) => sum + (c.totalSupportCount || c.supportLogs?.length || 0),
        0
      )
    };

    return res.status(200).json({ success: true, stats, contracts });
  } catch (err) {
    next(err);
  }
};

function appendSupportLog(contract, { supportType, workDone, outcome = '', technicianName = '', supportDate = null, user }) {
  const nextCount = Math.max(contract.totalSupportCount || 0, contract.supportLogs?.length || 0) + 1;
  contract.totalSupportCount = nextCount;
  contract.supportLogs.unshift({
    visitNumber: nextCount,
    supportType: supportType || 'On-Site Visit',
    workDone,
    outcome,
    technicianName: technicianName || user?.name || '',
    supportDate: supportDate ? new Date(supportDate) : new Date(),
    loggedBy: user?.name || '',
    loggedByRole: user?.role || ''
  });
}

export const addSupportLog = async (req, res, next) => {
  try {
    const { supportType, workDone, outcome, technicianName, supportDate } = req.body;
    if (!workDone || !workDone.trim()) {
      return res.status(400).json({ success: false, message: 'Please describe what work/support was done.' });
    }
    const contract = await AfterSalesService.findById(req.params.id);
    if (!contract) {
      return res.status(404).json({ success: false, message: 'After-Sales contract not found.' });
    }

    appendSupportLog(contract, {
      supportType: supportType || 'On-Site Visit',
      workDone: workDone.trim(),
      outcome: outcome?.trim() || '',
      technicianName: technicianName?.trim() || req.user.name,
      supportDate,
      user: req.user
    });
    contract.updatedByName = req.user.name;
    await contract.save();

    return res.status(201).json({
      success: true,
      message: `Support Activity #${contract.totalSupportCount} logged & visible to Admin.`,
      contract
    });
  } catch (err) {
    next(err);
  }
};

export const updateAfterSalesService = async (req, res, next) => {
  try {
    const { serviceStatus, warrantyStartDate, warrantyEndDate, siteLocation, amcSchedule } = req.body;
    const contract = await AfterSalesService.findById(req.params.id);
    if (!contract) {
      return res.status(404).json({ success: false, message: 'After-Sales contract not found.' });
    }

    if (serviceStatus) contract.serviceStatus = serviceStatus;
    if (warrantyStartDate) contract.warrantyStartDate = warrantyStartDate;
    if (warrantyEndDate) contract.warrantyEndDate = warrantyEndDate;
    if (siteLocation !== undefined) contract.siteLocation = siteLocation;
    if (amcSchedule) {
      contract.amcSchedule = {
        ...(contract.amcSchedule?.toObject ? contract.amcSchedule.toObject() : contract.amcSchedule || {}),
        ...amcSchedule
      };
    }

    appendSupportLog(contract, {
      supportType: 'AMC Review / Update',
      workDone: `Updated contract status (${contract.serviceStatus})${contract.amcSchedule?.nextVisitDate ? `, next visit ${new Date(contract.amcSchedule.nextVisitDate).toLocaleDateString()}` : ''}`,
      outcome: contract.amcSchedule?.visitStatus || '',
      user: req.user
    });
    contract.updatedByName = req.user.name;
    await contract.save();

    if (contract.installationJobId) {
      await InstallationService.findByIdAndUpdate(contract.installationJobId, {
        amcSchedule: contract.amcSchedule
      });
    }

    return res.status(200).json({
      success: true,
      message: `After-Sales contract ${contract.serviceContractNumber} updated.`,
      contract
    });
  } catch (err) {
    next(err);
  }
};

export const addServiceTicket = async (req, res, next) => {
  try {
    const { issueType, description, technicianName } = req.body;
    if (!description || !description.trim()) {
      return res.status(400).json({ success: false, message: 'Ticket description is required.' });
    }
    const contract = await AfterSalesService.findById(req.params.id);
    if (!contract) {
      return res.status(404).json({ success: false, message: 'After-Sales contract not found.' });
    }

    const year = new Date().getFullYear();
    const ticketNum = `TKT-${year}-${String((contract.serviceTickets?.length || 0) + 1).padStart(3, '0')}`;
    contract.serviceTickets.unshift({
      ticketNumber: ticketNum,
      issueType: issueType || 'Preventive Maintenance (PM)',
      description: description.trim(),
      technicianName: technicianName || 'Senthil Nathan (Site Team Lead)',
      reportedDate: new Date(),
      status: 'Open'
    });

    appendSupportLog(contract, {
      supportType: 'Ticket Update',
      workDone: `Logged ${ticketNum} (${issueType || 'PM'}): ${description.trim()}`,
      outcome: 'Ticket Open',
      technicianName: technicianName || req.user.name,
      user: req.user
    });
    contract.updatedByName = req.user.name;
    await contract.save();

    return res.status(201).json({
      success: true,
      message: `Service Ticket ${ticketNum} logged.`,
      contract
    });
  } catch (err) {
    next(err);
  }
};

export const resolveServiceTicket = async (req, res, next) => {
  try {
    const { status, resolutionNotes } = req.body;
    const contract = await AfterSalesService.findById(req.params.id);
    if (!contract) {
      return res.status(404).json({ success: false, message: 'After-Sales contract not found.' });
    }

    const ticket = contract.serviceTickets.id(req.params.ticketId);
    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Service ticket not found.' });
    }

    if (status) ticket.status = status;
    if (resolutionNotes !== undefined) ticket.resolutionNotes = resolutionNotes;
    if (status === 'Resolved') {
      ticket.resolvedAt = new Date();
      ticket.resolvedBy = req.user.name;
    }

    appendSupportLog(contract, {
      supportType: 'Ticket Update',
      workDone: `${ticket.ticketNumber} marked ${ticket.status}${resolutionNotes ? `: ${resolutionNotes}` : ''}`,
      outcome: ticket.status,
      technicianName: ticket.technicianName || req.user.name,
      user: req.user
    });
    contract.updatedByName = req.user.name;
    await contract.save();

    if (contract.installationJobId) {
      await InstallationService.findByIdAndUpdate(contract.installationJobId, {
        amcSchedule: contract.amcSchedule
      });
    }

    return res.status(200).json({
      success: true,
      message: `Ticket ${ticket.ticketNumber} updated (${ticket.status}).`,
      contract
    });
  } catch (err) {
    next(err);
  }
};
