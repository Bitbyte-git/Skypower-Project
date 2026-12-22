import { Client } from '../models/Client.js';
import { Enquiry } from '../models/Enquiry.js';
import { PurchaseOrder } from '../models/PurchaseOrder.js';
import { ProjectWorkflow } from '../models/ProjectWorkflow.js';
import { Department } from '../models/Department.js';
import { DepartmentApproval } from '../models/DepartmentApproval.js';
import { WorkflowHistory } from '../models/WorkflowHistory.js';
import { InventoryItem } from '../models/InventoryItem.js';
import { Quotation } from '../models/Quotation.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { generateNextClientID, generateNextERN, generateNextPOID, generateNextQuotationNumber } from '../services/counterService.js';
import { generateQuotationPDF } from '../services/pdfService.js';
import { logActivity } from '../services/auditService.js';
import { USER_ROLES } from '../constants/roles.js';
import { initializeProjectWorkflow, syncPendingEnquiries } from '../services/seedService.js';
import { APPROVAL_STATUSES, DEPARTMENT_APPROVAL_STATUSES, PROJECT_WORKFLOW_STATUSES, QUOTATION_STATUSES } from '../constants/statuses.js';
import { SalesOrder } from '../models/SalesOrder.js';
import { syncEngineeringProjectForOrder } from './engineeringController.js';
import { resolveProjectPriority } from '../constants/customerPriority.js';
import { uploadImageToCloudinary } from '../services/cloudinaryService.js';

/**
 * Step 1: Validate or Register Client
 * Generates SP-CL-YYYY-XXXX once for new client.
 * For existing client, returns existing Client ID without regeneration.
 */
export const registerOrSelectClient = async (req, res, next) => {
  try {
    const { isNewClient, clientId, name, clientName, companyName, customerType, contactPerson, mobile, email, siteAddress } = req.body;

    // Existing Client selection
    if (!isNewClient && clientId) {
      const existingClient = await Client.findOne({
        $or: [{ _id: clientId.match(/^[0-9a-fA-F]{24}$/) ? clientId : null }, { clientId: clientId.trim() }]
      });

      if (!existingClient) {
        return res.status(404).json({
          success: false,
          message: 'Selected client not found in system.'
        });
      }

      // Ensure client has a formatted clientId and apply any edits from Step 1 revisit
      let clientChanged = false;
      if (!existingClient.clientId) {
        existingClient.clientId = await generateNextClientID();
        clientChanged = true;
      }
      if (companyName && companyName.trim()) {
        const normalizedCompany = companyName.trim().toUpperCase();
        if (existingClient.companyName !== normalizedCompany) {
          existingClient.companyName = normalizedCompany;
          clientChanged = true;
        }
      }
      if (name !== undefined && name.trim()) {
        const trimmedName = name.trim();
        if (existingClient.name !== trimmedName || existingClient.clientName !== trimmedName) {
          existingClient.name = trimmedName;
          existingClient.clientName = trimmedName;
          clientChanged = true;
        }
      }
      if (customerType && customerType.trim() && existingClient.customerType !== customerType.trim()) {
        existingClient.customerType = customerType.trim();
        clientChanged = true;
      }
      if (contactPerson && contactPerson.trim() && existingClient.contactPerson !== contactPerson.trim()) {
        existingClient.contactPerson = contactPerson.trim();
        clientChanged = true;
      }
      if (mobile && /^[0-9]{10}$/.test(String(mobile).trim()) && existingClient.mobile !== String(mobile).trim()) {
        existingClient.mobile = String(mobile).trim();
        clientChanged = true;
      }
      if (email !== undefined && existingClient.email !== String(email || '').trim().toLowerCase()) {
        existingClient.email = String(email || '').trim().toLowerCase();
        clientChanged = true;
      }
      if (siteAddress !== undefined && existingClient.siteAddress !== String(siteAddress || '').trim()) {
        existingClient.siteAddress = String(siteAddress || '').trim();
        clientChanged = true;
      }
      const resolvedPriority = resolveProjectPriority(existingClient.customerType, existingClient.projectPriority);
      if (existingClient.projectPriority !== resolvedPriority) {
        existingClient.projectPriority = resolvedPriority;
        clientChanged = true;
      }
      if (clientChanged) {
        await existingClient.save();
      }

      return res.status(200).json({
        success: true,
        message: 'Existing client selected successfully.',
        client: existingClient
      });
    }

    // New Client Registration
    if (!companyName || !customerType || !contactPerson || !mobile) {
      return res.status(400).json({
        success: false,
        message: 'Company Name, Customer Type, Contact Person, and Contact Number are mandatory.'
      });
    }

    // Validate mobile (exactly 10 digits)
    if (!/^[0-9]{10}$/.test(String(mobile).trim())) {
      return res.status(400).json({
        success: false,
        message: 'Contact Number must be exactly 10 digits.'
      });
    }

    // Check duplicate by company name
    const duplicateCompany = await Client.findOne({
      companyName: { $regex: new RegExp(`^${companyName.trim()}$`, 'i') }
    });
    if (duplicateCompany) {
      return res.status(409).json({
        success: false,
        message: `Client with company name '${companyName.trim()}' already exists (Client ID: ${duplicateCompany.clientId || 'Registered'}). Please select from existing clients.`
      });
    }

    // Generate unique Client ID: SP-CL-YYYY-XXXX
    const newGeneratedClientId = await generateNextClientID();
    const resolvedName = (name || clientName || companyName || '').trim();

    const createdClient = await Client.create({
      clientId: newGeneratedClientId,
      name: resolvedName,
      clientName: resolvedName,
      companyName: companyName.trim().toUpperCase(),
      customerType: customerType.trim(),
      projectPriority: resolveProjectPriority(customerType),
      contactPerson: contactPerson.trim(),
      mobile: mobile.trim(),
      email: email ? email.trim().toLowerCase() : '',
      siteAddress: siteAddress ? siteAddress.trim() : '',
      clientLocation: siteAddress ? siteAddress.trim().slice(0, 100) : 'Tamil Nadu',
      createdBy: req.user._id
    });

    await logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      action: 'CLIENT_CREATED',
      entityType: 'Client',
      entityId: createdClient._id,
      details: { clientId: newGeneratedClientId, companyName: createdClient.companyName },
      req
    });

    return res.status(201).json({
      success: true,
      message: 'Client registered successfully.',
      client: createdClient
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Fast search for existing clients
 */
export const searchExistingClients = async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length === 0) {
      const recentClients = await Client.find({})
        .sort({ createdAt: -1 })
        .limit(10)
        .select('clientId name clientName companyName customerType projectPriority contactPerson mobile email siteAddress');
      return res.status(200).json({ success: true, clients: recentClients });
    }

    const searchRegex = new RegExp(q.trim(), 'i');
    const matched = await Client.find({
      $or: [
        { clientId: searchRegex },
        { name: searchRegex },
        { clientName: searchRegex },
        { companyName: searchRegex },
        { contactPerson: searchRegex },
        { mobile: searchRegex }
      ]
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .select('clientId name clientName companyName customerType projectPriority contactPerson mobile email siteAddress');

    return res.status(200).json({
      success: true,
      clients: matched
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Save / Update Multi-Step Enquiry Workflow Draft (Steps 1 to 4)
 */
export const saveWorkflowDraft = async (req, res, next) => {
  try {
    const { enquiryId, clientId, clientData, project, products, commercialPricing, step } = req.body;

    let client = null;
    if (clientId) {
      client = await Client.findById(clientId);
    } else if (clientData?.companyName) {
      client = await Client.findOne({ companyName: clientData.companyName });
    }

    if (!client && !enquiryId) {
      return res.status(400).json({
        success: false,
        message: 'Client must be registered or selected before creating enquiry draft.'
      });
    }

    // Ensure client has custom clientId
    if (client && !client.clientId) {
      client.clientId = await generateNextClientID();
      await client.save();
    }

    const clientCustomId = client?.clientId || clientData?.clientId || 'SP-CL-2026-0001';

    // Format products
    const formattedProducts = (products || []).map((p) => {
      const basicPrice = p.basicPrice !== undefined && !isNaN(Number(p.basicPrice)) ? Number(p.basicPrice) : 315000;
      const quantity = Math.max(1, Number(p.quantity) || 1);
      const totalBasicPrice = basicPrice * quantity;
      return {
        ...p,
        basicPrice,
        quantity,
        totalBasicPrice,
        totalProductValue: totalBasicPrice
      };
    });

    // If existing enquiry, update
    if (enquiryId) {
      const enquiry = await Enquiry.findById(enquiryId);
      if (!enquiry) {
        return res.status(404).json({ success: false, message: 'Enquiry draft not found.' });
      }

      const lockedStatuses = ['Pending Approval', 'Submitted for Approval', 'Submitted to Admin', 'Approved'];
      if (req.user.role !== USER_ROLES.ADMIN && lockedStatuses.includes(enquiry.approvalStatus)) {
        return res.status(403).json({
          success: false,
          message: `Enquiry is locked (${enquiry.approvalStatus}) after submission to Admin. Changes are only allowed if Admin returns it for correction.`
        });
      }

      if (project) enquiry.project = { ...enquiry.project, ...project };
      if (products && products.length > 0) enquiry.products = formattedProducts;
      if (commercialPricing) {
        enquiry.commercialPricing = { ...enquiry.commercialPricing, ...commercialPricing };
        enquiry.expectedProjectValue = commercialPricing.totalAmount || enquiry.expectedProjectValue || 0;
        if (commercialPricing.expectedDeliveryDate) {
          if (!enquiry.project) enquiry.project = {};
          enquiry.project.expectedDeliveryDate = commercialPricing.expectedDeliveryDate;
        }
        if (commercialPricing.deliveryTerms) {
          if (!enquiry.project) enquiry.project = {};
          enquiry.project.deliveryTerms = commercialPricing.deliveryTerms;
        }
      }
      if (clientCustomId) enquiry.clientCustomId = clientCustomId;

      // Update current revision snapshot
      if (enquiry.offeringRevisions && enquiry.offeringRevisions.length > 0) {
        const latestIdx = enquiry.offeringRevisions.length - 1;
        enquiry.offeringRevisions[latestIdx].productsSnapshot = enquiry.products;
        enquiry.offeringRevisions[latestIdx].pricingSnapshot = enquiry.commercialPricing;
        enquiry.offeringRevisions[latestIdx].totalAmount = enquiry.commercialPricing?.totalAmount || 0;
      }

      await enquiry.save();

      // Ensure 10-Dept ProjectWorkflow is initialized and synced
      try {
        await initializeProjectWorkflow(enquiry, req.user);
      } catch (eWf) {}

      return res.status(200).json({
        success: true,
        message: 'Enquiry workflow draft updated successfully.',
        enquiry
      });
    }

    // Create new enquiry
    const ern = await generateNextERN();
    const initialVersion = 'OFR-001';
    const initialTotalAmount = commercialPricing?.totalAmount || 613600;

    const newEnquiry = await Enquiry.create({
      ern,
      clientId: client._id,
      clientCustomId,
      customerType: client.customerType || 'Firm',
      projectPriority: resolveProjectPriority(client.customerType, client.projectPriority),
      offerDate: new Date(),
      expectedProjectValue: initialTotalAmount,
      project: {
        ...(project || {
          standardType: 'Standard',
          projectName: '11kV VCB Switchboard for Project',
          segment: 'Renewable',
          subSegment: 'Wind'
        }),
        expectedDeliveryDate: commercialPricing?.expectedDeliveryDate || project?.expectedDeliveryDate || new Date(Date.now() + 56 * 24 * 60 * 60 * 1000),
        deliveryTerms: commercialPricing?.deliveryTerms || 'Within 6 to 8 weeks from the date of technically & commercially clear Purchase Order and approved drawing.'
      },
      products: formattedProducts.length > 0 ? formattedProducts : [
        {
          productName: 'VCB Switchboard',
          kilovolt: '11 kV',
          ampere: '630 A',
          kiloampere: '26.3 kA',
          durationSec: 'For 3 Sec',
          usage: 'Indoor',
          ebMetering: 'Transformer Control',
          quantity: 1,
          basicPrice: 50000,
          totalBasicPrice: 50000,
          productDescription: '11kV, 630A, 26.3 kA, 3 Sec, Indoor VCB Switchboard (Transformer Control)'
        }
      ],
      commercialPricing: commercialPricing || {
        priceBasis: 'Ex-Works: Salem, Tamil Nadu',
        transportPrice: 20000,
        forBasis: 'Client Own Transport (Default)',
        subTotal: 50000,
        gstType: 'INTRA_STATE',
        cgstRate: 9,
        sgstRate: 9,
        igstRate: 18,
        cgstAmount: 4500,
        sgstAmount: 4500,
        igstAmount: 0,
        totalTaxAmount: 9000,
        totalAmount: 59000,
        amountInWords: 'Fifty Nine Thousand Rupees Only.'
      },
      assignedSalesEngineer: req.user._id,
      approvalStatus: 'Draft',
      currentOfferingVersion: initialVersion,
      offeringRevisions: [
        {
          versionId: initialVersion,
          versionNumber: 1,
          createdAt: new Date(),
          createdBy: req.user._id,
          totalAmount: initialTotalAmount,
          status: 'Draft',
          productsSnapshot: formattedProducts,
          pricingSnapshot: commercialPricing,
          changeSummary: 'Initial Offering Draft Created'
        }
      ]
    });

    // Auto-initialize 10-Dept ProjectWorkflow
    try {
      await initializeProjectWorkflow(newEnquiry, req.user);
    } catch (eWf) {}

    await logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      action: 'WORKFLOW_OFFERING_DRAFT_CREATED',
      entityType: 'Enquiry',
      entityId: newEnquiry._id,
      ern: newEnquiry.ern,
      details: { ern: newEnquiry.ern, clientCustomId, version: initialVersion },
      req
    });

    return res.status(201).json({
      success: true,
      message: `Enquiry workflow created with ERN: ${ern}`,
      enquiry: newEnquiry
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get Enquiry Workflow by ID with Client & Revisions
 */
export const getWorkflowEnquiry = async (req, res, next) => {
  try {
    const { id } = req.params;
    const enquiry = await Enquiry.findById(id).populate('clientId').populate('assignedSalesEngineer', 'name email role');

    if (!enquiry) {
      return res.status(404).json({ success: false, message: 'Enquiry not found.' });
    }

    const lockedStatuses = ['Pending Approval', 'Submitted for Approval', 'Submitted to Admin', 'Approved'];
    if (req.user.role !== USER_ROLES.ADMIN && lockedStatuses.includes(enquiry.approvalStatus)) {
      return res.status(403).json({
        success: false,
        message: `Enquiry is locked (${enquiry.approvalStatus}) after submission to Admin. Revisions are only allowed if Admin returns it for correction.`
      });
    }

    return res.status(200).json({
      success: true,
      enquiry
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Step 5: Create Offering Revision (OFR-002, OFR-003, etc.)
 * NEVER generates a new Client ID! Preserves previous versions.
 */
export const createOfferingRevision = async (req, res, next) => {
  try {
    const { enquiryId, changeSummary, revisedProducts, revisedPricing } = req.body;

    let enquiry = null;
    if (enquiryId) {
      try {
        enquiry = await Enquiry.findById(enquiryId);
      } catch (e) {
        enquiry = null;
      }
    }
    if (!enquiry) {
      enquiry = await Enquiry.findOne().sort({ createdAt: -1 });
    }
    if (!enquiry) {
      return res.status(404).json({ success: false, message: 'Enquiry not found.' });
    }

    const lockedStatuses = ['Pending Approval', 'Submitted for Approval', 'Submitted to Admin', 'Approved'];
    if (req.user.role !== USER_ROLES.ADMIN && lockedStatuses.includes(enquiry.approvalStatus)) {
      return res.status(403).json({
        success: false,
        message: `Enquiry is locked (${enquiry.approvalStatus}) after submission to Admin. Revisions are only allowed if Admin returns it for correction.`
      });
    }

    const currentRevisions = enquiry.offeringRevisions || [];
    const nextVerNumber = currentRevisions.length + 1;
    const nextVerId = `OFR-${String(nextVerNumber).padStart(3, '0')}`;

    // Mark previous current revision as superseded or preserved
    if (currentRevisions.length > 0) {
      const lastRev = currentRevisions[currentRevisions.length - 1];
      if (lastRev.status === 'Draft' || lastRev.status === 'Current') {
        lastRev.status = 'Superseded';
      }
    }

    // Apply updated products & pricing if provided
    if (revisedProducts && revisedProducts.length > 0) {
      enquiry.products = revisedProducts.map((p) => {
        const basicPrice = p.basicPrice !== undefined && !isNaN(Number(p.basicPrice)) ? Number(p.basicPrice) : 315000;
        const quantity = Math.max(1, Number(p.quantity) || 1);
        return {
          ...p,
          basicPrice,
          quantity,
          totalBasicPrice: basicPrice * quantity
        };
      });
    }

    if (revisedPricing) {
      enquiry.commercialPricing = {
        ...enquiry.commercialPricing,
        ...revisedPricing
      };
      if (revisedPricing.expectedDeliveryDate) {
        if (!enquiry.project) enquiry.project = {};
        enquiry.project.expectedDeliveryDate = revisedPricing.expectedDeliveryDate;
      }
      if (revisedPricing.deliveryTerms) {
        if (!enquiry.project) enquiry.project = {};
        enquiry.project.deliveryTerms = revisedPricing.deliveryTerms;
      }
    }

    const newRevisionRecord = {
      versionId: nextVerId,
      versionNumber: nextVerNumber,
      createdAt: new Date(),
      createdBy: req.user._id,
      totalAmount: enquiry.commercialPricing?.totalAmount || 0,
      status: 'Draft',
      productsSnapshot: enquiry.products,
      pricingSnapshot: enquiry.commercialPricing,
      changeSummary: changeSummary || `Revision ${nextVerId} created`
    };

    enquiry.offeringRevisions.push(newRevisionRecord);
    enquiry.currentOfferingVersion = nextVerId;
    enquiry.currentRevision = nextVerNumber;
    await enquiry.save();

    await logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      action: 'OFFERING_REVISION_CREATED',
      entityType: 'Enquiry',
      entityId: enquiry._id,
      ern: enquiry.ern,
      details: { versionId: nextVerId, clientCustomId: enquiry.clientCustomId },
      req
    });

    return res.status(201).json({
      success: true,
      message: `Offering revision ${nextVerId} created successfully.`,
      currentVersionId: nextVerId,
      revisions: enquiry.offeringRevisions,
      enquiry
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Step 5: Send / Re-Send Offering to Client
 */
export const sendOfferingToClient = async (req, res, next) => {
  try {
    const { enquiryId, versionId } = req.body;
    let enquiry = null;
    if (enquiryId) {
      try {
        enquiry = await Enquiry.findById(enquiryId);
      } catch (e) {
        enquiry = null;
      }
    }
    if (!enquiry) {
      enquiry = await Enquiry.findOne().sort({ createdAt: -1 });
    }
    if (!enquiry) {
      return res.status(404).json({ success: false, message: 'Enquiry not found.' });
    }

    const lockedStatuses = ['Pending Approval', 'Submitted for Approval', 'Submitted to Admin', 'Approved'];
    if (req.user.role !== USER_ROLES.ADMIN && lockedStatuses.includes(enquiry.approvalStatus)) {
      return res.status(403).json({
        success: false,
        message: `Enquiry is locked (${enquiry.approvalStatus}) after submission to Admin. Revisions are only allowed if Admin returns it for correction.`
      });
    }

    const targetVersion = versionId || enquiry.currentOfferingVersion;
    const rev = (enquiry.offeringRevisions || []).find((r) => r.versionId === targetVersion);
    if (rev) {
      rev.status = 'Sent';
    }

    enquiry.approvalStatus = 'Sent to Client';
    await enquiry.save();

    await logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      action: 'OFFERING_SENT_TO_CLIENT',
      entityType: 'Enquiry',
      entityId: enquiry._id,
      ern: enquiry.ern,
      details: { versionId: targetVersion, clientCustomId: enquiry.clientCustomId },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Offering ${targetVersion} marked as Sent to client.`,
      enquiry
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Helper to ensure a unique PurchaseOrder record exists for an approved enquiry.
 * Strictly respects Client ID privacy (strips name and address).
 */
export const createOrGetPOForEnquiry = async (enquiry, user = null, remarks = '') => {
  if (!enquiry) return null;

  // Check if PO already exists for this enquiry to prevent duplicates
  let existingPO = await PurchaseOrder.findOne({ enquiryId: enquiry._id });
  if (existingPO) {
    if (!existingPO.jobId && enquiry.jobId) {
      existingPO.jobId = enquiry.jobId;
      await existingPO.save();
    }
    return existingPO;
  }

  // Generate unique PO ID: PO-YYYY-XXXX (e.g. PO-2026-0089)
  const poId = await generateNextPOID();
  const clientCustomId = enquiry.clientCustomId || enquiry.clientId?.clientId || 'SP-CL-2026-0001';
  const projectId = enquiry.project?.projectId || `PRJ-${enquiry.ern ? enquiry.ern.replace(/^ERN-/, '') : '2026-0001'}`;
  const versionToFinalize = enquiry.currentOfferingVersion || 'OFR-001';

  // Map technical specifications snapshot for PO team
  const poProducts = (enquiry.products || []).map((p) => ({
    productName: p.productName || 'VCB Switchboard',
    kilovolt: p.kilovolt || '11 kV',
    ampere: p.ampere || '630 A',
    kiloampere: p.kiloampere || '26.3 kA',
    durationSec: p.durationSec || 'For 3 Sec',
    usage: p.usage || 'Indoor',
    ebMetering: p.ebMetering || 'Transformer Control',
    quantity: p.quantity || 1,
    productDescription: p.productDescription || `${p.kilovolt || '11 kV'}, ${p.ampere || '630 A'}, ${p.kiloampere || '26.3 kA'}, ${p.durationSec || 'For 3 Sec'}, ${p.usage || 'Indoor'} ${p.productName || 'Switchboard'} (${p.ebMetering || 'Transformer Control'})`,
    technicalSpecifications: p.technicalSpecifications || ''
  }));

  const finalApprovedAmount = enquiry.commercialPricing?.totalAmount || enquiry.expectedProjectValue || 0;
  const submittedBy = user?._id || enquiry.assignedSalesEngineer || '6aec628cce913c1739474f50';

  const po = await PurchaseOrder.create({
    poId,
    jobId: enquiry.jobId || '',
    enquiryId: enquiry._id,
    ern: enquiry.ern,
    clientId: clientCustomId, // Strictly Client ID only
    projectId,
    projectTitle: enquiry.project?.projectName || 'HT Switchgear Project',
    segment: enquiry.project?.segment || 'Renewable',
    subSegment: enquiry.project?.subSegment || 'Wind',
    offeringVersionId: versionToFinalize,
    products: poProducts,
    finalApprovedAmount,
    status: 'Submitted to PO Team',
    submittedBy,
    submittedAt: new Date(),
    timeline: [
      {
        status: 'Submitted to PO Team',
        notes: remarks || `Offering ${versionToFinalize} approved by Admin and handed over to PO Team.`,
        updatedBy: submittedBy,
        updatedAt: new Date()
      }
    ]
  });

  // Update enquiry record
  enquiry.approvalStatus = 'Approved';
  enquiry.poDetails = {
    poId: po.poId,
    poObjectId: po._id,
    submittedAt: po.submittedAt,
    submittedBy
  };

  const rev = (enquiry.offeringRevisions || []).find((r) => r.versionId === versionToFinalize);
  if (rev) {
    rev.status = 'Approved';
  }

  await enquiry.save();
  return po;
};

/**
 * Step 6: Finalize Approved Offering & Send to PO Team
 * Generates unique PO ID (PO-YYYY-XXXX).
 * Creates PurchaseOrder record using technical snapshot.
 */
export const finalizeAndSendToPO = async (req, res, next) => {
  try {
    const { enquiryId, offeringVersionId } = req.body;

    let enquiry = null;
    if (enquiryId) {
      try {
        enquiry = await Enquiry.findById(enquiryId).populate('clientId');
      } catch (e) {
        enquiry = null;
      }
    }
    if (!enquiry) {
      enquiry = await Enquiry.findOne().sort({ createdAt: -1 }).populate('clientId');
    }
    if (!enquiry) {
      return res.status(404).json({ success: false, message: 'Enquiry not found.' });
    }

    const lockedStatuses = ['Pending Approval', 'Submitted for Approval', 'Submitted to Admin', 'Approved'];
    if (req.user.role !== USER_ROLES.ADMIN && lockedStatuses.includes(enquiry.approvalStatus)) {
      return res.status(403).json({
        success: false,
        message: `Enquiry is locked (${enquiry.approvalStatus}) after submission to Admin. Revisions are only allowed if Admin returns it for correction.`
      });
    }

    // STRICT ISO CLEARANCE GATE: Only Admin-Approved projects can be handed over to PO Team
    if (enquiry.approvalStatus !== 'Approved') {
      return res.status(403).json({
        success: false,
        message: `Administrative Approval Required: Project ${enquiry.ern} is currently in '${enquiry.approvalStatus}' status. Executive Admin must approve this project before it can be handed over to the PO Team.`
      });
    }

    const versionToFinalize = offeringVersionId || enquiry.currentOfferingVersion;
    const po = await createOrGetPOForEnquiry(enquiry, req.user);

    await logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      action: 'OFFERING_FINALIZED_SENT_TO_PO',
      entityType: 'PurchaseOrder',
      entityId: po._id,
      ern: enquiry.ern,
      details: { poId: po.poId, clientId: po.clientId, versionId: versionToFinalize },
      req
    });

    return res.status(201).json({
      success: true,
      message: 'Offering Successfully Submitted to PO Team',
      poId: po.poId,
      clientId: po.clientId,
      offeringVersionId: versionToFinalize,
      submittedAt: po.submittedAt,
      po
    });
  } catch (err) {
    next(err);
  }
};

/**
 * PO Tracking List & Details
 * PO Team Restriction: Strips client personal information (companyName, contact, phone, email, address).
 */
export const getPOTrackingList = async (req, res, next) => {
  try {
    const isPOTeam = req.user.role === USER_ROLES.PO_TEAM;
    const { search, status, page = 1, limit = 50 } = req.query;

    // Auto-sync: Ensure every Admin-approved enquiry has a corresponding PurchaseOrder record
    try {
      const approvedEnqs = await Enquiry.find({ approvalStatus: 'Approved' }).populate('clientId');
      for (const enq of approvedEnqs) {
        const hasPO = await PurchaseOrder.findOne({ enquiryId: enq._id });
        if (!hasPO) {
          await createOrGetPOForEnquiry(enq, null, 'Auto-synced for PO execution');
        }
      }
    } catch (eSync) {
      console.error('[PO Tracking Sync] Error:', eSync.message);
    }

    const query = {};
    if (status) query.status = status;

    // PO Team can see Approved enquiries + Returned POs they sent back for correction
    if (isPOTeam) {
      const eligibleEnquiries = await Enquiry.find({
        approvalStatus: { $in: ['Approved', 'Returned for Correction'] }
      }).select('_id');
      const eligibleIds = eligibleEnquiries.map((e) => e._id);
      query.enquiryId = { $in: eligibleIds };
    }

    if (search) {
      query.$or = [
        { poId: { $regex: search, $options: 'i' } },
        { jobId: { $regex: search, $options: 'i' } },
        { clientId: { $regex: search, $options: 'i' } },
        { projectTitle: { $regex: search, $options: 'i' } }
      ];
    }

    const skip = (Number(page) - 1) * Number(limit);
    const total = await PurchaseOrder.countDocuments(query);
    const pos = await PurchaseOrder.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .populate('submittedBy', 'name');

    const poEnqIds = pos.map((p) => p.enquiryId).filter(Boolean);
    const [wfDocs, enqDocs, quotDocs] = await Promise.all([
      poEnqIds.length > 0
        ? ProjectWorkflow.find({ enquiryId: { $in: poEnqIds } })
            .select('enquiryId jobId projectTrackingId executionDetails drawingOADetails')
            .lean()
        : [],
      poEnqIds.length > 0
        ? Enquiry.find({ _id: { $in: poEnqIds } })
            .select('products commercialPricing expectedProjectValue offeringRevisions')
            .lean()
        : [],
      poEnqIds.length > 0
        ? Quotation.find({ enquiryId: { $in: poEnqIds } })
            .sort({ createdAt: -1 })
            .select('enquiryId formattedQuotationNumber productPricing subTotal finalQuotationValue')
            .lean()
        : []
    ]);
    const wfByEnqId = new Map(wfDocs.map((w) => [String(w.enquiryId), w]));
    const enqById = new Map(enqDocs.map((e) => [String(e._id), e]));
    const quotByEnqId = new Map();
    quotDocs.forEach((q) => {
      if (!quotByEnqId.has(String(q.enquiryId))) {
        quotByEnqId.set(String(q.enquiryId), q);
      }
    });

    // If PO Team, return Job ID + Project details + Product Prices (no client personal details)
    const safePOs = pos.map((po) => {
      const wf = po.enquiryId ? wfByEnqId.get(String(po.enquiryId)) : null;
      const enq = po.enquiryId ? enqById.get(String(po.enquiryId)) : null;
      const latestQuot = po.enquiryId ? quotByEnqId.get(String(po.enquiryId)) : null;
      const latestRev = enq?.offeringRevisions?.length
        ? enq.offeringRevisions[enq.offeringRevisions.length - 1]
        : null;

      const totalQty = (po.products || []).reduce((s, p) => s + (Number(p.quantity) || 1), 0) || 1;
      const fallbackEnqTotal = Number(
        latestQuot?.subTotal ||
        enq?.commercialPricing?.subTotal ||
        enq?.commercialPricing?.totalAmount ||
        enq?.expectedProjectValue ||
        po.finalApprovedAmount ||
        0
      );

      const productsWithPrices = (po.products || []).map((prod, idx) => {
        const plain = prod.toObject ? prod.toObject() : { ...prod };
        const enqProd = enq?.products?.[idx];
        const revProd = latestRev?.products?.[idx];
        const quotProd = latestQuot?.productPricing?.[idx];
        const verifiedProd = po.poVerifiedItems?.[idx];

        const salesUnitPrice = Number(
          quotProd?.unitPrice ||
          enqProd?.basicPrice ||
          enqProd?.estimatedUnitValue ||
          revProd?.basicPrice ||
          (fallbackEnqTotal > 0 ? Math.round(fallbackEnqTotal / totalQty) : 0)
        );
        const unitPrice = Number(verifiedProd?.currentInventoryPrice > 0 ? verifiedProd.currentInventoryPrice : salesUnitPrice);
        const qty = Number(plain.quantity || 1);
        return {
          ...plain,
          approxUnitPrice: salesUnitPrice,
          unitPrice,
          lineTotal: qty * unitPrice
        };
      });

      const computedProductsSum = productsWithPrices.reduce((s, p) => s + (Number(p.lineTotal) || 0), 0);
      const resolvedApprovedAmount = Number(
        po.finalApprovedAmount ||
        latestQuot?.finalQuotationValue ||
        enq?.commercialPricing?.totalAmount ||
        enq?.expectedProjectValue ||
        computedProductsSum ||
        0
      );

      const base = {
        _id: po._id,
        poId: po.poId,
        enquiryId: po.enquiryId,
        jobId: wf?.jobId || po.jobId || '',
        projectTrackingId: wf?.projectTrackingId || '',
        projectId: po.projectId,
        projectTitle: po.projectTitle,
        segment: po.segment,
        subSegment: po.subSegment,
        products: productsWithPrices,
        finalApprovedAmount: resolvedApprovedAmount,
        poPricingStatus: po.poPricingStatus || 'Not Checked',
        poVerifiedItems: po.poVerifiedItems || [],
        poVerifiedSubTotal: po.poVerifiedSubTotal || 0,
        poVerifiedGstAmount: po.poVerifiedGstAmount || 0,
        poVerifiedTotalAmount: po.poVerifiedTotalAmount || 0,
        poPriceRemarks: po.poPriceRemarks || '',
        poPriceSentToAdminByName: po.poPriceSentToAdminByName || '',
        adminQuotationNumber: po.adminQuotationNumber || latestQuot?.formattedQuotationNumber || '',
        adminQuotationAmount: po.adminQuotationAmount || latestQuot?.finalQuotationValue || 0,
        status: po.status,
        submittedAt: po.submittedAt,
        timeline: po.timeline,
        sentToPOAfterDrawingAt: wf?.executionDetails?.sentToPOAfterDrawingAt || null,
        sentToPOAfterDrawingByName: wf?.executionDetails?.sentToPOAfterDrawingByName || '',
        executionChecklist: wf?.executionDetails?.poChecklist || null,
        drawingPdfUrl: wf?.drawingOADetails?.drawingPdfUrl || '',
        drawingPdfName: wf?.drawingOADetails?.drawingPdfName || '',
        customerAcceptanceNotes: wf?.drawingOADetails?.customerAcceptanceNotes || '',
        materialListPdfUrl: wf?.executionDetails?.materialListPdfUrl || '',
        materialListPdfName: wf?.executionDetails?.materialListPdfName || '',
        materialListSentToExecutionAt: wf?.executionDetails?.materialListSentToExecutionAt || null,
        materialListSentToExecutionByName: wf?.executionDetails?.materialListSentToExecutionByName || '',
        materialListRemarks: wf?.executionDetails?.materialListRemarks || ''
      };

      // Sales & Admin can also see clientId, offeringVersionId, and ERN
      if (!isPOTeam) {
        base.clientId = po.clientId;
        base.offeringVersionId = po.offeringVersionId;
        base.ern = po.ern;
      }

      return base;
    });

    return res.status(200).json({
      success: true,
      total,
      pos: safePOs
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Update PO Execution Status (PO Team or Admin)
 */
export const updatePOStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;

    const po = await PurchaseOrder.findById(id);
    if (!po) {
      return res.status(404).json({ success: false, message: 'Purchase Order not found.' });
    }

    if (
      ['Completed', 'Engineering Cleared', 'Production Handover', 'Rejected'].includes(status) &&
      ['Sent to Admin', 'Quotation Generated', 'Client Approved - Pending Admin'].includes(po.poPricingStatus)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Approval Frozen: Price change / Client quotation approval is pending Admin & Client confirmation. Wait until Admin forwards it back to PO Team.'
      });
    }

    po.status = status || po.status;
    po.timeline.push({
      status: po.status,
      notes: notes || `Status updated to ${po.status}`,
      updatedBy: req.user._id,
      updatedAt: new Date()
    });

    await po.save();

    let advancedWorkflow = null;
    // When PO is Completed, forward to Execution Department (before Advance Payment)
    if (po.status === 'Completed') {
      const workflow = await ProjectWorkflow.findOne({ enquiryId: po.enquiryId });
      if (workflow) {
        if (workflow.currentDepartmentSequence <= 2) {
          await DepartmentApproval.findOneAndUpdate(
            { workflowId: workflow._id, departmentSequence: 2 },
            {
              status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
              reviewedBy: req.user._id,
              reviewedAt: new Date(),
              remarks: notes || 'PO technical execution completed. Forwarded to Execution Department.'
            }
          );

          workflow.currentDepartmentCode = 'EXECUTION';
          workflow.overallStatus = PROJECT_WORKFLOW_STATUSES.UNDER_DEPARTMENT_REVIEW;
          workflow.completionPercentage = 25;
          workflow.executionDetails = {
            ...(workflow.executionDetails?.toObject ? workflow.executionDetails.toObject() : workflow.executionDetails || {}),
            status: 'Pending Execution',
            assignedAt: new Date(),
            assignedByName: req.user.name,
            remarks: notes || 'Approved by PO Team and forwarded to Execution Department.'
          };
          await workflow.save();

          await WorkflowHistory.create({
            workflowId: workflow._id,
            enquiryId: workflow.enquiryId,
            projectTrackingId: workflow.projectTrackingId,
            departmentCode: 'PO_TEAM',
            departmentName: 'PO Team',
            action: 'Accepted',
            actionBy: req.user._id,
            actionByName: req.user.name,
            actionByRole: req.user.role,
            previousStatus: PROJECT_WORKFLOW_STATUSES.PENDING_PO_APPROVAL,
            newStatus: PROJECT_WORKFLOW_STATUSES.UNDER_DEPARTMENT_REVIEW,
            remarks: notes || 'PO completed. Project forwarded to Stage 3: Advance Payment.'
          });

          advancedWorkflow = workflow;

          // Auto-sync Engineering Project as soon as PO is cleared (Stage 3+)
          try {
            const order = await SalesOrder.findOne({ enquiryId: po.enquiryId }).populate('clientId enquiryId');
            if (order && !['Cancelled', 'On Hold'].includes(order.status)) {
              await syncEngineeringProjectForOrder(order, req.user);
            }
          } catch (syncErr) {
            console.error('Error auto-syncing engineering project after PO completion:', syncErr);
          }
        }
      }
    } else if (po.status === 'Rejected') {
      const workflow = await ProjectWorkflow.findOne({ enquiryId: po.enquiryId });
      if (workflow) {
        await DepartmentApproval.findOneAndUpdate(
          { workflowId: workflow._id, departmentSequence: 2 },
          {
            status: DEPARTMENT_APPROVAL_STATUSES.REJECTED,
            reviewedBy: req.user._id,
            reviewedAt: new Date(),
            remarks: notes || 'Purchase Order rejected during technical review.'
          }
        );
        workflow.overallStatus = PROJECT_WORKFLOW_STATUSES.RETURNED_FOR_CORRECTION;
        workflow.lastRejectedDepartmentCode = 'PO_TEAM';
        workflow.rejectionReason = 'PO Technical Review Returned';
        workflow.rejectionRemarks = notes || 'PO technical review rejected';
        await workflow.save();

        await WorkflowHistory.create({
          workflowId: workflow._id,
          enquiryId: workflow.enquiryId,
          projectTrackingId: workflow.projectTrackingId,
          departmentCode: 'PO_TEAM',
          departmentName: 'PO Team',
          action: 'Returned',
          actionBy: req.user._id,
          actionByName: req.user.name,
          actionByRole: req.user.role,
          previousStatus: PROJECT_WORKFLOW_STATUSES.PENDING_PO_APPROVAL,
          newStatus: PROJECT_WORKFLOW_STATUSES.RETURNED_FOR_CORRECTION,
          remarks: notes || 'Returned by PO Team during technical review.'
        });
        advancedWorkflow = workflow;
      }
      if (po.enquiryId) {
        await Enquiry.findByIdAndUpdate(po.enquiryId, {
          approvalStatus: APPROVAL_STATUSES.RETURNED_FOR_CORRECTION,
          enquiryRemarks: notes || 'Returned by PO Team during technical review.'
        });
        await SalesOrder.findOneAndUpdate(
          { enquiryId: po.enquiryId },
          { status: 'On Hold' }
        );
      }
    }

    await logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      action: 'PO_STATUS_UPDATED',
      entityType: 'PurchaseOrder',
      entityId: po._id,
      details: { poId: po.poId, newStatus: po.status, advancedToStage: po.status === 'Completed' ? 3 : null },
      req
    });

    return res.status(200).json({
      success: true,
      message: po.status === 'Completed'
        ? `Purchase Order ${po.poId} completed! Project successfully advanced to Stage 3: Advance Payment.`
        : `Purchase Order ${po.poId} status updated to '${po.status}'.`,
      po,
      advancedWorkflow,
      nextStage: po.status === 'Completed' ? { sequence: 3, name: 'Advance Payment', code: 'ACCOUNTANT' } : null
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Submit Workflow Enquiry for Admin Approval
 */
export const submitWorkflowForApproval = async (req, res, next) => {
  try {
    const { enquiryId } = req.body;
    const enquiry = await Enquiry.findById(enquiryId);
    if (!enquiry) {
      return res.status(404).json({ success: false, message: 'Enquiry not found.' });
    }

    const lockedStatuses = ['Pending Approval', 'Submitted for Approval', 'Submitted to Admin', 'Approved'];
    if (req.user.role !== USER_ROLES.ADMIN && lockedStatuses.includes(enquiry.approvalStatus)) {
      return res.status(403).json({
        success: false,
        message: `Enquiry is locked (${enquiry.approvalStatus}) after submission to Admin. Revisions are only allowed if Admin returns it for correction.`
      });
    }

    const prev = enquiry.approvalStatus;
    enquiry.approvalStatus = APPROVAL_STATUSES.PENDING_APPROVAL;
    if (!enquiry.expectedProjectValue && enquiry.commercialPricing?.totalAmount) {
      enquiry.expectedProjectValue = enquiry.commercialPricing.totalAmount;
    }
    await enquiry.save();

    try {
      await initializeProjectWorkflow(enquiry, req.user);
    } catch (e) {}

    await logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      action: prev === APPROVAL_STATUSES.RETURNED_FOR_CORRECTION ? 'ENQUIRY_RESUBMITTED' : 'ENQUIRY_SUBMITTED',
      entityType: 'Enquiry',
      entityId: enquiry._id,
      ern: enquiry.ern,
      details: { previousStatus: prev, newStatus: APPROVAL_STATUSES.PENDING_APPROVAL },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Project ${enquiry.ern} successfully submitted for Executive Admin Approval.`,
      enquiry
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Approve Workflow Enquiry directly as Admin
 */
export const approveWorkflowAsAdmin = async (req, res, next) => {
  try {
    if (req.user.role !== USER_ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'Access denied: Executive Admin clearance required.' });
    }

    const { enquiryId, remarks } = req.body;
    const enquiry = await Enquiry.findById(enquiryId).populate('clientId');
    if (!enquiry) {
      return res.status(404).json({ success: false, message: 'Enquiry not found.' });
    }

    const lockedStatuses = ['Pending Approval', 'Submitted for Approval', 'Submitted to Admin', 'Approved'];
    if (req.user.role !== USER_ROLES.ADMIN && lockedStatuses.includes(enquiry.approvalStatus)) {
      return res.status(403).json({
        success: false,
        message: `Enquiry is locked (${enquiry.approvalStatus}) after submission to Admin. Revisions are only allowed if Admin returns it for correction.`
      });
    }

    const prev = enquiry.approvalStatus;
    enquiry.approvalStatus = APPROVAL_STATUSES.APPROVED;
    await enquiry.save();

    // Advance 10-Dept Workflow to PO_TEAM
    try {
      let wf = await ProjectWorkflow.findOne({ enquiryId: enquiry._id });
      if (!wf) wf = await initializeProjectWorkflow(enquiry, req.user);
      if (wf) {
        await DepartmentApproval.findOneAndUpdate(
          { workflowId: wf._id, departmentSequence: 1 },
          {
            status: DEPARTMENT_APPROVAL_STATUSES.ACCEPTED,
            actionAt: new Date(),
            actionBy: req.user._id,
            actionByName: req.user.name,
            actionByRole: req.user.role,
            remarks: remarks || 'Approved by Executive Admin'
          }
        );
        await DepartmentApproval.findOneAndUpdate(
          { workflowId: wf._id, departmentSequence: 2 },
          { status: DEPARTMENT_APPROVAL_STATUSES.PENDING }
        );
        wf.currentDepartmentSequence = 2;
        wf.currentDepartmentCode = 'PO_TEAM';
        wf.overallStatus = PROJECT_WORKFLOW_STATUSES.PENDING_PO_APPROVAL;
        await wf.save();
      }

      // Generate or sync PurchaseOrder record for PO Team
      await createOrGetPOForEnquiry(enquiry, req.user, remarks);
    } catch (e) {
      console.error('Error auto-creating PO on Admin approve in workflowController:', e);
    }

    await logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      action: 'ENQUIRY_APPROVED',
      entityType: 'Enquiry',
      entityId: enquiry._id,
      ern: enquiry.ern,
      details: { previousStatus: prev, newStatus: APPROVAL_STATUSES.APPROVED, remarks },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Project ${enquiry.ern} successfully approved by Executive Admin. Cleared for PO Team handover.`,
      enquiry
    });
  } catch (err) {
    next(err);
  }
};

export const uploadPOMaterialListPdf = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please select a Material List PDF file to upload.' });
    }

    const po = await PurchaseOrder.findById(id);
    if (!po) {
      return res.status(404).json({ success: false, message: 'Purchase Order not found.' });
    }

    const wf = await ProjectWorkflow.findOne({ enquiryId: po.enquiryId });
    if (!wf) {
      return res.status(404).json({ success: false, message: 'Linked Project Workflow not found.' });
    }

    if (req.user.role !== USER_ROLES.ADMIN && wf.executionDetails?.materialListSentToExecutionAt) {
      return res.status(403).json({
        success: false,
        message: 'Material List PDF is locked because it has already been sent to Execution Department.'
      });
    }

    const cloudRes = await uploadImageToCloudinary(
      req.file.path,
      req.file.filename,
      'skypower_erp/material_lists',
      req.file.mimetype
    );

    wf.executionDetails = {
      ...(wf.executionDetails?.toObject ? wf.executionDetails.toObject() : wf.executionDetails || {}),
      materialListPdfUrl: cloudRes.url,
      materialListPdfName: req.file.originalname,
      materialListUploadedAt: new Date(),
      materialListUploadedByName: req.user.name
    };
    await wf.save();

    return res.status(200).json({
      success: true,
      message: 'Material List PDF uploaded as draft. Click "Send Material List to Execution Dept" when ready.',
      materialListPdfUrl: cloudRes.url,
      materialListPdfName: req.file.originalname
    });
  } catch (err) {
    next(err);
  }
};

export const sendPOMaterialListToExecution = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { remarks } = req.body;

    const po = await PurchaseOrder.findById(id);
    if (!po) {
      return res.status(404).json({ success: false, message: 'Purchase Order not found.' });
    }

    const wf = await ProjectWorkflow.findOne({ enquiryId: po.enquiryId });
    if (!wf) {
      return res.status(404).json({ success: false, message: 'Linked Project Workflow not found.' });
    }

    if (!wf.executionDetails?.materialListPdfUrl) {
      return res.status(400).json({ success: false, message: 'Please upload a Material List PDF before sending.' });
    }

    const note = (remarks || '').trim() || `Material List PDF (${wf.executionDetails.materialListPdfName || 'MaterialList.pdf'}) sent to Execution Department.`;

    wf.executionDetails = {
      ...(wf.executionDetails?.toObject ? wf.executionDetails.toObject() : wf.executionDetails || {}),
      materialListSentToExecutionAt: new Date(),
      materialListSentToExecutionByName: req.user.name,
      materialListRemarks: note
    };
    await wf.save();

    await WorkflowHistory.create({
      workflowId: wf._id,
      enquiryId: wf.enquiryId,
      projectTrackingId: wf.projectTrackingId,
      departmentCode: 'PO_TEAM',
      departmentName: 'Purchase Order (PO) Team',
      action: 'Material List PDF Sent to Execution',
      actionBy: req.user._id,
      actionByName: req.user.name,
      actionByRole: req.user.role,
      previousStatus: wf.overallStatus,
      newStatus: wf.overallStatus,
      remarks: note
    });

    return res.status(200).json({
      success: true,
      message: 'Material List PDF sent to Execution Department!',
      workflow: wf
    });
  } catch (err) {
    next(err);
  }
};

/**
 * PO Team: Check Today's Live Inventory Prices for a PO's products
 */
export const checkPOInventoryPrices = async (req, res, next) => {
  try {
    const { id } = req.params;
    const po = await PurchaseOrder.findById(id);
    if (!po) {
      return res.status(404).json({ success: false, message: 'Purchase Order not found.' });
    }

    const [enquiry, latestQuot, inventoryItems] = await Promise.all([
      Enquiry.findById(po.enquiryId),
      Quotation.findOne({ enquiryId: po.enquiryId }).sort({ createdAt: -1 }),
      InventoryItem.find({}).select('itemCode itemName category specification unitCost currentStock uom').sort({ itemCode: 1 })
    ]);

    const matchInventoryItem = (prod) => {
      const pName = (prod.productName || '').toLowerCase();
      const kv = (prod.kilovolt || '').toLowerCase().replace(/\s+/g, '');
      const amp = (prod.ampere || '').toLowerCase().replace(/\s+/g, '');
      const ka = (prod.kiloampere || '').toLowerCase().replace(/\s+/g, '');
      const usage = (prod.usage || '').toLowerCase();

      let best = null;
      let bestScore = 0;

      for (const inv of inventoryItems) {
        const hay = `${inv.itemName || ''} ${inv.specification || ''} ${inv.category || ''}`.toLowerCase();
        const hayNoSpace = hay.replace(/\s+/g, '');
        let score = 0;

        if (pName && hay.includes(pName.split(' ')[0])) score += 2;
        if (kv && hayNoSpace.includes(kv)) score += 3;
        if (amp && hayNoSpace.includes(amp)) score += 2;
        if (ka && hayNoSpace.includes(ka)) score += 1;
        if (usage && hay.includes(usage)) score += 2;

        if (score > bestScore) {
          bestScore = score;
          best = inv;
        }
      }
      return bestScore >= 3 ? best : null;
    };

    const latestRev = enquiry?.offeringRevisions?.length
      ? enquiry.offeringRevisions[enquiry.offeringRevisions.length - 1]
      : null;
    const totalQty = (po.products || []).reduce((s, p) => s + (Number(p.quantity) || 1), 0) || 1;
    const fallbackTotal = Number(
      latestQuot?.subTotal ||
      enquiry?.commercialPricing?.subTotal ||
      enquiry?.commercialPricing?.totalAmount ||
      enquiry?.expectedProjectValue ||
      po.finalApprovedAmount ||
      0
    );

    const existingVerified = po.poVerifiedItems || [];
    const items = (po.products || []).map((prod, idx) => {
      const enqProd = enquiry?.products?.[idx];
      const revProd = latestRev?.products?.[idx];
      const quotProd = latestQuot?.productPricing?.[idx];
      const approxUnitPrice = Number(
        quotProd?.unitPrice ||
        enqProd?.basicPrice ||
        enqProd?.estimatedUnitValue ||
        revProd?.basicPrice ||
        (fallbackTotal > 0 ? Math.round(fallbackTotal / totalQty) : 0)
      );
      const matched = matchInventoryItem(prod);
      const prev = existingVerified[idx];
      const currentInventoryPrice = matched
        ? Number(matched.unitCost || 0)
        : Number(prev?.currentInventoryPrice ?? approxUnitPrice);
      const qty = Number(prod.quantity || 1);

      return {
        productName: prod.productName || 'VCB Switchboard',
        kilovolt: prod.kilovolt || '11 kV',
        ampere: prod.ampere || '630 A',
        kiloampere: prod.kiloampere || '26.3 kA',
        quantity: qty,
        approxUnitPrice,
        inventoryItemCode: matched?.itemCode || prev?.inventoryItemCode || '',
        inventoryItemName: matched?.itemName || prev?.inventoryItemName || '',
        currentStock: matched?.currentStock ?? null,
        currentInventoryPrice,
        lineTotal: qty * currentInventoryPrice,
        remarks: prev?.remarks || ''
      };
    });

    return res.status(200).json({
      success: true,
      poId: po.poId,
      ern: po.ern,
      jobId: po.jobId || enquiry?.jobId || '',
      salesApproxTotal: po.finalApprovedAmount || latestQuot?.finalQuotationValue || enquiry?.commercialPricing?.totalAmount || enquiry?.expectedProjectValue || 0,
      items,
      inventoryCatalog: inventoryItems
    });
  } catch (err) {
    next(err);
  }
};

/**
 * PO Team: Send Today's Checked Current Inventory Price to Admin
 */
export const sendPOCurrentPriceToAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { items = [], remarks = '', gstPercent = 18 } = req.body;

    const po = await PurchaseOrder.findById(id);
    if (!po) {
      return res.status(404).json({ success: false, message: 'Purchase Order not found.' });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'At least one verified product price item is required.' });
    }

    let subTotal = 0;
    const verifiedItems = items.map((it) => {
      const qty = Math.max(1, Number(it.quantity) || 1);
      const currentPrice = Math.max(0, Number(it.currentInventoryPrice) || 0);
      const lineTotal = qty * currentPrice;
      subTotal += lineTotal;
      return {
        productName: it.productName || 'VCB Switchboard',
        kilovolt: it.kilovolt || '',
        ampere: it.ampere || '',
        kiloampere: it.kiloampere || '',
        quantity: qty,
        inventoryItemCode: it.inventoryItemCode || '',
        inventoryItemName: it.inventoryItemName || '',
        approxUnitPrice: Math.max(0, Number(it.approxUnitPrice) || 0),
        currentInventoryPrice: currentPrice,
        lineTotal,
        remarks: it.remarks || ''
      };
    });

    const gstAmount = Math.round(subTotal * ((Number(gstPercent) || 18) / 100));
    const totalAmount = Math.round(subTotal + gstAmount);
    const note = (remarks || '').trim() || `Today's inventory price verified by PO Team (₹${totalAmount.toLocaleString('en-IN')}) and sent to Admin for Quotation generation.`;

    po.poVerifiedItems = verifiedItems;
    po.poVerifiedSubTotal = subTotal;
    po.poVerifiedGstAmount = gstAmount;
    po.poVerifiedTotalAmount = totalAmount;
    po.poPriceRemarks = note;
    po.poPricingStatus = 'Sent to Admin';
    po.poPriceSentToAdminAt = new Date();
    po.poPriceSentToAdminBy = req.user._id;
    po.poPriceSentToAdminByName = req.user.name;

    po.timeline.push({
      status: po.status,
      notes: note,
      updatedBy: req.user._id,
      updatedAt: new Date()
    });
    await po.save();

    const wf = await ProjectWorkflow.findOne({ enquiryId: po.enquiryId });
    if (wf) {
      await WorkflowHistory.create({
        workflowId: wf._id,
        enquiryId: wf.enquiryId,
        projectTrackingId: wf.projectTrackingId,
        departmentCode: 'PO_TEAM',
        departmentName: 'Purchase Order (PO) Team',
        action: 'Current Inventory Price Sent to Admin',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus: wf.overallStatus,
        newStatus: wf.overallStatus,
        remarks: note
      });
    }

    await logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      action: 'PO_CURRENT_PRICE_SENT_TO_ADMIN',
      entityType: 'PurchaseOrder',
      entityId: po._id,
      ern: po.ern,
      details: { poId: po.poId, jobId: po.jobId, totalAmount, subTotal },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Current inventory price (₹${totalAmount.toLocaleString('en-IN')}) sent to Admin for new quotation generation.`,
      po
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Admin: Generate New Quotation to Sales from PO Team's Current Inventory Price
 */
export const generateAdminQuotationFromPO = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { validityDays = 15, remarks = '' } = req.body;

    const po = await PurchaseOrder.findById(id);
    if (!po) {
      return res.status(404).json({ success: false, message: 'Purchase Order not found.' });
    }

    const enquiry = await Enquiry.findById(po.enquiryId).populate('clientId');
    if (!enquiry) {
      return res.status(404).json({ success: false, message: 'Linked Enquiry not found.' });
    }

    const clientId = enquiry.clientId?._id || enquiry.clientId;
    const settings = await SystemSetting.findOne({ key: 'master_config' });

    const sourceItems = (po.poVerifiedItems && po.poVerifiedItems.length > 0)
      ? po.poVerifiedItems
      : (po.products || []).map((p, idx) => ({
          productName: p.productName,
          kilovolt: p.kilovolt,
          ampere: p.ampere,
          kiloampere: p.kiloampere,
          quantity: p.quantity || 1,
          currentInventoryPrice: Number(enquiry.products?.[idx]?.basicPrice || enquiry.products?.[idx]?.estimatedUnitValue || 0)
        }));

    let subTotal = 0;
    const productPricing = sourceItems.map((it) => {
      const qty = Math.max(1, Number(it.quantity) || 1);
      const unitPrice = Math.max(0, Number(it.currentInventoryPrice) || 0);
      const netAmount = qty * unitPrice;
      subTotal += netAmount;
      return {
        productName: it.productName || 'VCB Switchboard',
        productDescription: `${it.kilovolt || '11 kV'}, ${it.ampere || '630 A'}, ${it.kiloampere || '26.3 kA'} ${it.productName || 'Switchboard'}`,
        voltageRating: it.kilovolt || '11 kV',
        currentRating: it.ampere || '630 A',
        breakingCapacity: it.kiloampere || '26.3 kA',
        equipmentConfiguration: 'Indoor',
        quantity: qty,
        unit: 'Nos',
        unitPrice,
        discountPercent: 0,
        taxRatePercent: 18,
        netAmount
      };
    });

    const taxRatePercent = 18;
    const taxTotal = Math.round(subTotal * (taxRatePercent / 100));
    const finalQuotationValue = Math.round(subTotal + taxTotal);

    const baseQuotationNumber = await generateNextQuotationNumber();
    const existingCount = await Quotation.countDocuments({ quotationNumber: baseQuotationNumber });
    const version = existingCount + 1;
    const formattedQuotationNumber = `${baseQuotationNumber}-V${version}`;

    const quotationDate = new Date();
    const validityDate = new Date();
    validityDate.setDate(quotationDate.getDate() + Number(validityDays || 15));

    const quotation = new Quotation({
      quotationNumber: baseQuotationNumber,
      version,
      formattedQuotationNumber,
      enquiryId: enquiry._id,
      ern: enquiry.ern,
      clientId,
      quotationDate,
      validityDate,
      productPricing,
      subTotal,
      discountTotal: 0,
      taxRatePercent,
      taxTotal,
      freightAndInsurance: 0,
      finalQuotationValue,
      commercialTerms: enquiry.commercialPricing?.priceBasis || 'Ex-Works: Salem, Tamil Nadu',
      paymentTerms: '50% as advance along with Purchase Order and balance 50% against Proforma Invoice prior to dispatch.',
      deliveryTerms: 'Within 4 weeks from the date of approved drawing.',
      warrantyTerms: '18 months from dispatch or 12 months from commissioning, whichever is earlier.',
      status: QUOTATION_STATUSES.ISSUED,
      revisionRemarks: (remarks || '').trim() || `Generated by Admin from PO Team verified current inventory price (${po.poId}).`,
      createdBy: req.user._id
    });

    try {
      const clientDoc = enquiry.clientId?._id ? enquiry.clientId : await Client.findById(clientId);
      const { relativeUrl } = await generateQuotationPDF(quotation, clientDoc, settings?.companyProfile);
      quotation.pdfFileUrl = relativeUrl;
    } catch (pdfErr) {
      console.error('Quotation PDF generation warning:', pdfErr.message);
    }

    await quotation.save();

    po.poPricingStatus = 'Quotation Generated';
    po.adminQuotationId = quotation._id;
    po.adminQuotationNumber = quotation.formattedQuotationNumber;
    po.adminQuotationGeneratedAt = new Date();
    po.adminQuotationAmount = finalQuotationValue;
    po.timeline.push({
      status: po.status,
      notes: `Admin generated new Quotation ${quotation.formattedQuotationNumber} (₹${finalQuotationValue.toLocaleString('en-IN')}) for Sales Team.`,
      updatedBy: req.user._id,
      updatedAt: new Date()
    });
    await po.save();

    enquiry.expectedProjectValue = finalQuotationValue;
    if (enquiry.commercialPricing) {
      enquiry.commercialPricing.totalAmount = finalQuotationValue;
    }
    await enquiry.save();

    const wf = await ProjectWorkflow.findOne({ enquiryId: po.enquiryId });
    if (wf) {
      await WorkflowHistory.create({
        workflowId: wf._id,
        enquiryId: wf.enquiryId,
        projectTrackingId: wf.projectTrackingId,
        departmentCode: 'SALES',
        departmentName: 'Sales & Marketing',
        action: 'Admin Generated New Quotation to Sales',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus: wf.overallStatus,
        newStatus: wf.overallStatus,
        remarks: `New Quotation ${quotation.formattedQuotationNumber} (₹${finalQuotationValue.toLocaleString('en-IN')}) sent to Sales.`
      });
    }

    await logActivity({
      userId: req.user._id,
      userRole: req.user.role,
      action: 'ADMIN_GENERATED_QUOTATION_FROM_PO_PRICE',
      entityType: 'Quotation',
      entityId: quotation._id,
      ern: enquiry.ern,
      details: { poId: po.poId, quotationNumber: quotation.formattedQuotationNumber, finalQuotationValue },
      req
    });

    return res.status(201).json({
      success: true,
      message: `New Quotation ${quotation.formattedQuotationNumber} generated and sent to Sales Team!`,
      quotation,
      po
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Sales: Record Client Approval (after sending PDF personally) & Move to Admin
 */
export const moveSalesQuotation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { remarks = '' } = req.body;

    const po = await PurchaseOrder.findById(id);
    if (!po) {
      return res.status(404).json({ success: false, message: 'Purchase Order not found.' });
    }

    if (po.adminQuotationId) {
      await Quotation.findByIdAndUpdate(po.adminQuotationId, {
        status: QUOTATION_STATUSES.ACCEPTED
      });
    }

    const note = (remarks || '').trim() || `Client approved Quotation ${po.adminQuotationNumber || ''}; Sales (${req.user.name}) submitted to Admin for PO clearance.`;

    po.poPricingStatus = 'Client Approved - Pending Admin';
    po.clientApprovalRemarks = note;
    po.clientApprovedAt = new Date();
    po.clientApprovedByName = req.user.name;
    po.salesQuotationMovedAt = new Date();
    po.salesQuotationMovedByName = req.user.name;
    po.timeline.push({
      status: po.status,
      notes: note,
      updatedBy: req.user._id,
      updatedAt: new Date()
    });
    await po.save();

    const wf = await ProjectWorkflow.findOne({ enquiryId: po.enquiryId });
    if (wf) {
      await WorkflowHistory.create({
        workflowId: wf._id,
        enquiryId: wf.enquiryId,
        projectTrackingId: wf.projectTrackingId,
        departmentCode: 'SALES',
        departmentName: 'Sales & Marketing',
        action: 'Client Approved Quotation Sent to Admin',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus: wf.overallStatus,
        newStatus: wf.overallStatus,
        remarks: note
      });
    }

    return res.status(200).json({
      success: true,
      message: `Client approval recorded for ${po.adminQuotationNumber || po.poId} and sent to Admin!`,
      po
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Admin: Approve Client-Approved Quotation & Move Back to PO Team
 */
export const adminForwardToPO = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { remarks = '' } = req.body;

    const po = await PurchaseOrder.findById(id);
    if (!po) {
      return res.status(404).json({ success: false, message: 'Purchase Order not found.' });
    }

    const note = (remarks || '').trim() || `Admin (${req.user.name}) cleared Client-Approved Quotation ${po.adminQuotationNumber || ''} and moved to PO Team for execution.`;

    po.poPricingStatus = 'Moved to PO Team';
    po.adminForwardedToPOAt = new Date();
    po.adminForwardedToPOByName = req.user.name;
    po.timeline.push({
      status: po.status,
      notes: note,
      updatedBy: req.user._id,
      updatedAt: new Date()
    });
    await po.save();

    const wf = await ProjectWorkflow.findOne({ enquiryId: po.enquiryId });
    if (wf) {
      await WorkflowHistory.create({
        workflowId: wf._id,
        enquiryId: wf.enquiryId,
        projectTrackingId: wf.projectTrackingId,
        departmentCode: 'PO_TEAM',
        departmentName: 'Purchase Order (PO) Team',
        action: 'Admin Forwarded Approved Quotation to PO Team',
        actionBy: req.user._id,
        actionByName: req.user.name,
        actionByRole: req.user.role,
        previousStatus: wf.overallStatus,
        newStatus: wf.overallStatus,
        remarks: note
      });
    }

    return res.status(200).json({
      success: true,
      message: `Approved quotation forwarded to PO Team (${po.poId})!`,
      po
    });
  } catch (err) {
    next(err);
  }
};

