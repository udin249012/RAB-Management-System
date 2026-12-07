import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import type { RabDetail, RabItem, ReportColumn, ReportDataset } from "@rab/shared-types";

interface RabDivisionGroup {
  divisionName: string;
  items: RabItem[];
  subtotal: number;
}

function groupRabItemsByDivision(items: RabItem[]): RabDivisionGroup[] {
  const groups = new Map<string, RabDivisionGroup>();
  for (const item of items) {
    const key = (item.sectionName || "Umum & Lainnya").trim() || "Umum & Lainnya";
    const existing = groups.get(key);
    if (existing) {
      existing.items.push(item);
      existing.subtotal += item.subtotal || 0;
    } else {
      groups.set(key, {
        divisionName: key,
        items: [item],
        subtotal: item.subtotal || 0,
      });
    }
  }
  return Array.from(groups.values());
}

function formatCurrencyText(amount: number, currency = "IDR"): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  })
    .format(amount)
    .replace(/\u00a0/g, " ");
}

function formatNumberText(val: number): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 4 }).format(val);
}

function formatCellValue(
  raw: string | number | undefined,
  format: ReportColumn["format"] = "text",
  currency = "IDR",
): string {
  if (raw === undefined || raw === null) return "-";
  if (format === "currency" && typeof raw === "number") {
    return formatCurrencyText(raw, currency);
  }
  if (format === "number" && typeof raw === "number") {
    return formatNumberText(raw);
  }
  if (format === "percent" && typeof raw === "number") {
    return `${formatNumberText(raw)}%`;
  }
  return String(raw);
}

function setupPdfBufferCollector(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

function drawPdfPageFooters(doc: PDFKit.PDFDocument, margin: number): void {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    const prevBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const footerY = doc.page.height - 24;
    doc
      .fontSize(7.5)
      .font("Helvetica")
      .fillColor("#64748b")
      .text(
        `Dicetak melalui RAB Management System`,
        margin,
        footerY,
        { width: doc.page.width - margin * 2 - 90, align: "left", lineBreak: false },
      )
      .text(
        `Halaman ${i + 1} dari ${range.count}`,
        doc.page.width - margin - 90,
        footerY,
        { width: 90, align: "right", lineBreak: false },
      );
    doc.page.margins.bottom = prevBottom;
  }
}

export async function generateReportPdfBuffer(dataset: ReportDataset): Promise<Buffer> {
  const margin = 36;
  const doc = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin,
    bufferPages: true,
  });

  const bufferPromise = setupPdfBufferCollector(doc);
  const pageWidth = doc.page.width - margin * 2;
  const currency = dataset.companySnapshot.currency || "IDR";

  // Header
  doc
    .fontSize(14)
    .font("Helvetica-Bold")
    .fillColor("#0f2b5c")
    .text(dataset.companySnapshot.companyName || "RAB Management System", margin, margin);
  doc
    .fontSize(8.5)
    .font("Helvetica")
    .fillColor("#475569")
    .text(
      `${dataset.companySnapshot.address || "-"} | Telp: ${dataset.companySnapshot.phone || "-"} | Email: ${dataset.companySnapshot.email || "-"}`,
    );

  doc.moveDown(0.5);
  doc
    .moveTo(margin, doc.y)
    .lineTo(margin + pageWidth, doc.y)
    .strokeColor("#1d4ed8")
    .lineWidth(1.5)
    .stroke();
  doc.moveDown(0.6);

  doc.fontSize(12.5).font("Helvetica-Bold").fillColor("#0f172a").text(dataset.title);
  doc
    .fontSize(8.5)
    .font("Helvetica")
    .fillColor("#475569")
    .text(
      `No. Dokumen: ${dataset.documentNumber}   |   Tanggal Cetak: ${dataset.generatedAt.slice(0, 10)}`,
    );

  const filterEntries = Object.entries(dataset.filtersApplied);
  if (filterEntries.length > 0) {
    doc.text(filterEntries.map(([k, v]) => `${k}: ${v}`).join("   |   "));
  }

  doc.moveDown(0.8);

  const colCount = Math.max(1, dataset.columns.length);
  const colWeights = dataset.columns.map((col) => {
    const key = col.key.toLowerCase();
    if (key === "no") return 0.45;
    if (key.includes("name") || key.includes("description") || key.includes("title")) return 1.8;
    if (key.includes("unit") || key === "status" || key === "mode") return 0.7;
    return 1;
  });
  const totalWeight = colWeights.reduce((sum, w) => sum + w, 0) || colCount;
  const colWidths = colWeights.map((w) => (w / totalWeight) * pageWidth);
  const colStarts: number[] = [];
  let accX = margin;
  for (const w of colWidths) {
    colStarts.push(accX);
    accX += w;
  }

  const headerHeight = 24;
  const drawTableHeader = (y: number) => {
    doc.rect(margin, y, pageWidth, headerHeight).fill("#0f2b5c");
    doc.fontSize(8).font("Helvetica-Bold").fillColor("#ffffff");
    dataset.columns.forEach((col, i) => {
      const colW = colWidths[i] ?? pageWidth / colCount;
      const colX = colStarts[i] ?? margin;
      doc.text(col.label, colX + 5, y + 7, {
        width: Math.max(12, colW - 10),
        align: col.align ?? "left",
        lineBreak: false,
        ellipsis: true,
      });
    });
  };

  let cursorY = doc.y;
  drawTableHeader(cursorY);
  cursorY += headerHeight;

  if (dataset.rows.length === 0) {
    doc
      .fontSize(9)
      .font("Helvetica")
      .fillColor("#64748b")
      .text("Tidak ada data untuk ditampilkan.", margin, cursorY + 10);
    cursorY += 28;
  } else {
    dataset.rows.forEach((row, rowIdx) => {
      doc.fontSize(8).font("Helvetica");
      let maxCellHeight = 12;
      const cellTexts = dataset.columns.map((col, i) => {
        const text = formatCellValue(row[col.key], col.format, currency);
        const colW = colWidths[i] ?? pageWidth / colCount;
        const h = doc.heightOfString(text, { width: Math.max(12, colW - 10) });
        if (h > maxCellHeight) maxCellHeight = h;
        return text;
      });
      const rowHeight = Math.max(22, Math.ceil(maxCellHeight) + 10);

      if (cursorY + rowHeight > doc.page.height - margin - 26) {
        doc.addPage();
        cursorY = margin;
        drawTableHeader(cursorY);
        cursorY += headerHeight;
      }

      if (rowIdx % 2 === 1) {
        doc.rect(margin, cursorY, pageWidth, rowHeight).fill("#f8fafc");
      }

      doc.fontSize(8).font("Helvetica").fillColor("#0f172a");
      dataset.columns.forEach((col, i) => {
        const colW = colWidths[i] ?? pageWidth / colCount;
        const colX = colStarts[i] ?? margin;
        doc.text(cellTexts[i] ?? "-", colX + 5, cursorY + 5, {
          width: Math.max(12, colW - 10),
          align: col.align ?? "left",
        });
      });

      doc
        .moveTo(margin, cursorY + rowHeight)
        .lineTo(margin + pageWidth, cursorY + rowHeight)
        .strokeColor("#e2e8f0")
        .lineWidth(0.5)
        .stroke();

      cursorY += rowHeight;
    });
  }

  if (dataset.summaryTotals.length > 0) {
    const summaryHeight = dataset.summaryTotals.length * 16 + 34;
    if (cursorY + summaryHeight > doc.page.height - margin - 20) {
      doc.addPage();
      cursorY = margin;
    }
    cursorY += 14;
    doc
      .fontSize(9.5)
      .font("Helvetica-Bold")
      .fillColor("#0f2b5c")
      .text("Ringkasan Total", margin, cursorY);
    cursorY += 16;

    doc.fontSize(8.5).font("Helvetica").fillColor("#0f172a");
    for (const total of dataset.summaryTotals) {
      const valText =
        typeof total.value === "number"
          ? formatCellValue(total.value, total.format ?? "number", currency)
          : String(total.value);
      doc.text(`${total.label}: ${valText}`, margin, cursorY);
      cursorY += 14;
    }
  }

  drawPdfPageFooters(doc, margin);
  doc.end();
  return bufferPromise;
}

function sanitizeSheetName(name: string, fallback = "Laporan"): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, "-").trim();
  return (cleaned || fallback).slice(0, 31);
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFE2E8F0" } },
  left: { style: "thin", color: { argb: "FFE2E8F0" } },
  bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
  right: { style: "thin", color: { argb: "FFE2E8F0" } },
};

const CARD_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

function getExcelNumFmt(format: ReportColumn["format"] = "text", currency = "IDR"): string | undefined {
  if (format === "currency") {
    return currency === "IDR" ? '"Rp "#,##0' : `"${currency} "#,##0`;
  }
  if (format === "number") return "#,##0.##";
  if (format === "percent") return '0.0"%"';
  return undefined;
}

export async function generateReportExcelBuffer(dataset: ReportDataset): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "RAB Management System";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sanitizeSheetName(dataset.title), {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const colCount = Math.max(1, dataset.columns.length);
  const currency = dataset.companySnapshot.currency || "IDR";
  const lastColLetter = sheet.getColumn(colCount).letter;

  // Corporate Header Block
  const r1 = sheet.addRow([dataset.companySnapshot.companyName || "RAB Management System"]);
  sheet.mergeCells(`A1:${lastColLetter}1`);
  r1.height = 24;
  r1.getCell(1).font = { name: "Calibri", bold: true, size: 14, color: { argb: "FF0F2B5C" } };
  r1.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

  const addrLine = `${dataset.companySnapshot.address && dataset.companySnapshot.address !== "Belum diisi" ? dataset.companySnapshot.address : "Kantor Perusahaan"} | Telp: ${dataset.companySnapshot.phone || "-"} | Email: ${dataset.companySnapshot.email || "-"}`;
  const r2 = sheet.addRow([addrLine]);
  sheet.mergeCells(`A2:${lastColLetter}2`);
  r2.height = 18;
  r2.getCell(1).font = { name: "Calibri", size: 9.5, color: { argb: "FF475569" } };
  r2.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
  for (let c = 1; c <= colCount; c += 1) {
    r2.getCell(c).border = { bottom: { style: "medium", color: { argb: "FF1D4ED8" } } };
  }

  const r3 = sheet.addRow([dataset.title]);
  sheet.mergeCells(`A3:${lastColLetter}3`);
  r3.height = 22;
  r3.getCell(1).font = { name: "Calibri", bold: true, size: 12, color: { argb: "FF0F2B5C" } };
  r3.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF6FF" } };
  r3.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

  const r4 = sheet.addRow([
    `No. Dokumen: ${dataset.documentNumber}   |   Tanggal: ${dataset.generatedAt.slice(0, 10)}`,
  ]);
  sheet.mergeCells(`A4:${lastColLetter}4`);
  r4.height = 18;
  r4.getCell(1).font = { name: "Calibri", size: 9.5, color: { argb: "FF475569" } };

  sheet.addRow([]).height = 8;

  const headerRow = sheet.addRow(dataset.columns.map((c) => c.label));
  headerRow.height = 24;
  headerRow.eachCell((cell, colNumber) => {
    const colDef = dataset.columns[colNumber - 1];
    cell.font = { name: "Calibri", bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2B5C" } };
    cell.alignment = { vertical: "middle", horizontal: colDef?.align ?? "left", wrapText: true };
    cell.border = THIN_BORDER;
  });

  if (dataset.rows.length === 0) {
    const emptyRow = sheet.addRow(["Tidak ada data untuk ditampilkan."]);
    sheet.mergeCells(`A${emptyRow.number}:${lastColLetter}${emptyRow.number}`);
    emptyRow.height = 24;
    emptyRow.getCell(1).font = { name: "Calibri", italic: true, size: 10, color: { argb: "FF64748B" } };
    emptyRow.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
  } else {
    dataset.rows.forEach((row, idx) => {
      const dataRow = sheet.addRow(dataset.columns.map((c) => row[c.key] ?? "-"));
      const isOdd = idx % 2 === 1;
      dataRow.height = 20;
      dataRow.eachCell((cell, colNumber) => {
        const colDef = dataset.columns[colNumber - 1];
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
        if (isOdd) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
        }
        cell.border = THIN_BORDER;
        cell.alignment = {
          vertical: "middle",
          horizontal: colDef?.align ?? (colDef?.format === "currency" || colDef?.format === "number" ? "right" : "left"),
          wrapText: true,
        };
        const fmt = getExcelNumFmt(colDef?.format, currency);
        if (fmt && typeof cell.value === "number") {
          cell.numFmt = fmt;
        }
      });
    });
  }

  if (dataset.summaryTotals.length > 0) {
    sheet.addRow([]).height = 8;
    const sumHeader = sheet.addRow(["RINGKASAN TOTAL"]);
    sumHeader.height = 20;
    sumHeader.getCell(1).font = { name: "Calibri", bold: true, size: 10, color: { argb: "FF0F2B5C" } };

    dataset.summaryTotals.forEach((total, idx) => {
      const isLast = idx === dataset.summaryTotals.length - 1;
      const sumRow = sheet.addRow([total.label, total.value]);
      sumRow.height = isLast ? 24 : 20;
      const labelCell = sumRow.getCell(1);
      const valCell = sumRow.getCell(2);
      labelCell.font = {
        name: "Calibri",
        bold: isLast,
        size: 10,
        color: { argb: isLast ? "FFFFFFFF" : "FF334155" },
      };
      valCell.font = {
        name: "Calibri",
        bold: true,
        size: 10,
        color: { argb: isLast ? "FFFFFFFF" : "FF0F172A" },
      };
      valCell.alignment = { vertical: "middle", horizontal: "right" };
      labelCell.alignment = { vertical: "middle", horizontal: "left" };
      if (isLast) {
        labelCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2B5C" } };
        valCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2B5C" } };
      } else {
        labelCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
        valCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      }
      labelCell.border = CARD_BORDER;
      valCell.border = CARD_BORDER;
      const fmt = getExcelNumFmt(total.format ?? "number", currency);
      if (fmt && typeof valCell.value === "number") {
        valCell.numFmt = fmt;
      }
    });
  }

  dataset.columns.forEach((col, idx) => {
    const column = sheet.getColumn(idx + 1);
    const maxDataLen = dataset.rows.reduce((max, r) => {
      const len = String(r[col.key] ?? "").length;
      return Math.max(max, len);
    }, col.label.length);
    column.width = Math.min(44, Math.max(col.label.length + 6, maxDataLen + 4, 14));
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function generateSingleRabPdfBuffer(detail: RabDetail): Promise<Buffer> {
  const company = detail.companySnapshot ?? {
    companyName: "RAB Management System",
    address: "-",
    phone: "-",
    email: "-",
    currency: "IDR",
  };

  const margin = 40;
  const doc = new PDFDocument({
    size: "A4",
    layout: "portrait",
    margin,
    bufferPages: true,
  });

  const bufferPromise = setupPdfBufferCollector(doc);
  const pageWidth = doc.page.width - margin * 2;
  const currency = company.currency || "IDR";

  // Top Enterprise Header Band
  doc.rect(margin, margin, 5, 40).fill("#1d4ed8");
  doc
    .fontSize(15)
    .font("Helvetica-Bold")
    .fillColor("#0f2b5c")
    .text(company.companyName || "RAB Management System", margin + 14, margin + 2, {
      width: pageWidth - 180,
    });
  doc
    .fontSize(8)
    .font("Helvetica")
    .fillColor("#475569")
    .text(
      `${company.address && company.address !== "Belum diisi" ? company.address : "Kantor Perusahaan"} | Telp: ${company.phone || "-"} | Email: ${company.email || "-"}`,
      margin + 14,
      margin + 22,
      { width: pageWidth - 180 },
    );

  // Right Document Tag
  doc
    .roundedRect(margin + pageWidth - 155, margin, 155, 40, 6)
    .fillAndStroke("#f1f5f9", "#cbd5e1");
  doc
    .fontSize(7.5)
    .font("Helvetica-Bold")
    .fillColor("#1d4ed8")
    .text("RENCANA ANGGARAN BIAYA", margin + pageWidth - 147, margin + 7, {
      width: 139,
      align: "right",
    });
  doc
    .fontSize(8.5)
    .font("Helvetica-Bold")
    .fillColor("#0f172a")
    .text(detail.project?.code || detail.documentNumber, margin + pageWidth - 147, margin + 18, {
      width: 139,
      align: "right",
    });
  doc
    .fontSize(7.5)
    .font("Helvetica")
    .fillColor("#64748b")
    .text(`Tanggal: ${detail.documentDate}`, margin + pageWidth - 147, margin + 29, {
      width: 139,
      align: "right",
    });

  let cursorY = margin + 52;
  doc
    .moveTo(margin, cursorY)
    .lineTo(margin + pageWidth, cursorY)
    .strokeColor("#1d4ed8")
    .lineWidth(1.5)
    .stroke();
  cursorY += 12;

  // RAB Metadata Card
  const metaHeight = 64;
  doc
    .roundedRect(margin, cursorY, pageWidth, metaHeight, 6)
    .fillAndStroke("#f8fafc", "#e2e8f0");

  const rabTitleText = detail.project
    ? `${detail.project.code} — ${detail.project.name}`
    : detail.title;
  const colHalf = (pageWidth - 28) / 2;

  doc.fontSize(7.5).font("Helvetica").fillColor("#64748b");
  doc.text("NAMA RAB", margin + 12, cursorY + 10);
  doc.text("LOKASI / RUANGAN", margin + 12, cursorY + 36);
  doc.text("DIVISI PEMOHON & PIC", margin + 18 + colHalf, cursorY + 10);
  doc.text("PERIODE & DOKUMEN", margin + 18 + colHalf, cursorY + 36);

  doc.fontSize(8.8).font("Helvetica-Bold").fillColor("#0f172a");
  doc.text(rabTitleText, margin + 12, cursorY + 20, { width: colHalf, ellipsis: true, lineBreak: false });
  doc.font("Helvetica").text(detail.project?.location || "-", margin + 12, cursorY + 46, {
    width: colHalf,
    ellipsis: true,
    lineBreak: false,
  });

  const requesterText = detail.project
    ? `${detail.project.ownerName} (PIC: ${detail.project.picName})`
    : "-";
  const periodText = detail.project
    ? `${detail.project.startDate} s/d ${detail.project.targetEndDate} • ${detail.documentNumber}`
    : detail.documentNumber;

  doc.font("Helvetica-Bold").text(requesterText, margin + 18 + colHalf, cursorY + 20, {
    width: colHalf,
    ellipsis: true,
    lineBreak: false,
  });
  doc.font("Helvetica").text(periodText, margin + 18 + colHalf, cursorY + 46, {
    width: colHalf,
    ellipsis: true,
    lineBreak: false,
  });

  cursorY += metaHeight + 16;

  // Table Columns (total = pageWidth = 515.28pt)
  const cols: Array<{
    label: string;
    width: number;
    align: "left" | "center" | "right";
  }> = [
    { label: "No", width: 28, align: "center" },
    { label: "Kategori", width: 82, align: "left" },
    { label: "Uraian Barang / Kebutuhan", width: 175.28, align: "left" },
    { label: "Vol", width: 40, align: "right" },
    { label: "Satuan", width: 45, align: "center" },
    { label: "Harga Satuan", width: 70, align: "right" },
    { label: "Jumlah Harga", width: 75, align: "right" },
  ];

  const colStarts: number[] = [];
  let xPos = margin;
  for (const c of cols) {
    colStarts.push(xPos);
    xPos += c.width;
  }

  const headerHeight = 25;
  const drawTableHeader = (y: number) => {
    doc.rect(margin, y, pageWidth, headerHeight).fill("#0f2b5c");
    doc.fontSize(8).font("Helvetica-Bold").fillColor("#ffffff");
    cols.forEach((col, idx) => {
      doc.text(col.label, (colStarts[idx] ?? margin) + 5, y + 8, {
        width: col.width - 10,
        align: col.align,
        lineBreak: false,
      });
    });
  };

  drawTableHeader(cursorY);
  cursorY += headerHeight;

  const divisionGroups = groupRabItemsByDivision(detail.items);

  if (detail.items.length === 0) {
    doc
      .fontSize(9)
      .font("Helvetica")
      .fillColor("#64748b")
      .text("Belum ada item barang atau biaya pada RAB ini.", margin, cursorY + 12);
    cursorY += 32;
  } else {
    divisionGroups.forEach((group, groupIdx) => {
      const groupHeaderHeight = 22;
      if (cursorY + groupHeaderHeight + 24 > doc.page.height - margin - 40) {
        doc.addPage();
        cursorY = margin;
        drawTableHeader(cursorY);
        cursorY += headerHeight;
      }

      doc.rect(margin, cursorY, pageWidth, groupHeaderHeight).fill("#eff6ff");
      doc
        .fontSize(8.5)
        .font("Helvetica-Bold")
        .fillColor("#0f2b5c")
        .text(
          `DIVISI ${groupIdx + 1}: ${group.divisionName.toUpperCase()} (${group.items.length} item)`,
          margin + 8,
          cursorY + 6,
          { width: pageWidth - 150, ellipsis: true, lineBreak: false },
        )
        .text(formatCurrencyText(group.subtotal, currency), margin + pageWidth - 140, cursorY + 6, {
          width: 132,
          align: "right",
          lineBreak: false,
        });
      doc
        .moveTo(margin, cursorY + groupHeaderHeight)
        .lineTo(margin + pageWidth, cursorY + groupHeaderHeight)
        .strokeColor("#bfdbfe")
        .lineWidth(0.75)
        .stroke();
      cursorY += groupHeaderHeight;

      group.items.forEach((item, idx) => {
        const values = [
          String(idx + 1),
          item.sectionName || "-",
          item.name,
          formatNumberText(item.volume),
          item.unitSnapshot || "-",
          formatCurrencyText(item.unitPriceSnapshot, currency),
          formatCurrencyText(item.subtotal, currency),
        ];

        doc.fontSize(8.2).font("Helvetica");
        const catHeight = doc.heightOfString(values[1] ?? "-", { width: cols[1]!.width - 10 });
        const nameHeight = doc.heightOfString(values[2] ?? "-", { width: cols[2]!.width - 10 });
        const rowHeight = Math.max(24, Math.ceil(Math.max(catHeight, nameHeight)) + 12);

        if (cursorY + rowHeight > doc.page.height - margin - 40) {
          doc.addPage();
          cursorY = margin;
          drawTableHeader(cursorY);
          cursorY += headerHeight;
        }

        if (idx % 2 === 1) {
          doc.rect(margin, cursorY, pageWidth, rowHeight).fill("#f8fafc");
        }

        values.forEach((val, colIdx) => {
          const col = cols[colIdx]!;
          const isTotalCol = colIdx === cols.length - 1;
          doc
            .fontSize(8.2)
            .font(isTotalCol ? "Helvetica-Bold" : "Helvetica")
            .fillColor(isTotalCol ? "#0f2b5c" : "#0f172a")
            .text(val, (colStarts[colIdx] ?? margin) + 5, cursorY + 6, {
              width: col.width - 10,
              align: col.align,
            });
        });

        doc
          .moveTo(margin, cursorY + rowHeight)
          .lineTo(margin + pageWidth, cursorY + rowHeight)
          .strokeColor("#e2e8f0")
          .lineWidth(0.5)
          .stroke();

        cursorY += rowHeight;
      });

      const subBarHeight = 20;
      if (cursorY + subBarHeight > doc.page.height - margin - 40) {
        doc.addPage();
        cursorY = margin;
        drawTableHeader(cursorY);
        cursorY += headerHeight;
      }
      doc.rect(margin, cursorY, pageWidth, subBarHeight).fill("#f1f5f9");
      doc
        .fontSize(8)
        .font("Helvetica-Bold")
        .fillColor("#334155")
        .text(`Subtotal ${group.divisionName}`, margin + 8, cursorY + 5, {
          width: pageWidth - 150,
          align: "right",
          lineBreak: false,
        })
        .fillColor("#0f2b5c")
        .text(formatCurrencyText(group.subtotal, currency), margin + pageWidth - 140, cursorY + 5, {
          width: 132,
          align: "right",
          lineBreak: false,
        });
      cursorY += subBarHeight;
    });
  }

  // Summary Box (Right-aligned)
  const summaryLines: Array<{ label: string; value: number }> = [
    { label: "Subtotal Kebutuhan", value: detail.subtotal },
  ];
  if (detail.overheadPercent > 0 || detail.overheadAmount > 0) {
    summaryLines.push({ label: `Overhead (${detail.overheadPercent}%)`, value: detail.overheadAmount });
  }
  if (detail.profitPercent > 0 || detail.profitAmount > 0) {
    summaryLines.push({ label: `Profit (${detail.profitPercent}%)`, value: detail.profitAmount });
  }
  if (detail.additionalCostsTotal > 0) {
    summaryLines.push({ label: "Biaya Tambahan", value: detail.additionalCostsTotal });
  }
  if (detail.taxPercent > 0 || detail.taxAmount > 0) {
    summaryLines.push({ label: `Pajak / PPN (${detail.taxPercent}%)`, value: detail.taxAmount });
  }

  const summaryBoxWidth = 250;
  const summaryBoxX = margin + pageWidth - summaryBoxWidth;
  const summaryRowsHeight = summaryLines.length * 18 + 38;

  if (cursorY + summaryRowsHeight + 24 > doc.page.height - margin - 20) {
    doc.addPage();
    cursorY = margin;
  }

  cursorY += 16;
  doc
    .roundedRect(summaryBoxX, cursorY, summaryBoxWidth, summaryRowsHeight, 6)
    .fillAndStroke("#f8fafc", "#cbd5e1");

  let lineY = cursorY + 10;
  for (const row of summaryLines) {
    doc
      .fontSize(8.5)
      .font("Helvetica")
      .fillColor("#475569")
      .text(row.label, summaryBoxX + 12, lineY, { width: 120, lineBreak: false });
    doc
      .fontSize(8.5)
      .font("Helvetica-Bold")
      .fillColor("#0f172a")
      .text(formatCurrencyText(row.value, currency), summaryBoxX + 128, lineY, {
        width: summaryBoxWidth - 140,
        align: "right",
        lineBreak: false,
      });
    lineY += 18;
  }

  // Highlighted Grand Total Row
  const totalBarY = cursorY + summaryRowsHeight - 28;
  doc.rect(summaryBoxX, totalBarY, summaryBoxWidth, 28).fill("#0f2b5c");
  doc
    .fontSize(9)
    .font("Helvetica-Bold")
    .fillColor("#ffffff")
    .text("TOTAL ESTIMASI RAB", summaryBoxX + 12, totalBarY + 9, {
      width: 120,
      lineBreak: false,
    })
    .text(formatCurrencyText(detail.grandTotal, currency), summaryBoxX + 128, totalBarY + 9, {
      width: summaryBoxWidth - 140,
      align: "right",
      lineBreak: false,
    });

  drawPdfPageFooters(doc, margin);
  doc.end();
  return bufferPromise;
}

export async function generateSingleRabExcelBuffer(detail: RabDetail): Promise<Buffer> {
  const company = detail.companySnapshot ?? {
    companyName: "RAB Management System",
    address: "-",
    phone: "-",
    email: "-",
    currency: "IDR",
  };
  const currency = company.currency || "IDR";
  const currencyFmt = currency === "IDR" ? '"Rp "#,##0' : `"${currency} "#,##0`;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "RAB Management System";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(
    sanitizeSheetName(`RAB ${detail.project?.code || detail.documentNumber}`, "RAB"),
    {
      views: [{ state: "frozen", ySplit: 8, showGridLines: true }],
      pageSetup: {
        paperSize: 9,
        orientation: "portrait",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    },
  );

  // Set proportional column widths (A..G)
  sheet.columns = [
    { key: "no", width: 7 },
    { key: "category", width: 24 },
    { key: "name", width: 42 },
    { key: "volume", width: 12 },
    { key: "unit", width: 12 },
    { key: "unitPrice", width: 20 },
    { key: "subtotal", width: 22 },
  ];

  // Row 1: Company Name
  const r1 = sheet.addRow([company.companyName || "RAB Management System"]);
  sheet.mergeCells("A1:G1");
  r1.height = 26;
  r1.getCell(1).font = { name: "Calibri", bold: true, size: 15, color: { argb: "FF0F2B5C" } };
  r1.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

  // Row 2: Company Contact Line + Accent Bottom Border
  const addressText =
    company.address && company.address !== "Belum diisi" ? company.address : "Kantor Perusahaan";
  const r2 = sheet.addRow([
    `${addressText}  |  Telp: ${company.phone || "-"}  |  Email: ${company.email || "-"}`,
  ]);
  sheet.mergeCells("A2:G2");
  r2.height = 18;
  r2.getCell(1).font = { name: "Calibri", size: 9.5, color: { argb: "FF475569" } };
  r2.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
  for (let c = 1; c <= 7; c += 1) {
    r2.getCell(c).border = { bottom: { style: "medium", color: { argb: "FF1D4ED8" } } };
  }

  // Row 3: Document Banner
  const r3 = sheet.addRow(["RENCANA ANGGARAN BIAYA (RAB)"]);
  sheet.mergeCells("A3:G3");
  r3.height = 24;
  r3.getCell(1).font = { name: "Calibri", bold: true, size: 12, color: { argb: "FF0F2B5C" } };
  r3.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF6FF" } };
  r3.getCell(1).alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  // Rows 4-6: Metadata Block
  const rabLabel = detail.project
    ? `${detail.project.code} — ${detail.project.name}`
    : detail.title;
  const requesterLabel = detail.project
    ? `${detail.project.ownerName} (PIC: ${detail.project.picName})`
    : "-";
  const periodLabel = detail.project
    ? `${detail.project.startDate} s/d ${detail.project.targetEndDate}`
    : detail.documentDate;

  const metaRows: Array<[string, string, string, string]> = [
    ["Nama RAB", rabLabel, "No. Dokumen", detail.documentNumber],
    ["Lokasi / Ruangan", detail.project?.location || "-", "Divisi & PIC", requesterLabel],
    ["Periode", periodLabel, "Tanggal Cetak", detail.documentDate],
  ];

  metaRows.forEach(([l1, v1, l2, v2], offset) => {
    const rowNum = 4 + offset;
    const row = sheet.addRow([l1, "", v1, "", l2, v2, ""]);
    sheet.mergeCells(`A${rowNum}:B${rowNum}`);
    sheet.mergeCells(`C${rowNum}:D${rowNum}`);
    sheet.mergeCells(`F${rowNum}:G${rowNum}`);
    row.height = 20;

    for (let c = 1; c <= 7; c += 1) {
      const cell = row.getCell(c);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      cell.border = CARD_BORDER;
      cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    }
    row.getCell(1).font = { name: "Calibri", bold: true, size: 9.5, color: { argb: "FF475569" } };
    row.getCell(3).font = { name: "Calibri", bold: offset === 0, size: 10, color: { argb: "FF0F172A" } };
    row.getCell(5).font = { name: "Calibri", bold: true, size: 9.5, color: { argb: "FF475569" } };
    row.getCell(6).font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
  });

  // Row 7: Spacer
  sheet.addRow([]).height = 10;

  // Row 8: Table Header
  const headers = [
    "No",
    "Kategori",
    "Uraian Barang / Kebutuhan",
    "Volume",
    "Satuan",
    "Harga Satuan",
    "Jumlah Harga",
  ];
  const headerAligns: Array<"center" | "left" | "right"> = [
    "center",
    "left",
    "left",
    "right",
    "center",
    "right",
    "right",
  ];
  const headerRow = sheet.addRow(headers);
  headerRow.height = 26;
  headerRow.eachCell((cell, colNumber) => {
    cell.font = { name: "Calibri", bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2B5C" } };
    cell.alignment = {
      vertical: "middle",
      horizontal: headerAligns[colNumber - 1] ?? "left",
      wrapText: true,
    };
    cell.border = THIN_BORDER;
  });

  // Data Rows grouped by Division (starting at row 9)
  const firstDataRow = 9;
  const divisionGroups = groupRabItemsByDivision(detail.items);
  const divisionSubtotalRows: Array<{
    divisionName: string;
    itemCount: number;
    subtotalRowNumber: number;
    subtotal: number;
  }> = [];

  if (detail.items.length === 0) {
    const emptyRow = sheet.addRow(["Belum ada item barang atau biaya pada RAB ini."]);
    sheet.mergeCells(`A${firstDataRow}:G${firstDataRow}`);
    emptyRow.height = 24;
    emptyRow.getCell(1).font = { name: "Calibri", italic: true, size: 10, color: { argb: "FF64748B" } };
    emptyRow.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
  } else {
    divisionGroups.forEach((group, groupIdx) => {
      const divHeader = sheet.addRow([
        `DIVISI ${groupIdx + 1}: ${group.divisionName.toUpperCase()} (${group.items.length} item)`,
      ]);
      sheet.mergeCells(`A${divHeader.number}:G${divHeader.number}`);
      divHeader.height = 22;
      for (let c = 1; c <= 7; c += 1) {
        const cell = divHeader.getCell(c);
        cell.font = { name: "Calibri", bold: true, size: 10, color: { argb: "FF0F2B5C" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF6FF" } };
        cell.border = THIN_BORDER;
      }
      divHeader.getCell(1).alignment = { vertical: "middle", horizontal: "left", indent: 1 };

      let groupFirstItemRow = 0;
      let groupLastItemRow = 0;

      group.items.forEach((item, idx) => {
        const dataRow = sheet.addRow([
          idx + 1,
          item.sectionName || "-",
          item.name,
          item.volume,
          item.unitSnapshot || "-",
          item.unitPriceSnapshot,
          { formula: `D${sheet.rowCount + 1}*F${sheet.rowCount + 1}`, result: item.subtotal },
        ]);
        const rNum = dataRow.number;
        dataRow.getCell(7).value = { formula: `D${rNum}*F${rNum}`, result: item.subtotal };

        if (groupFirstItemRow === 0) groupFirstItemRow = rNum;
        groupLastItemRow = rNum;

        const lineEstimate = Math.max(
          Math.ceil((item.name?.length ?? 0) / 38),
          Math.ceil((item.sectionName?.length ?? 0) / 20),
          1,
        );
        dataRow.height = Math.max(22, lineEstimate * 16 + 6);

        const isOdd = idx % 2 === 1;
        dataRow.eachCell((cell, colNumber) => {
          const isTotalCol = colNumber === 7;
          cell.font = {
            name: "Calibri",
            bold: isTotalCol,
            size: 10,
            color: { argb: isTotalCol ? "FF0F2B5C" : "FF0F172A" },
          };
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: isOdd ? "FFF8FAFC" : "FFFFFFFF" },
          };
          cell.border = THIN_BORDER;
          cell.alignment = {
            vertical: "middle",
            horizontal: headerAligns[colNumber - 1] ?? "left",
            wrapText: colNumber === 2 || colNumber === 3,
          };
        });
        dataRow.getCell(4).numFmt = "#,##0.##";
        dataRow.getCell(6).numFmt = currencyFmt;
        dataRow.getCell(7).numFmt = currencyFmt;
      });

      const subRow = sheet.addRow([
        "",
        "",
        `Subtotal ${group.divisionName}`,
        "",
        "",
        "",
        { formula: `SUM(G${groupFirstItemRow}:G${groupLastItemRow})`, result: group.subtotal },
      ]);
      sheet.mergeCells(`C${subRow.number}:F${subRow.number}`);
      subRow.height = 21;
      for (let c = 1; c <= 7; c += 1) {
        const cell = subRow.getCell(c);
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
        cell.border = THIN_BORDER;
      }
      subRow.getCell(3).font = { name: "Calibri", bold: true, size: 9.5, color: { argb: "FF334155" } };
      subRow.getCell(3).alignment = { vertical: "middle", horizontal: "right" };
      subRow.getCell(7).font = { name: "Calibri", bold: true, size: 10, color: { argb: "FF0F2B5C" } };
      subRow.getCell(7).alignment = { vertical: "middle", horizontal: "right" };
      subRow.getCell(7).numFmt = currencyFmt;

      divisionSubtotalRows.push({
        divisionName: group.divisionName,
        itemCount: group.items.length,
        subtotalRowNumber: subRow.number,
        subtotal: group.subtotal,
      });
    });
  }

  sheet.addRow([]).height = 8;

  // Summary Block (Right-aligned across E..G)
  const subtotalFormula: number | ExcelJS.CellFormulaValue =
    divisionSubtotalRows.length > 0
      ? {
          formula: `SUM(${divisionSubtotalRows.map((d) => `G${d.subtotalRowNumber}`).join(",")})`,
          result: detail.subtotal,
        }
      : detail.subtotal;

  const summaryRows: Array<{
    label: string;
    value: number | ExcelJS.CellFormulaValue;
    isGrandTotal?: boolean;
  }> = [{ label: "Subtotal Kebutuhan", value: subtotalFormula }];

  if (detail.overheadPercent > 0 || detail.overheadAmount > 0) {
    summaryRows.push({ label: `Overhead (${detail.overheadPercent}%)`, value: detail.overheadAmount });
  }
  if (detail.profitPercent > 0 || detail.profitAmount > 0) {
    summaryRows.push({ label: `Profit (${detail.profitPercent}%)`, value: detail.profitAmount });
  }
  if (detail.additionalCostsTotal > 0) {
    summaryRows.push({ label: "Biaya Tambahan", value: detail.additionalCostsTotal });
  }
  if (detail.taxPercent > 0 || detail.taxAmount > 0) {
    summaryRows.push({ label: `Pajak / PPN (${detail.taxPercent}%)`, value: detail.taxAmount });
  }
  summaryRows.push({
    label: "TOTAL ESTIMASI RAB",
    value: detail.items.length > 0 && summaryRows.length === 1 ? subtotalFormula : detail.grandTotal,
    isGrandTotal: true,
  });

  for (const s of summaryRows) {
    const sRow = sheet.addRow(["", "", "", "", s.label, "", s.value]);
    sheet.mergeCells(`E${sRow.number}:F${sRow.number}`);
    sRow.height = s.isGrandTotal ? 26 : 21;

    const labelCell = sRow.getCell(5);
    const joinCell = sRow.getCell(6);
    const valCell = sRow.getCell(7);

    labelCell.font = {
      name: "Calibri",
      bold: Boolean(s.isGrandTotal),
      size: s.isGrandTotal ? 10.5 : 10,
      color: { argb: s.isGrandTotal ? "FFFFFFFF" : "FF475569" },
    };
    valCell.font = {
      name: "Calibri",
      bold: true,
      size: s.isGrandTotal ? 11 : 10,
      color: { argb: s.isGrandTotal ? "FFFFFFFF" : "FF0F172A" },
    };

    const bgColor = s.isGrandTotal ? "FF0F2B5C" : "FFF8FAFC";
    [labelCell, joinCell, valCell].forEach((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgColor } };
      cell.border = CARD_BORDER;
    });
    labelCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    valCell.alignment = { vertical: "middle", horizontal: "right" };
    valCell.numFmt = currencyFmt;
  }

  // Sheet 2: Rekapitulasi Anggaran per Divisi
  if (divisionSubtotalRows.length > 0) {
    const recapSheet = workbook.addWorksheet("Rekapitulasi Divisi", {
      views: [{ state: "frozen", ySplit: 3, showGridLines: true }],
    });
    recapSheet.columns = [
      { key: "no", width: 8 },
      { key: "division", width: 38 },
      { key: "itemCount", width: 14 },
      { key: "subtotal", width: 22 },
      { key: "share", width: 16 },
    ];
    const titleRow = recapSheet.addRow([`REKAPITULASI ANGGARAN PER DIVISI — ${rabLabel}`]);
    recapSheet.mergeCells("A1:E1");
    titleRow.height = 24;
    titleRow.getCell(1).font = { name: "Calibri", bold: true, size: 12, color: { argb: "FF0F2B5C" } };
    recapSheet.addRow([]).height = 8;

    const recapHeader = recapSheet.addRow(["No", "Divisi / Kelompok Pekerjaan", "Jumlah Item", "Subtotal Biaya", "Porsi (%)"]);
    recapHeader.height = 24;
    recapHeader.eachCell((cell, colNumber) => {
      cell.font = { name: "Calibri", bold: true, size: 10, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2B5C" } };
      cell.alignment = {
        vertical: "middle",
        horizontal: colNumber === 1 || colNumber === 3 ? "center" : colNumber >= 4 ? "right" : "left",
      };
      cell.border = THIN_BORDER;
    });

    const totalBase = detail.subtotal > 0 ? detail.subtotal : 1;
    divisionSubtotalRows.forEach((div, idx) => {
      const r = recapSheet.addRow([
        idx + 1,
        div.divisionName,
        div.itemCount,
        div.subtotal,
        div.subtotal / totalBase,
      ]);
      r.height = 21;
      r.eachCell((cell, colNumber) => {
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
        cell.border = THIN_BORDER;
        cell.alignment = {
          vertical: "middle",
          horizontal: colNumber === 1 || colNumber === 3 ? "center" : colNumber >= 4 ? "right" : "left",
        };
      });
      r.getCell(4).numFmt = currencyFmt;
      r.getCell(5).numFmt = "0.0%";
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
