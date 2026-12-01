import mongoose from 'mongoose';
import { Client } from './src/models/Client.js';
import { Enquiry } from './src/models/Enquiry.js';
import { SalesOrder } from './src/models/SalesOrder.js';
import { ProjectWorkflow } from './src/models/ProjectWorkflow.js';
import { EngineeringProject } from './src/models/EngineeringProject.js';
import { syncEngineeringProjectForOrder } from './src/controllers/engineeringController.js';
import { User } from './src/models/User.js';

await mongoose.connect('mongodb+srv://devbitbytetech_db_user:xmVaxWVCUr6KsK4P@switchgear.nq2vyv3.mongodb.net/switchgear_erp?retryWrites=true&w=majority');

const existingIds = await EngineeringProject.distinct('salesOrderId');
const clearedWfs = await ProjectWorkflow.find({ currentDepartmentSequence: { $gte: 3 } }).select('enquiryId').lean();
const eligibleEnqIds = clearedWfs.map(w => w.enquiryId).filter(Boolean);
const missing = await SalesOrder.find({
  _id: { $nin: existingIds },
  enquiryId: { $in: eligibleEnqIds },
  status: { $nin: ['Cancelled', 'On Hold'] }
}).populate('clientId enquiryId');

console.log('Missing orders to sync:', missing.map(o => o.orderNumber));

const user = await User.findOne({ role: 'DESIGN_ENGINEER' });
for (const order of missing) {
  const result = await syncEngineeringProjectForOrder(order, user);
  console.log('Synced:', result?.projectNumber);
}

const allEng = await EngineeringProject.find().select('projectNumber salesOrderId').lean();
console.log('Total engineering projects now:', allEng.length);
for (const e of allEng) {
  const so = await SalesOrder.findById(e.salesOrderId).select('orderNumber status').lean();
  console.log('  ', e.projectNumber, '->', so?.orderNumber, '(' + so?.status + ')');
}

await mongoose.disconnect();
