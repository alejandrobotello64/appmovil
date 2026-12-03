import { jsPDF } from "jspdf";
import {
  drawBrandedFooter,
  drawBrandedHeader,
  drawCompanySealBlock,
} from "@/lib/brand/pdf";
import { deliverPdf } from "@/lib/print/open-pdf";
import {
  loadQuoteKitContents,
  quoteKitContentBlocks,
  quoteKitItemReference,
  type QuoteKitContentItem,
} from "./kit-contents";
import {
  lineAmount,
  lineDiscountAmount,
  lineDiscountLabel,
  lineGrossAmount,
  lineHasDiscount,
  quoteLineIdentity,
  type Quote,
} from "./types";

function money(value: number) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 2,
  }).format(value || 0);
}

function formatDate(value: string) {
  if (!value) return "—";
  const [y, m, d] = value.split("-");
  if (!y || !m || !d) return value;
  return `${d}/${m}/${y}`;
}

function formatQuantity(value: number) {
  return new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 }).format(value || 0);
}

/** Genera y descarga el PDF comercial de una cotización; los kits salen con su contenido. */
export async function downloadQuotePdf(quote: Quote) {
  const kitContents = await loadQuoteKitContents(quote.lines);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = await drawBrandedHeader(doc, {
    title: "Cotización comercial",
    folio: quote.folio,
    rightLines: [
      `Fecha: ${formatDate(quote.quoteDate)}`,
      quote.validUntil ? `Vigencia: ${formatDate(quote.validUntil)}` : "",
    ].filter(Boolean),
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(30, 30, 30);
  doc.text(quote.title || "Cotización de productos y servicios", margin, y);
  y += 8;

  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("Cliente", margin, y);
  doc.text("Contacto / vendedor", pageW / 2, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(50, 50, 50);

  const leftBlock = [
    quote.clientName || "—",
    [quote.city, quote.state].filter(Boolean).join(", ") || undefined,
  ].filter(Boolean) as string[];
  const rightBlock = [
    quote.contactName ? `At'n: ${quote.contactName}` : undefined,
    quote.contactEmail || undefined,
    quote.contactPhone || undefined,
    quote.salesperson ? `Vendedor: ${quote.salesperson}` : undefined,
  ].filter(Boolean) as string[];

  const blockLines = Math.max(leftBlock.length, rightBlock.length, 1);
  for (let i = 0; i < blockLines; i++) {
    if (leftBlock[i]) doc.text(leftBlock[i], margin, y + i * 4.5);
    if (rightBlock[i]) doc.text(rightBlock[i], pageW / 2, y + i * 4.5);
  }
  y += blockLines * 4.5 + 6;

  const hasLineDiscounts = quote.lines.some(lineHasDiscount);
  const colX = hasLineDiscounts
    ? {
        n: margin,
        desc: margin + 10,
        qty: pageW - margin - 80,
        price: pageW - margin - 56,
        disc: pageW - margin - 32,
        amount: pageW - margin,
      }
    : {
        n: margin,
        desc: margin + 10,
        qty: pageW - margin - 62,
        price: pageW - margin - 40,
        disc: 0,
        amount: pageW - margin,
      };

  const pageBottom = doc.internal.pageSize.getHeight() - 18;
  const bodyStyle = () => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(40, 40, 40);
  };
  // La cantidad va alineada a la derecha: la descripción termina antes de la más ancha.
  bodyStyle();
  const qtyWidth = Math.max(
    8,
    ...quote.lines.map((line) => doc.getTextWidth(`${line.quantity} ${line.unit}`))
  );
  const descWidth = colX.qty - colX.desc - qtyWidth - 3;
  const detailStyle = () => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(90, 90, 90);
  };
  const drawTableHeader = () => {
    doc.setFillColor(245, 247, 252);
    doc.rect(margin, y - 4, pageW - margin * 2, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(60, 60, 60);
    doc.text("#", colX.n, y);
    doc.text("Descripción", colX.desc, y);
    doc.text("Cant.", colX.qty, y, { align: "right" });
    doc.text("P. unit.", colX.price, y, { align: "right" });
    if (hasLineDiscounts) doc.text("Desc.", colX.disc, y, { align: "right" });
    doc.text("Importe", colX.amount, y, { align: "right" });
    y += 6;
    bodyStyle();
  };
  /** Pasa a otra hoja si no cabe el bloque y repite el encabezado de la tabla. */
  const ensureRoom = (height: number) => {
    if (y + height <= pageBottom) return;
    doc.addPage();
    y = 20;
    drawTableHeader();
  };

  /** Renglones ya partidos de un componente del kit, para medirlo antes de dibujarlo. */
  const kitItemLayout = (item: QuoteKitContentItem, indent: number) => {
    const textX = colX.desc + indent + 15;
    const textWidth = descWidth - indent - 15;
    const reference = quoteKitItemReference(item);
    const detail = [item.note ? item.name : "", reference].filter(Boolean).join(" · ");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    const titleLines: string[] = doc.splitTextToSize(item.note || item.name || "—", textWidth);
    doc.setFontSize(7);
    const detailLines: string[] = detail ? doc.splitTextToSize(detail, textWidth) : [];
    return {
      textX,
      titleLines,
      detailLines,
      height: titleLines.length * 3.4 + detailLines.length * 3.1 + 1.4,
    };
  };
  const drawKitItem = (item: QuoteKitContentItem, indent: number) => {
    const layout = kitItemLayout(item, indent);
    ensureRoom(layout.height);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(50, 50, 50);
    doc.text(`${formatQuantity(item.quantity)} ${item.unit}`, colX.desc + indent, y);
    doc.text(layout.titleLines, layout.textX, y);
    if (layout.detailLines.length) {
      detailStyle();
      doc.text(layout.detailLines, layout.textX, y + layout.titleLines.length * 3.4);
    }
    y += layout.height;
  };
  const drawKitLabel = (text: string, indent: number, nextHeight: number) => {
    ensureRoom(4 + nextHeight);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(59, 70, 165);
    doc.text(text, colX.desc + indent, y);
    y += 4;
  };

  drawTableHeader();

  quote.lines.forEach((line, index) => {
    const identity = quoteLineIdentity(line);
    bodyStyle();
    const descLines: string[] = doc.splitTextToSize(line.description || "—", descWidth);
    doc.setFontSize(7);
    const metaLines: string[] = identity ? doc.splitTextToSize(identity, descWidth) : [];
    const lineHeight = metaLines.length
      ? descLines.length * 4 + metaLines.length * 3.5 + 1
      : Math.max(descLines.length * 4, 6);
    const blocks = quoteKitContentBlocks(kitContents.get(line.id) ?? []);
    const firstBlock = blocks[0];
    const firstItem =
      firstBlock?.kind === "item" ? firstBlock.item : firstBlock?.items[0];
    // El título del contenido no se queda solo al pie de la hoja.
    ensureRoom(
      lineHeight + 1 + (firstItem ? 9 + kitItemLayout(firstItem, 2).height : 0)
    );

    bodyStyle();
    doc.text(String(index + 1), colX.n, y);
    doc.text(descLines, colX.desc, y);
    doc.text(`${line.quantity} ${line.unit}`, colX.qty, y, { align: "right" });
    doc.text(money(line.unitPrice), colX.price, y, { align: "right" });
    if (hasLineDiscounts && lineHasDiscount(line)) {
      doc.text(lineDiscountLabel(line, money), colX.disc, y, { align: "right" });
    }
    doc.text(money(lineAmount(line)), colX.amount, y, { align: "right" });
    if (metaLines.length) {
      detailStyle();
      doc.text(metaLines, colX.desc, y + descLines.length * 4);
    }
    y += lineHeight + 1;

    if (blocks.length) {
      y += 1;
      drawKitLabel(
        "Contenido de cada kit",
        2,
        firstItem ? kitItemLayout(firstItem, 2).height : 0
      );
      for (const block of blocks) {
        if (block.kind === "item") {
          drawKitItem(block.item, 2);
          continue;
        }
        drawKitLabel(
          `${block.label}: una opción por kit`,
          2,
          kitItemLayout(block.items[0], 5).height
        );
        for (const item of block.items) drawKitItem(item, 5);
      }
      y += 2;
    }
  });

  bodyStyle();
  // Totales, notas y sello caben juntos o pasan a la hoja siguiente.
  if (y + 40 > pageBottom) {
    doc.addPage();
    y = 20;
  }
  y += 4;
  doc.setDrawColor(220, 220, 220);
  doc.line(margin, y, pageW - margin, y);
  y += 8;

  const totalsX = pageW - margin;
  const labelX = pageW - margin - 50;
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  if (hasLineDiscounts) {
    const listAmount = quote.lines.reduce((sum, line) => sum + lineGrossAmount(line), 0);
    const lineDiscounts = quote.lines.reduce((sum, line) => sum + lineDiscountAmount(line), 0);
    doc.text("Precio de lista", labelX, y, { align: "right" });
    doc.text(money(listAmount), totalsX, y, { align: "right" });
    y += 5;
    doc.text("Descuentos por partida", labelX, y, { align: "right" });
    doc.text(`- ${money(lineDiscounts)}`, totalsX, y, { align: "right" });
    y += 5;
  }
  doc.text("Subtotal", labelX, y, { align: "right" });
  doc.text(money(quote.subtotal + quote.discount), totalsX, y, {
    align: "right",
  });
  y += 5;
  if (quote.discount > 0) {
    doc.text(
      quote.discountPercent > 0
        ? `Descuento general (${quote.discountPercent}%)`
        : "Descuento general",
      labelX,
      y,
      { align: "right" }
    );
    doc.text(`- ${money(quote.discount)}`, totalsX, y, { align: "right" });
    y += 5;
  }
  doc.text(`IVA (${quote.taxRate}%)`, labelX, y, { align: "right" });
  doc.text(money(quote.taxAmount), totalsX, y, { align: "right" });
  y += 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(59, 70, 165);
  doc.text("Total", labelX, y, { align: "right" });
  doc.text(money(quote.total), totalsX, y, { align: "right" });

  if (quote.notes.trim()) {
    y += 12;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(40, 40, 40);
    doc.text("Notas / condiciones", margin, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(70, 70, 70);
    const noteLines = doc.splitTextToSize(quote.notes, pageW - margin * 2);
    doc.text(noteLines, margin, y);
    y += noteLines.length * 4 + 4;
  }

  await drawCompanySealBlock(doc, y + 10);
  drawBrandedFooter(
    doc,
    "Documento generado desde MAS · Cotización sujeta a disponibilidad y confirmación."
  );

  await deliverPdf(doc, `${quote.folio}.pdf`, "download");
}
