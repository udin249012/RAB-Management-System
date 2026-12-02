import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import type { RabDetail, ReportColumn, ReportDataset } from "@rab/shared-types";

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

export async function generateReportExcelBuffer(dataset: ReportDataset): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(dataset.title.slice(0, 30));

  sheet.addRow([dataset.companySnapshot.companyName]).font = { bold: true, size: 14 };
  sheet.addRow([
    `${dataset.companySnapshot.address} | Telp: ${dataset.companySnapshot.phone} | Email: ${dataset.companySnapshot.email}`,
  ]);
  sheet.addRow([dataset.title]).font = { bold: true, size: 12 };
  sheet.addRow([
    `No. Laporan: ${dataset.documentNumber}`,
    `Tanggal: ${dataset.generatedAt.slice(0, 10)}`,
  ]);
  sheet.addRow([]);

  const headerRow = sheet.addRow(dataset.columns.map((c) => c.label));
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D4ED8" } };
  });

  for (const row of dataset.rows) {
    sheet.addRow(dataset.columns.map((c) => row[c.key] ?? "-"));
  }

  if (dataset.summaryTotals.length > 0) {
    sheet.addRow([]);
    sheet.addRow(["RINGKASAN TOTAL"]).font = { bold: true };
    for (const total of dataset.summaryTotals) {
      sheet.addRow([total.label, total.value]);
    }
  }

  dataset.columns.forEach((col, idx) => {
    const column = sheet.getColumn(idx + 1);
    column.width = Math.max(col.label.length + 6, 18);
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

  if (detail.items.length === 0) {
    doc
      .fontSize(9)
      .font("Helvetica")
      .fillColor("#64748b")
      .text("Belum ada item barang atau biaya pada RAB ini.", margin, cursorY + 12);
    cursorY += 32;
  } else {
    detail.items.forEach((item, idx) => {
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

  const dataset: ReportDataset = {
    reportType: "rab",
    title: `RENCANA ANGGARAN BIAYA (RAB) — ${detail.title}`,
    documentNumber: detail.documentNumber,
    generatedAt: detail.documentDate,
    companySnapshot: company,
    filtersApplied: {
      RAB: detail.project ? `${detail.project.code} - ${detail.project.name}` : detail.projectId,
      Lokasi: detail.project?.location ?? "-",
      "Divisi Pemohon": detail.project?.ownerName ?? "-",
      PIC: detail.project?.picName ?? "-",
    },
    columns: [
      { key: "no", label: "No", format: "number" },
      { key: "sectionName", label: "Kategori", format: "text" },
      { key: "name", label: "Uraian Barang / Kebutuhan", format: "text" },
      { key: "volume", label: "Volume", format: "number" },
      { key: "unit", label: "Satuan", format: "text" },
      { key: "unitPrice", label: "Harga Satuan", format: "currency" },
      { key: "subtotal", label: "Jumlah Harga", format: "currency" },
    ],
    rows: detail.items.map((item, idx) => ({
      no: idx + 1,
      sectionName: item.sectionName,
      name: item.name,
      volume: item.volume,
      unit: item.unitSnapshot,
      unitPrice: item.unitPriceSnapshot,
      subtotal: item.subtotal,
    })),
    summaryTotals: [
      { label: "Subtotal Kebutuhan", value: detail.subtotal, format: "currency" },
      ...(detail.overheadPercent > 0 || detail.overheadAmount > 0
        ? [
            {
              label: `Overhead (${detail.overheadPercent}%)`,
              value: detail.overheadAmount,
              format: "currency" as const,
            },
          ]
        : []),
      ...(detail.profitPercent > 0 || detail.profitAmount > 0
        ? [
            {
              label: `Profit (${detail.profitPercent}%)`,
              value: detail.profitAmount,
              format: "currency" as const,
            },
          ]
        : []),
      ...(detail.additionalCostsTotal > 0
        ? [
            {
              label: "Biaya Tambahan",
              value: detail.additionalCostsTotal,
              format: "currency" as const,
            },
          ]
        : []),
      ...(detail.taxPercent > 0 || detail.taxAmount > 0
        ? [
            {
              label: `Pajak / PPN (${detail.taxPercent}%)`,
              value: detail.taxAmount,
              format: "currency" as const,
            },
          ]
        : []),
      { label: "TOTAL ESTIMASI RAB", value: detail.grandTotal, format: "currency" },
    ],
  };

  return generateReportExcelBuffer(dataset);
}
