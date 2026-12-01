import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadDir = path.resolve(__dirname, '../../uploads');

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

export const generateDeliveryDispatchPDF = ({
  dispatchNumber,
  projectTrackingId,
  qcNumber,
  orderNumber,
  projectTitle,
  client,
  products,
  accountantMessage,
  accountantName
}) => {
  return new Promise((resolve, reject) => {
    try {
      const safeId = (projectTrackingId || 'PROJECT').replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `Delivery_Dispatch_${safeId}_${Date.now()}.pdf`;
      const filePath = path.join(uploadDir, fileName);

      const doc = new PDFDocument({ margin: 45, size: 'A4' });
      const stream = fs.createWriteStream(filePath);
      doc.pipe(stream);

      // Header
      doc
        .fontSize(18)
        .fillColor('#062B59')
        .text('SKY POWER SWITCHGEARS', { align: 'left' })
        .fontSize(10)
        .fillColor('#475569')
        .text('Dispatch & Delivery Authorization — Client Address & Product Details', { align: 'left' })
        .moveDown(0.8);

      doc.moveTo(45, doc.y).lineTo(550, doc.y).strokeColor('#CBD5E1').stroke().moveDown(0.8);

      // Reference Metadata
      doc
        .fontSize(10)
        .fillColor('#0F172A')
        .text(`Dispatch Number: ${dispatchNumber}        |        Project ID: ${projectTrackingId}`)
        .text(`QC Reference: ${qcNumber || '—'}        |        Sales Order: ${orderNumber || '—'}`)
        .text(`Project Title: ${projectTitle || 'Switchgear Panel Project'}`)
        .text(`Payment Cleared By: ${accountantName || 'Accountant'} on ${new Date().toLocaleString('en-IN')}`)
        .moveDown(1);

      // Client & Delivery Address Box
      doc
        .fontSize(12)
        .fillColor('#062B59')
        .text('CLIENT & DELIVERY ADDRESS', { underline: true })
        .moveDown(0.4);

      const formatAddr = (addr) => {
        if (!addr) return 'Not Provided';
        if (typeof addr === 'string') return addr;
        return [addr.street, addr.city, addr.state, addr.postalCode, addr.country].filter(Boolean).join(', ') || 'Not Provided';
      };

      doc
        .fontSize(10)
        .fillColor('#0F172A')
        .text(`Company Name: ${client?.companyName || '—'}`)
        .text(`Contact Person: ${client?.contactPerson || '—'}        |        Mobile: ${client?.mobile || '—'}`)
        .text(`GSTIN: ${client?.gstNumber || '—'}`)
        .text(`Site / Delivery Address: ${formatAddr(client?.siteAddress || client?.billingAddress)}`)
        .text(`Billing Address: ${formatAddr(client?.billingAddress || client?.siteAddress)}`)
        .moveDown(1);

      // Product Details
      doc
        .fontSize(12)
        .fillColor('#062B59')
        .text('PRODUCT & PANEL DETAILS', { underline: true })
        .moveDown(0.4);

      const itemList = Array.isArray(products) && products.length > 0 ? products : [];
      if (itemList.length === 0) {
        doc.fontSize(10).fillColor('#475569').text('Standard Switchgear Panel Assembly (As per Approved Order)');
      } else {
        itemList.forEach((p, idx) => {
          doc
            .fontSize(10)
            .fillColor('#0F172A')
            .text(`${idx + 1}. ${p.productName || 'Switchgear Panel'} — Qty: ${p.quantity || 1} ${p.unit || 'Nos'}`);
          const specs = [p.voltageRating, p.currentRating, p.breakingCapacity, p.productDescription]
            .filter(Boolean)
            .join(' • ');
          if (specs) {
            doc.fontSize(9).fillColor('#475569').text(`   Specs: ${specs}`);
          }
          doc.moveDown(0.3);
        });
      }

      doc.moveDown(0.8);

      // Accountant Message to Delivery Team
      doc
        .fontSize(12)
        .fillColor('#062B59')
        .text('ACCOUNTANT CLEARANCE MESSAGE', { underline: true })
        .moveDown(0.4);

      doc
        .fontSize(10)
        .fillColor('#0F172A')
        .text(accountantMessage || 'Complete payment collected from client. Cleared for Dispatch & Delivery.')
        .moveDown(1.5);

      doc
        .fontSize(8)
        .fillColor('#64748B')
        .text('Generated automatically by Sky Power Switchgears Manufacturing ERP', { align: 'center' });

      doc.end();

      stream.on('finish', () => {
        resolve({
          fileName,
          filePath,
          relativeUrl: `/uploads/${fileName}`
        });
      });
      stream.on('error', reject);
    } catch (err) {
      reject(err);
    }
  });
};
