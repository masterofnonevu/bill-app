import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BusinessSettings, TaxMode } from '../types';
import { amountToIndianWords, formatDateDisplay, round2 } from './calculations';
import { isNativeAndroidApp, saveAndShareBlobNative } from './nativeDownload';

export interface InvoiceLineItem {
  productType: string;
  packSize: string;
  hsnCode?: string;
  qty: number;
  unitPrice: number;
  gstRate: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalAmount: number;
}

export interface InvoiceDocumentInput {
  invoiceNo: string;
  invoiceDate: string;
  invoiceLabel?: string; // e.g., 'TAX INVOICE' or 'PROFORMA / ORDER'
  customerName: string;
  customerGst?: string;
  customerAddress?: string;
  customerPhone?: string;
  taxMode: TaxMode;
  items: InvoiceLineItem[];
  additionalChargeLabel?: string;
  additionalCharges?: number;
  amountReceived?: number;
  paymentStatus?: string;
  notes?: string;
  settings: BusinessSettings;
}

function pdfINR(val: number): string {
  return `Rs. ${round2(val).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function generateGstInvoicePdf(input: InvoiceDocumentInput): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const { settings, items } = input;

  // Header accent bar (Agro Orange #C2410C)
  doc.setFillColor(194, 65, 12);
  doc.rect(0, 0, pageWidth, 16, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(input.invoiceLabel || 'TAX INVOICE', margin, 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Original for Recipient', pageWidth - margin, 10.5, { align: 'right' });

  // Seller details (left)
  let y = 26;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(settings.businessName || 'Shiv Agro Product', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(71, 85, 105);
  let sellerY = y + 5.5;
  if (settings.address) {
    const lines = doc.splitTextToSize(settings.address, 95);
    doc.text(lines, margin, sellerY);
    sellerY += lines.length * 4.2;
  }
  if (settings.phone) {
    doc.text(`Mobile: ${settings.phone}`, margin, sellerY);
    sellerY += 4.2;
  }
  if (settings.email) {
    doc.text(`Email: ${settings.email}`, margin, sellerY);
    sellerY += 4.2;
  }
  if (settings.gstin) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`GSTIN: ${settings.gstin}`, margin, sellerY);
    sellerY += 4.2;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
  }
  doc.text(`State: ${settings.state || '—'}`, margin, sellerY);

  // Invoice meta box (right)
  const boxX = pageWidth - margin - 68;
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(boxX, y - 4, 68, 28, 2, 2, 'FD');

  doc.setFontSize(8.3);
  doc.setTextColor(100, 116, 139);
  doc.text('Invoice No', boxX + 4, y + 1.5);
  doc.text('Invoice Date', boxX + 4, y + 10.5);
  doc.text('Supply Type', boxX + 4, y + 19.5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(input.invoiceNo || '—', boxX + 64, y + 1.5, { align: 'right' });
  doc.text(formatDateDisplay(input.invoiceDate), boxX + 64, y + 10.5, { align: 'right' });
  doc.text(input.taxMode, boxX + 64, y + 19.5, { align: 'right' });

  // Divider
  y = Math.max(sellerY + 8, y + 30);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);

  // Bill To & Delivery Address block
  y += 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  doc.text('BILL TO / DELIVERY DETAILS', margin, y);

  y += 5;
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(input.customerName || 'Walk-in Customer', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(71, 85, 105);
  y += 4.5;
  if (input.customerAddress) {
    const addrLines = doc.splitTextToSize(`Delivery Address: ${input.customerAddress}`, contentWidth * 0.72);
    doc.text(addrLines, margin, y);
    y += addrLines.length * 4.2;
  }
  if (input.customerPhone) {
    doc.text(`Phone: ${input.customerPhone}`, margin, y);
    y += 4.2;
  }
  if (input.customerGst) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`Customer GSTIN: ${input.customerGst}`, margin, y);
    y += 4.2;
  }

  // Items table
  const isInterState = input.taxMode === 'Inter-State';
  const totalTaxable = round2(items.reduce((s, e) => s + e.taxableAmount, 0));
  const totalCgst = round2(items.reduce((s, e) => s + e.cgstAmount, 0));
  const totalSgst = round2(items.reduce((s, e) => s + e.sgstAmount, 0));
  const totalIgst = round2(items.reduce((s, e) => s + e.igstAmount, 0));
  const extraCharges = round2(Math.max(0, input.additionalCharges || 0));
  const grandTotal = round2(totalTaxable + totalCgst + totalSgst + totalIgst + extraCharges);
  const received =
    input.paymentStatus === 'Paid'
      ? grandTotal
      : Math.min(grandTotal, Math.max(0, input.amountReceived || 0));
  const balanceDue = round2(Math.max(0, grandTotal - received));

  const tableHead = isInterState
    ? [['#', 'Item & Pack Size', 'HSN', 'Qty', 'Rate', 'Taxable', 'IGST', 'Amount']]
    : [['#', 'Item & Pack Size', 'HSN', 'Qty', 'Rate', 'Taxable', 'CGST', 'SGST', 'Amount']];

  const tableBody = items.map((e, idx) => {
    const label = `${e.productType} (${e.packSize})`;
    const itemLineTotal = round2(e.taxableAmount + e.cgstAmount + e.sgstAmount + e.igstAmount);
    if (isInterState) {
      return [
        String(idx + 1),
        label,
        e.hsnCode || '1902',
        String(e.qty),
        pdfINR(e.unitPrice),
        pdfINR(e.taxableAmount),
        `${pdfINR(e.igstAmount)}\n(${e.gstRate}%)`,
        pdfINR(itemLineTotal),
      ];
    }
    const halfRate = round2(e.gstRate / 2);
    return [
      String(idx + 1),
      label,
      e.hsnCode || '1902',
      String(e.qty),
      pdfINR(e.unitPrice),
      pdfINR(e.taxableAmount),
      `${pdfINR(e.cgstAmount)}\n(${halfRate}%)`,
      `${pdfINR(e.sgstAmount)}\n(${halfRate}%)`,
      pdfINR(itemLineTotal),
    ];
  });

  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    head: tableHead,
    body: tableBody,
    theme: 'grid',
    headStyles: {
      fillColor: [255, 247, 237], // subtle orange tint
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8.1,
      lineColor: [254, 215, 170],
      lineWidth: 0.2,
    },
    bodyStyles: {
      fontSize: 8.1,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      cellPadding: 3,
    },
    columnStyles: isInterState
      ? {
          0: { halign: 'center', cellWidth: 9 },
          3: { halign: 'right', cellWidth: 14 },
          4: { halign: 'right' },
          5: { halign: 'right' },
          6: { halign: 'right' },
          7: { halign: 'right', fontStyle: 'bold' },
        }
      : {
          0: { halign: 'center', cellWidth: 8 },
          3: { halign: 'right', cellWidth: 12 },
          4: { halign: 'right' },
          5: { halign: 'right' },
          6: { halign: 'right' },
          7: { halign: 'right' },
          8: { halign: 'right', fontStyle: 'bold' },
        },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40) + 8;

  const totalsWidth = 80;
  const totalsX = pageWidth - margin - totalsWidth;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  doc.text('AMOUNT IN WORDS', margin, finalY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  const wordsLines = doc.splitTextToSize(
    amountToIndianWords(grandTotal),
    contentWidth - totalsWidth - 8
  );
  doc.text(wordsLines, margin, finalY + 5);

  let bankY = finalY + 5 + wordsLines.length * 4.5 + 6;
  if (settings.bankName || settings.accountNo || settings.upiId) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(100, 116, 139);
    doc.text('PAYMENT DETAILS', margin, bankY);
    bankY += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(51, 65, 85);
    if (settings.bankName) {
      doc.text(`Bank: ${settings.bankName}`, margin, bankY);
      bankY += 4;
    }
    if (settings.accountNo) {
      doc.text(
        `A/C: ${settings.accountNo}${settings.ifsc ? `  ·  IFSC: ${settings.ifsc}` : ''}`,
        margin,
        bankY
      );
      bankY += 4;
    }
    if (settings.upiId) {
      doc.text(`UPI ID: ${settings.upiId}`, margin, bankY);
      bankY += 4;
    }
  }

  if (input.notes) {
    bankY += 3;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    const noteLines = doc.splitTextToSize(`Note: ${input.notes}`, contentWidth - totalsWidth - 8);
    doc.text(noteLines, margin, bankY);
    bankY += noteLines.length * 4;
  }

  let ty = finalY;
  const addTotalRow = (label: string, val: string, bold = false, highlight = false) => {
    if (highlight) {
      doc.setFillColor(194, 65, 12);
      doc.rect(totalsX, ty - 4.5, totalsWidth, 8, 'F');
      doc.setTextColor(255, 255, 255);
    } else {
      doc.setTextColor(bold ? 15 : 71, bold ? 23 : 85, bold ? 42 : 105);
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9.5 : 8.4);
    doc.text(label, totalsX + 3, ty + 0.5);
    doc.text(val, totalsX + totalsWidth - 3, ty + 0.5, { align: 'right' });
    ty += highlight ? 9 : 5.4;
  };

  addTotalRow('Taxable Value', pdfINR(totalTaxable));
  if (isInterState) {
    addTotalRow('IGST', pdfINR(totalIgst));
  } else {
    addTotalRow('CGST', pdfINR(totalCgst));
    addTotalRow('SGST', pdfINR(totalSgst));
  }
  if (extraCharges > 0) {
    addTotalRow(input.additionalChargeLabel || 'Additional Charges', pdfINR(extraCharges));
  }
  ty += 1.5;
  addTotalRow('Grand Total', pdfINR(grandTotal), true, true);
  if (input.paymentStatus) {
    ty += 1;
    addTotalRow('Amount Received', pdfINR(received));
    addTotalRow('Balance Due', pdfINR(balanceDue), balanceDue > 0);
  }

  const sigY = Math.max(bankY + 18, ty + 18, 245);
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, sigY - 8, pageWidth - margin, sigY - 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Declaration: Goods supplied are as per order. Subject to local jurisdiction.', margin, sigY);
  doc.text('Thank you for your business!', margin, sigY + 4.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`For ${settings.businessName || 'Shiv Agro Product'}`, pageWidth - margin, sigY, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Authorised Signatory', pageWidth - margin, sigY + 14, { align: 'right' });

  return doc;
}

export function downloadGstInvoicePdf(input: InvoiceDocumentInput) {
  const doc = generateGstInvoicePdf(input);
  const safeNo = (input.invoiceNo || 'Invoice').replace(/[^a-zA-Z0-9-_]/g, '_');
  const fileName = `${safeNo}.pdf`;
  if (isNativeAndroidApp()) {
    const blob = doc.output('blob');
    void saveAndShareBlobNative(blob, fileName, `Invoice ${input.invoiceNo}`);
    return;
  }
  doc.save(fileName);
}

export async function shareInvoicePdfNative(input: InvoiceDocumentInput): Promise<'shared' | 'downloaded'> {
  const doc = generateGstInvoicePdf(input);
  const safeNo = (input.invoiceNo || 'Invoice').replace(/[^a-zA-Z0-9-_]/g, '_');
  const fileName = `${safeNo}.pdf`;
  const blob = doc.output('blob');

  if (isNativeAndroidApp()) {
    try {
      await saveAndShareBlobNative(
        blob,
        fileName,
        `${input.settings.businessName || 'Shiv Agro Product'} — Invoice ${input.invoiceNo}`
      );
    } catch {
      // User cancelled share sheet
    }
    return 'shared';
  }

  const file = new File([blob], fileName, { type: 'application/pdf' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: `Invoice ${input.invoiceNo}`,
        text: `${input.settings.businessName || 'Shiv Agro Product'} — Invoice ${input.invoiceNo}`,
        files: [file],
      });
      return 'shared';
    } catch {
      // User cancelled share; avoid surprising download
      return 'shared';
    }
  }
  doc.save(fileName);
  return 'downloaded';
}
