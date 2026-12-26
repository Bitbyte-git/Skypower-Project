import pdfMake from 'pdfmake/build/pdfmake';
import * as pdfFonts from 'pdfmake/build/vfs_fonts';
import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import { numberToWords } from './numberToWords';

// Initialize fonts
try {
  const vfs = pdfFonts?.default || pdfFonts?.pdfMake?.vfs || pdfFonts;
  if (pdfMake && vfs) {
    pdfMake.vfs = vfs;
    if (typeof pdfMake.addVirtualFileSystem === 'function') {
      pdfMake.addVirtualFileSystem(vfs);
    }
  }
} catch (e) {
  console.warn('pdfMake vfs initialization error:', e);
}

// Convert image URL to Base64
async function getBase64ImageFromUrl(imageUrl) {
  try {
    const res = await fetch(imageUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
  } catch (e) {
    console.warn(`Could not load image ${imageUrl} for PDF:`, e);
    return null;
  }
}

/**
 * Generates and downloads the Official 3-Page Techno-Commercial Offer Letter PDF
 * using SPSG-Letterpad.pdf as the template for Header (Logo), Watermark, and Footer.
 *
 * Layers:
 * 1. Underlay Template: SPSG-Letterpad.pdf (Official SP Logo, Watermark, Salem Footer)
 * 2. Overlay Content: Page numbers ( 1 ), ( 2 ), ( 3 ), Reference, Client, Scope,
 *    Bordered Price Table, Clauses 4-12, Acceptance, Rubber Stamp & E-Signature.
 */
export async function downloadEnquiryPDF(enquiryData) {
  // Load stamp and letterpad
  const [stampBase64, letterpadRes] = await Promise.all([
    getBase64ImageFromUrl('/spsg-stamp.jpg').then(res => res || getBase64ImageFromUrl('/spsg-stamp.png')),
    fetch('/SPSG-Letterpad.pdf').catch(() => null)
  ]);

  const ern = enquiryData.ern || '00155A';
  const cleanRef = ern.replace(/^ERN-/, '');
  const versionTag = enquiryData.versionId || enquiryData.currentOfferingVersion || 'OFR-001';
  const clientIdTag = enquiryData.clientCustomId || enquiryData.clientId?.clientId || enquiryData.client?.clientId || 'SP-CL-2026-0001';
  const rejectionCount = Number(enquiryData.rejectionCount || 0);
  const isRejectedStatus = enquiryData?.approvalStatus === 'Rejected';
  const wasRejectedAndResubmitted =
    !isRejectedStatus && (Boolean(enquiryData.wasRejectedAndResubmitted) || rejectionCount > 0);
  const reworkCode = wasRejectedAndResubmitted
    ? `RR-${String(Math.max(1, rejectionCount)).padStart(2, '0')}`
    : '';
  const refCode = `SKY/MKT/11 /${cleanRef}/2026-27 - ${versionTag}${reworkCode ? ` [${reworkCode}]` : ''}`;

  // Format Date: DD-MM-YYYY
  let offerDateFormatted = '09-09-2026';
  try {
    const d = enquiryData.offerDate ? new Date(enquiryData.offerDate) : new Date();
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    offerDateFormatted = `${day}-${month}-${year}`;
  } catch (e) {
    offerDateFormatted = '09-09-2026';
  }

  // Client Details
  const rawClient = enquiryData.clientId || enquiryData.client || {};
  const client = typeof rawClient === 'object' ? rawClient : {};
  const clientName = client.name || client.clientName || enquiryData.clientName || '';
  const companyName = client.companyName || '';
  const contactPerson = client.contactPerson || '';
  const contactPhone = client.mobile || client.officePhone || '';
  const contactEmail = client.email || '';
  const gstNumber = client.gstNumber || '';
  const billingAddr = [
    client.billingAddress?.street,
    client.billingAddress?.city,
    client.billingAddress?.state,
    client.billingAddress?.postalCode
  ].filter(Boolean).join(', ');
  const siteAddress =
    enquiryData.project?.projectSiteAddress ||
    enquiryData.project?.projectLocation ||
    client.siteAddress ||
    billingAddr ||
    client.clientLocation ||
    '';

  // Commercial Pricing & Totals
  const comm = enquiryData.commercialPricing || {};
  const products = (enquiryData.products && enquiryData.products.length > 0)
    ? enquiryData.products
    : [
      {
        productName: 'VCB Switchboard',
        productDescription: '11KV, 630A, 25kA for 3 sec Outdoor Type Standalone VCB Switchboard (Transformer Control) as per our specification and bill of materials Make(Skypower switchgears)',
        basicPrice: 315000,
        quantity: 1,
        totalBasicPrice: 315000
      }
    ];

  const calculatedSubTotal = products.reduce((acc, p) => {
    const qty = Number(p.quantity || 1);
    const price = Number(p.basicPrice || p.estimatedUnitValue || 315000);
    return acc + Number(p.totalBasicPrice || p.totalProductValue || (price * qty));
  }, 0);

  const subTotal = Number(comm.subTotal || comm.totalBasicPrice || calculatedSubTotal || 315000);
  const gstAmount = Number(comm.totalTaxAmount || comm.gst || comm.totalGst || Math.round(subTotal * 0.18));
  const finalTotal = Number(comm.totalAmount || enquiryData.expectedProjectValue || (subTotal + gstAmount));
  const words = comm.amountInWords || numberToWords(finalTotal);

  // Subject line product summary (intelligent multi-product formatting without truncation)
  let subjectProductsText = '';
  const validProducts = Array.isArray(products) ? products : [];
  if (validProducts.length === 0) {
    subjectProductsText = 'HT Switchgear Panels';
  } else if (validProducts.length === 1) {
    subjectProductsText =
      validProducts[0].productDescription ||
      validProducts[0].productName ||
      '11kV Outdoor Type Standalone VCB Switchboard';
  } else if (validProducts.length === 2) {
    const p1 = validProducts[0].productDescription || validProducts[0].productName || 'HT Switchgear Panel';
    const p2 = validProducts[1].productDescription || validProducts[1].productName || 'HT Switchgear Panel';
    subjectProductsText = `${p1} & ${p2}`;
  } else {
    // 3 or more products
    subjectProductsText = validProducts
      .map((p, idx) => p.productDescription || p.productName || `Item ${idx + 1}`)
      .join(', ');
  }

  const subjectLine = `Sub: Offer Price for supply of ${subjectProductsText} – Reg.,`;

  // Transport details — fully dynamic from form data
  const forBasis = comm.forBasis || 'Client Own Transport';
  const transportType = comm.transportType || 'Up & Down';
  const transportPrice = Number(comm.transportPrice || 0);
  const isClientOwn = forBasis === 'Client Own Transport';

  // Point 2 – Price Basis line
  let priceBasisLine;
  if (isClientOwn) {
    priceBasisLine = 'Ex-Works: Salem, Tamil Nadu (Client Own Transport — No freight charged by Sky Power)';
  } else {
    const tLabel = transportType === 'One Way' ? 'One Way' : 'Up & Down';
    const tAmount = transportPrice > 0 ? 'Rs. ' + transportPrice.toLocaleString('en-IN') : 'At Actual';
    priceBasisLine = 'Ex-Works: Salem, Tamil Nadu (Transport ' + tLabel + ': ' + tAmount + ')';
  }

  // Point 4 – Sales Tax (CGST+SGST vs IGST)
  const gstType = comm.gstType || 'INTRA_STATE';
  const salesTaxLine = gstType === 'INTRA_STATE'
    ? 'GST @18% extra at actual (CGST 9% + SGST 9%).'
    : 'GST @18% extra at actual (IGST 18%).';

  // Point 5 – Freight & Transit Insurance
  let freightLine;
  if (isClientOwn) {
    freightLine = 'Not applicable — client arranges own transport and bears freight / transit insurance.';
  } else {
    const tLabel = transportType === 'One Way' ? 'One Way' : 'Up and Down';
    freightLine = transportPrice > 0
      ? 'Extra at actual / Rs. ' + transportPrice.toLocaleString('en-IN') + ' (' + tLabel + ')'
      : 'Extra at actual';
  }

  // Point 6 – Payment Terms
  const paymentTermsLine = comm.paymentTerms ||
    '50% as advance along with your valued purchase order and balance 50% against proforma Invoice after inspection and before dispatch.';

  // Point 7 – Delivery weeks & target date
  const deliveryWeeks = comm.deliveryWeeks || 6;
  const targetDeliveryDate = comm.expectedDeliveryDate || enquiryData.project?.expectedDeliveryDate;
  const targetDateFormatted = targetDeliveryDate
    ? new Date(targetDeliveryDate).toLocaleDateString('en-GB')
    : null;

  let deliveryLine = comm.deliveryTerms || ('Within ' + deliveryWeeks + ' weeks from the date of receipt of approved drawing, our drawing will be submitted within three working days from the date of receipt of purchase order.');
  if (targetDateFormatted && !deliveryLine.includes(targetDateFormatted)) {
    deliveryLine = deliveryLine + ' (Committed Target Delivery Date: ' + targetDateFormatted + ')';
  }

  // Point 8 – Warranty months
  const warrantyMonthsDispatch = comm.warrantyMonthsDispatch || 18;
  const warrantyMonthsCommission = comm.warrantyMonthsCommission || 12;
  const warrantyLine = 'We offer a warranty period of ' + warrantyMonthsDispatch + ' Months from the date of dispatch or ' + warrantyMonthsCommission + ' Months from the date of commissioning whichever is earlier';

  // Point 12 – Validity days
  const validityDays = comm.validityDays || 7;
  const validityLine = 'The above price & Terms are valid for ' + validityDays + ' calendar days from the date of this offer. Hence, request you to get revalidated price, if finalized after the validity.';

  // Signature image
  const signatureData =
    enquiryData.eSignature?.signatureData ||
    enquiryData.eSignature ||
    null;

  // Build Table Rows for Page 1
  const priceTableBody = [
    // Header
    [
      { text: 'Sl. No', bold: true, fontSize: 8.5, alignment: 'center' },
      { text: 'Description', bold: true, fontSize: 8.5, alignment: 'left' },
      { text: 'Basic Price', bold: true, fontSize: 8.5, alignment: 'center' },
      { text: 'Qty.', bold: true, fontSize: 8.5, alignment: 'center' },
      { text: 'Total Basic Price', bold: true, fontSize: 8.5, alignment: 'center' }
    ]
  ];

  products.forEach((p, index) => {
    const slNo = String(index + 1).padStart(2, '0');
    const desc =
      p.productDescription ||
      `${p.kilovolt || '11kV'}, ${p.ampere || '630A'}, ${p.kiloampere || '25kA'} for ${p.durationSec || '3 sec'} ${p.usage || 'Outdoor'} Type Standalone ${p.productName || 'VCB Switchboard'} ${p.ebMetering || '(Transformer Control)'} as per our specification and bill of materials Make(Skypower switchgears)`;

    const unitPriceFormatted = `Rs. ${Number(p.basicPrice || p.estimatedUnitValue || 315000).toLocaleString('en-IN')}`;
    const qty = Number(p.quantity || 1);
    const totalPriceFormatted = `Rs. ${Number(p.totalBasicPrice || p.totalProductValue || (Number(p.basicPrice || 315000) * qty)).toLocaleString('en-IN')}`;

    priceTableBody.push([
      { text: slNo, alignment: 'center', fontSize: 8.5, bold: true },
      { text: desc, fontSize: 8, alignment: 'left', lineHeight: 1.2 },
      { text: unitPriceFormatted, alignment: 'center', fontSize: 8.5 },
      { text: String(qty), alignment: 'center', fontSize: 8.5 },
      { text: totalPriceFormatted, alignment: 'right', fontSize: 8.5, bold: true }
    ]);
  });

  const discountAmount = Number(comm.discountAmount || 0);

  // Summary Rows
  if (discountAmount > 0) {
    priceTableBody.push([
      { text: 'Discount', colSpan: 4, alignment: 'right', bold: true, fontSize: 8.5 },
      {},
      {},
      {},
      { text: `- Rs. ${discountAmount.toLocaleString('en-IN')}`, alignment: 'right', bold: true, fontSize: 8.5 }
    ]);
  }

  if (!isClientOwn && transportPrice > 0) {
    const tLabel = transportType === 'One Way' ? 'One Way' : 'Up & Down';
    priceTableBody.push([
      { text: `Transport Charges (${tLabel})`, colSpan: 4, alignment: 'right', bold: true, fontSize: 8.5 },
      {},
      {},
      {},
      { text: `Rs. ${transportPrice.toLocaleString('en-IN')}`, alignment: 'right', bold: true, fontSize: 8.5 }
    ]);
  }

  const hasTransport = !isClientOwn && transportPrice > 0;
  const transportGst = hasTransport ? Math.round(transportPrice * 0.18) : 0;
  const productsGst = hasTransport ? Math.max(0, gstAmount - transportGst) : gstAmount;

  priceTableBody.push([
    { text: 'Sub Total', colSpan: 4, alignment: 'right', bold: true, fontSize: 8.5 },
    {},
    {},
    {},
    { text: `Rs. ${subTotal.toLocaleString('en-IN')}`, alignment: 'right', bold: true, fontSize: 8.5 }
  ]);

  if (hasTransport) {
    priceTableBody.push(
      [
        { text: '18% GST (Products)', colSpan: 4, alignment: 'right', bold: true, fontSize: 8.5 },
        {},
        {},
        {},
        { text: `Rs. ${productsGst.toLocaleString('en-IN')}`, alignment: 'right', bold: true, fontSize: 8.5 }
      ],
      [
        { text: '18% GST (Transport)', colSpan: 4, alignment: 'right', bold: true, fontSize: 8.5 },
        {},
        {},
        {},
        { text: `Rs. ${transportGst.toLocaleString('en-IN')}`, alignment: 'right', bold: true, fontSize: 8.5 }
      ]
    );
  } else {
    priceTableBody.push([
      { text: '18% GST', colSpan: 4, alignment: 'right', bold: true, fontSize: 8.5 },
      {},
      {},
      {},
      { text: `Rs. ${gstAmount.toLocaleString('en-IN')}`, alignment: 'right', bold: true, fontSize: 8.5 }
    ]);
  }

  priceTableBody.push(
    [
      { text: 'Total', colSpan: 4, alignment: 'right', bold: true, fontSize: 9 },
      {},
      {},
      {},
      { text: `Rs. ${finalTotal.toLocaleString('en-IN')}`, alignment: 'right', bold: true, fontSize: 9 }
    ],
    [
      {
        text: `Amount in Words: ${words}`,
        colSpan: 5,
        bold: true,
        fontSize: 8.5,
        alignment: 'left'
      },
      {},
      {},
      {},
      {}
    ]
  );

  // Document definition: margins leave exact room for the SPSG-Letterpad header and footer
  const docDefinition = {
    pageSize: 'A4',
    pageOrientation: 'portrait',
    pageMargins: [42, 82, 42, 102],

    // Footer: Clean centered page indicator well above the SPSG-Letterpad address footer
    footer: function (currentPage, pageCount) {
      return {
        margin: [42, 0, 42, 0],
        text: `Page ${currentPage} of ${pageCount}`,
        fontSize: 8,
        bold: true,
        color: '#4B5563',
        alignment: 'center'
      };
    },

    content: [
      // =========================================================================
      // PAGE 1: TECHNO-COMMERCIAL OFFER & PRICE TABLE
      // =========================================================================
      {
        columns: [
          {
            stack: [
              { text: `REF: ${String(refCode).replace(/\s+\//g, '/')}`, fontSize: 8.5, bold: true, color: '#000000' },
              { text: `Client ID: ${clientIdTag}  |  Version: ${versionTag}`, fontSize: 8, bold: true, color: '#1E3A5F', margin: [0, 2, 0, 0] },
              ...(wasRejectedAndResubmitted
                ? [{ text: `Rework Code: ${reworkCode} (Rejected & Resubmitted)`, fontSize: 8, bold: true, color: '#B45309', margin: [0, 2, 0, 0] }]
                : [])
            ]
          },
          {
            text: `Date: ${offerDateFormatted}`,
            fontSize: 8.5,
            bold: true,
            alignment: 'right',
            color: '#000000'
          }
        ],
        margin: [0, 2, 0, 8]
      },

      // Recipient (Full Client & Company Details)
      {
        stack: [
          { text: 'To,', fontSize: 8.5, color: '#000000' },
          ...(clientName && clientName !== '*** CONFIDENTIAL CLIENT ***'
            ? [{ text: clientName, fontSize: 9.5, bold: true, color: '#062B59', margin: [0, 1, 0, 0] }]
            : []),
          ...(companyName && companyName !== '*** CONFIDENTIAL CLIENT ***' && companyName !== clientName
            ? [{ text: companyName, fontSize: 9, bold: true, color: '#1E3A5F', margin: [0, 1, 0, 0] }]
            : []),
          { text: `Client ID: ${clientIdTag}`, fontSize: 8, bold: true, color: '#1E3A5F', margin: [0, 1, 0, 0] },
          ...(siteAddress
            ? [{ text: siteAddress, fontSize: 8, color: '#1F2937', margin: [0, 1, 0, 0] }]
            : []),
          ...(contactPerson || contactPhone || contactEmail
            ? [{
              text: [
                contactPerson ? `Kind Attn: ${contactPerson}` : '',
                contactPhone ? `Ph: ${contactPhone}` : '',
                contactEmail ? `Email: ${contactEmail}` : ''
              ].filter(Boolean).join('  |  '),
              fontSize: 8,
              color: '#374151',
              margin: [0, 1, 0, 0]
            }]
            : []),
          ...(gstNumber
            ? [{ text: `GSTIN: ${gstNumber}`, fontSize: 8, bold: true, color: '#374151', margin: [0, 1, 0, 0] }]
            : [])
        ],
        margin: [0, 0, 0, 8]
      },

      // Salutation & Subject
      { text: 'Dear Sir,', fontSize: 8.5, color: '#000000', margin: [0, 0, 0, 4] },
      {
        text: subjectLine,
        fontSize: 8.5,
        bold: true,
        color: '#000000',
        lineHeight: 1.2,
        margin: [0, 0, 0, 4]
      },
      {
        text: '**********',
        alignment: 'center',
        fontSize: 8,
        color: '#374151',
        margin: [0, 0, 0, 4]
      },
      {
        text: 'With reference to the above, we are pleased to submit our techno commercial offer for your kind perusal',
        fontSize: 8.5,
        color: '#1F2937',
        margin: [0, 0, 0, 8]
      },

      // 1. Scope of Supply
      {
        stack: [
          { text: '1.  Scope of Supply:-', fontSize: 8.5, bold: true, color: '#000000' },
          {
            text: 'Our scope shall be limited to design, Manufacturing and supply of the quoted HT switchgear panels only. Erection, testing and commissioning shall not be in our scope.',
            fontSize: 8,
            color: '#1F2937',
            margin: [16, 2, 0, 0]
          }
        ],
        margin: [0, 0, 0, 8]
      },

      // 2. Price Basis
      {
        stack: [
          { text: '2.  Price Basis:-', fontSize: 8.5, bold: true, color: '#000000' },
          {
            text: priceBasisLine,
            fontSize: 8,
            color: '#1F2937',
            margin: [16, 2, 0, 0]
          }
        ],
        margin: [0, 0, 0, 8]
      },

      // 3. Price Table
      { text: '3.  Price:-', fontSize: 8.5, bold: true, color: '#000000', margin: [0, 0, 0, 6] },
      {
        table: {
          widths: [36, '*', 80, 36, 92],
          body: priceTableBody
        },
        layout: {
          hLineWidth: () => 0.8,
          vLineWidth: () => 0.8,
          hLineColor: () => '#1F2937',
          vLineColor: () => '#1F2937',
          paddingLeft: () => 6,
          paddingRight: () => 6,
          paddingTop: () => 5,
          paddingBottom: () => 5
        },
        margin: [0, 0, 0, 10]
      },

      // COMMERCIAL TERMS AND CONDITIONS (Clauses 4 through 12)
      {
        text: 'COMMERCIAL TERMS AND CONDITIONS',
        fontSize: 9,
        bold: true,
        color: '#062B59',
        margin: [0, 6, 0, 6]
      },

      {
        text: [
          { text: '4.  Sales Tax:- ', bold: true },
          { text: salesTaxLine }
        ],
        fontSize: 8.5,
        margin: [0, 15, 0, 14]
      },
      {
        text: [
          { text: '5.  Freight & Transit Insurance: ', bold: true },
          { text: freightLine }
        ],
        fontSize: 8.5,
        margin: [0, 0, 0, 14]
      },
      {
        text: [
          { text: '6.  Payment Terms: ', bold: true },
          {
            text:
              paymentTermsLine
          }
        ],
        fontSize: 8.5,
        lineHeight: 1.25,
        margin: [0, 0, 0, 14]
      },
      {
        text: [
          { text: '7.  Delivery: ', bold: true },
          {
            text:
              deliveryLine
          }
        ],
        fontSize: 8.5,
        lineHeight: 1.25,
        margin: [0, 0, 0, 14]
      },
      {
        text: [
          { text: '8.  Warranty: ', bold: true },
          {
            text:
              warrantyLine
          }
        ],
        fontSize: 8.5,
        lineHeight: 1.25,
        margin: [0, 0, 0, 14]
      },
      {
        text: [
          { text: '9.  Inspection & Testing: ', bold: true },
          {
            text:
              'Routine tests are carried out according to our standard practice as an essential internal process of quality assurance and could be witnessed by your engineer / representative'
          }
        ],
        fontSize: 8.5,
        lineHeight: 1.25,
        margin: [0, 0, 0, 14]
      },
      {
        text: [
          { text: '10. Supervision of commissioning: ', bold: true },
          {
            text:
              'a time, we will depute our engineer for supervision of commissioning of equipment in our cost. Charges and terms of deputing our engineer would be finalized during negotiations if required more than a time.'
          }
        ],
        fontSize: 8.5,
        lineHeight: 1.25,
        margin: [0, 0, 0, 14]
      },
      {
        text: [
          { text: '11. Cancellation / Suspension of order: ', bold: true },
          {
            text:
              'In case of cancellation / suspension of order by purchaser, we shall be compensated to the extent of 20% of the order value of the equipment so supplied till the date of the cancellation, whichever is earlier, in addition to the cost of any material or equipment already procured by us by the date of suspension / cancellation of order and any of its liability towards our suppliers / contractors.'
          }
        ],
        fontSize: 8.5,
        lineHeight: 1.25,
        margin: [0, 0, 0, 14]
      },
      {
        text: [
          { text: '12. Validity: ', bold: true },
          {
            text:
              validityLine
          }
        ],
        fontSize: 8.5,
        lineHeight: 1.25,
        margin: [0, 0, 0, 14]
      },

      // ACCEPTANCE & SIGN-OFF
      {
        unbreakable: true,
        stack: [
          {
            text:
              'We hope you will find our offer in line with your requirement and will be glad to receive your acceptance which will have our best attention. However in case you require any clarification please inform us which will be attended to promptly.',
            fontSize: 8.5,
            lineHeight: 1.3,
            color: '#1F2937',
            margin: [0, 8, 0, 12]
          },
          { text: 'Thanking you', fontSize: 8.5, margin: [0, 0, 0, 8] },
          { text: 'Yours faithfully,', fontSize: 8.5, margin: [0, 0, 0, 4] },
          { text: 'For Sky Power Switchgears', fontSize: 9, bold: true, margin: [0, 0, 0, 10] },
          {
            columns: [
              stampBase64
                ? {
                  image: stampBase64,
                  width: 68,
                  margin: [0, 0, 10, 0]
                }
                : { text: '' },
              signatureData && typeof signatureData === 'string' && signatureData.startsWith('data:image')
                ? {
                  image: signatureData,
                  width: 95,
                  margin: [-15, 10, 0, 0]
                }
                : { text: '' }
            ],
            margin: [0, 0, 0, 10]
          },
          { text: 'Authorized signatory', fontSize: 8.5, bold: true, margin: [0, 0, 0, 2] },
          { text: 'Mobile : +91 6380301817', fontSize: 8.5, color: '#1F2937' }
        ]
      }
    ],

    defaultStyle: {
      font: 'Roboto'
    }
  };

  const fileName = `${ern}_${versionTag}_Offer_Price_Quotation.pdf`;

  // 1. Generate content via pdfmake as raw Blob
  const pdfDocGenerator = pdfMake.createPdf(docDefinition);
  let contentBlob;
  const blobOrPromise = pdfDocGenerator.getBlob((blob) => {
    if (blob) contentBlob = blob;
  });
  if (blobOrPromise && typeof blobOrPromise.then === 'function') {
    contentBlob = await blobOrPromise;
  } else if (!contentBlob) {
    contentBlob = await new Promise((resolve) => {
      pdfDocGenerator.getBlob((blob) => resolve(blob));
    });
  }

  // 2. Overlay onto SPSG-Letterpad.pdf template using pdf-lib
  let finalPdfBytes;
  try {
    if (letterpadRes && letterpadRes.ok) {
      const [letterpadBytes, contentBytes] = await Promise.all([
        letterpadRes.arrayBuffer(),
        contentBlob.arrayBuffer()
      ]);

      const [letterpadDoc, contentDoc] = await Promise.all([
        PDFDocument.load(letterpadBytes),
        PDFDocument.load(contentBytes)
      ]);

      const [templatePage] = letterpadDoc.getPages();
      const { width, height } = templatePage.getSize();

      const finalDoc = await PDFDocument.create();
      const embeddedTemplate = await finalDoc.embedPage(templatePage);
      const footerFont = await finalDoc.embedFont(StandardFonts.Helvetica);
      const newWebsiteText = 'www.skypowerswitchgears.com';
      const newWebsiteSize = 10.5;
      const newWebsiteWidth = footerFont.widthOfTextAtSize(newWebsiteText, newWebsiteSize);

      const isRejected = enquiryData?.approvalStatus === 'Rejected';
      const boldWatermarkFont = isRejected ? await finalDoc.embedFont(StandardFonts.HelveticaBold) : null;

      const contentPages = contentDoc.getPages();
      for (let i = 0; i < contentPages.length; i++) {
        const embeddedContent = await finalDoc.embedPage(contentPages[i]);
        const newPage = finalDoc.addPage([width, height]);

        // Layer 1: Official SPSG-Letterpad (Header SP logo, Watermark, Salem Footer)
        newPage.drawPage(embeddedTemplate, {
          x: 0,
          y: 0,
          width,
          height
        });

        // Reduce center watermark opacity without affecting the top header logo or bottom footer
        newPage.drawRectangle({
          x: 20,
          y: 84,
          width: width - 40,
          height: height - 190,
          color: rgb(1, 1, 1),
          opacity: 0.65
        });

        // Divider line between body/page-number and footer
        newPage.drawLine({
          start: { x: 42, y: 82 },
          end: { x: width - 42, y: 82 },
          thickness: 0.9,
          color: rgb(0.75, 0.8, 0.88)
        });

        // Replace legacy footer domain (at x=198.65..392, y=51.984) with https://skypowerswitchgears.com/
        newPage.drawRectangle({
          x: 194,
          y: 48,
          width: 218,
          height: 15,
          color: rgb(1, 1, 1)
        });
        newPage.drawText(newWebsiteText, {
          x: 194 + (218 - newWebsiteWidth) / 2,
          y: 52,
          size: newWebsiteSize,
          font: footerFont,
          color: rgb(0.92, 0.36, 0.05)
        });

        // Layer 2: Form Content (Page Number, Reference, Table, Clauses, Stamp, Sign)
        newPage.drawPage(embeddedContent, {
          x: 0,
          y: 0,
          width,
          height
        });

        // Layer 3: Full-page diagonal REJECTED watermark on every page when enquiry is Rejected
        if (isRejected && boldWatermarkFont) {
          const wmText = 'REJECTED';
          const wmSize = 84;
          const wmWidth = boldWatermarkFont.widthOfTextAtSize(wmText, wmSize);
          const angleRad = (30 * Math.PI) / 180;
          const cx = width / 2;
          const cy = height / 2;
          newPage.drawText(wmText, {
            x: cx - (wmWidth / 2) * Math.cos(angleRad) + (wmSize / 3) * Math.sin(angleRad),
            y: cy - (wmWidth / 2) * Math.sin(angleRad) - (wmSize / 3) * Math.cos(angleRad),
            size: wmSize,
            font: boldWatermarkFont,
            color: rgb(0.86, 0.08, 0.08),
            opacity: 0.28,
            rotate: degrees(30)
          });
        }
      }

      finalPdfBytes = await finalDoc.save();
    } else {
      finalPdfBytes = new Uint8Array(await contentBlob.arrayBuffer());
      if (enquiryData?.approvalStatus === 'Rejected') {
        const fallbackDoc = await PDFDocument.load(finalPdfBytes);
        const boldWatermarkFont = await fallbackDoc.embedFont(StandardFonts.HelveticaBold);
        const wmText = 'REJECTED';
        const wmSize = 84;
        const wmWidth = boldWatermarkFont.widthOfTextAtSize(wmText, wmSize);
        const angleRad = (30 * Math.PI) / 180;
        for (const page of fallbackDoc.getPages()) {
          const { width: pw, height: ph } = page.getSize();
          page.drawText(wmText, {
            x: pw / 2 - (wmWidth / 2) * Math.cos(angleRad) + (wmSize / 3) * Math.sin(angleRad),
            y: ph / 2 - (wmWidth / 2) * Math.sin(angleRad) - (wmSize / 3) * Math.cos(angleRad),
            size: wmSize,
            font: boldWatermarkFont,
            color: rgb(0.86, 0.08, 0.08),
            opacity: 0.28,
            rotate: degrees(30)
          });
        }
        finalPdfBytes = await fallbackDoc.save();
      }
    }
  } catch (err) {
    console.warn('Could not merge with SPSG-Letterpad.pdf, downloading direct content:', err);
    finalPdfBytes = new Uint8Array(await contentBlob.arrayBuffer());
  }

  // 3. Trigger download in browser
  const finalBlob = new Blob([finalPdfBytes], { type: 'application/pdf' });
  const downloadUrl = URL.createObjectURL(finalBlob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(downloadUrl);
}
