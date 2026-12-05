import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

// rows: array of objects; columns: [{key, label, width?}]
export function exportExcel(rows, columns, filename, meta = {}) {
  const data = rows.map(r => {
    const o = {};
    columns.forEach(c => { o[c.label] = r[c.key] ?? ''; });
    return o;
  });
  const ws = XLSX.utils.json_to_sheet(data, { header: columns.map(c => c.label) });
  const wscols = columns.map(c => ({ wch: c.width || 18 }));
  ws['!cols'] = wscols;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, (meta.sheetName || 'Report').slice(0, 31));
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function exportCSV(rows, columns, filename) {
  const header = columns.map(c => c.label);
  const lines = [header.join(',')];
  rows.forEach(r => {
    lines.push(columns.map(c => {
      const v = r[c.key] ?? '';
      const s = String(v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(','));
  });
  const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  downloadBlob(blob, `${filename}.csv`);
}

export function exportPDF(rows, columns, filename, meta = {}) {
  const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait' });
  const orgName = meta.orgName || '';
  const title = meta.title || 'Report';
  const subtitle = meta.subtitle || '';
  if (orgName) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(orgName, 14, 15);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(title, 14, orgName ? 22 : 15);
  if (subtitle) {
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(subtitle, 14, orgName ? 27 : 20);
    doc.setTextColor(0);
  }
  autoTable(doc, {
    head: [columns.map(c => c.label)],
    body: rows.map(r => columns.map(c => r[c.key] ?? '')),
    startY: orgName ? (subtitle ? 32 : 27) : (subtitle ? 25 : 22),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [34, 54, 90] },
    alternateRowStyles: { fillColor: [240, 244, 250] },
    didDrawPage: d => {
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(`Generated ${new Date().toLocaleString()}   Page ${doc.internal.getNumberOfPages()}`,
        14, doc.internal.pageSize.height - 6);
    }
  });
  doc.save(`${filename}.pdf`);
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
