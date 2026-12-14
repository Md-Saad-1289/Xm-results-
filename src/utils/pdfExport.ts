import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

export interface PdfExportOptions {
  html: string;
  filename: string;
  targetSelector: string;
  orientation?: 'portrait' | 'landscape';
  renderWidthPx?: number;
  marginMm?: number;
  repeatTableHeaderSelector?: string;
  tableBodySelector?: string;
}

/**
 * Renders standalone HTML inside an isolated offscreen iframe (avoiding parent
 * Tailwind v4 oklch CSS colors) and converts it into a multi-page A4 PDF file.
 */
export async function downloadHtmlAsPdf({
  html,
  filename,
  targetSelector,
  orientation = 'portrait',
  renderWidthPx = 794,
  marginMm = 10,
  repeatTableHeaderSelector,
  tableBodySelector
}: PdfExportOptions): Promise<void> {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = [
    'position:fixed',
    'left:-10000px',
    'top:0',
    `width:${renderWidthPx}px`,
    'height:1200px',
    'border:0',
    'opacity:1',
    'pointer-events:none',
    'z-index:-1'
  ].join(';');

  try {
    await new Promise<void>((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        reject(new Error('PDF রেন্ডার হতে বেশি সময় লাগছে'));
      }, 10000);

      iframe.onload = () => {
        window.clearTimeout(timeoutId);
        resolve();
      };
      iframe.onerror = () => {
        window.clearTimeout(timeoutId);
        reject(new Error('PDF কন্টেন্ট লোড করতে ব্যর্থ হয়েছে'));
      };

      iframe.srcdoc = html;
      document.body.appendChild(iframe);
    });

    const doc = iframe.contentDocument;
    if (!doc) {
      throw new Error('PDF ডকুমেন্ট তৈরি করা যায়নি');
    }

    try {
      const fonts = (doc as Document & { fonts?: FontFaceSet }).fonts;
      if (fonts?.ready) {
        await Promise.race([fonts.ready, new Promise(res => window.setTimeout(res, 2500))]);
      }
    } catch {
      // Fallback to system Bengali fonts if web fonts fail
    }

    await new Promise(res => window.setTimeout(res, 100));

    const initialTarget = (doc.querySelector(targetSelector) || doc.body) as HTMLElement | null;
    if (!initialTarget) {
      throw new Error('PDF টার্গেট এলিমেন্ট পাওয়া যায়নি');
    }

    const effectiveWidthPx = Math.max(
      renderWidthPx,
      initialTarget.scrollWidth || 0,
      doc.documentElement?.scrollWidth || 0
    );
    if (effectiveWidthPx > renderWidthPx) {
      iframe.style.width = `${effectiveWidthPx}px`;
      await new Promise(res => window.requestAnimationFrame(() => res(undefined)));
    }

    const fullHeight = Math.max(
      doc.documentElement?.scrollHeight || 0,
      doc.body?.scrollHeight || 0,
      800
    );
    iframe.style.height = `${fullHeight + 40}px`;

    await new Promise(res => window.requestAnimationFrame(() => res(undefined)));

    const targetEl = (doc.querySelector(targetSelector) || doc.body) as HTMLElement | null;
    if (!targetEl) {
      throw new Error('PDF টার্গেট এলিমেন্ট পাওয়া যায়নি');
    }

    const targetRect = targetEl.getBoundingClientRect();
    const breakElements = Array.from(
      targetEl.querySelectorAll('tr, .summary-strip, .signatures, .summary-grid, .footer-note')
    );
    const cssBreakOffsets = breakElements
      .map(el => el.getBoundingClientRect().bottom - targetRect.top)
      .filter(y => y > 0 && y < targetRect.height);

    let theadTopDom = 0;
    let theadHeightDom = 0;
    let tbodyBottomDom = 0;

    if (repeatTableHeaderSelector) {
      const theadEl = targetEl.querySelector(repeatTableHeaderSelector) as HTMLElement | null;
      if (theadEl) {
        const theadRect = theadEl.getBoundingClientRect();
        theadTopDom = Math.max(0, theadRect.top - targetRect.top);
        theadHeightDom = Math.max(0, theadRect.height);
      }
    }

    if (tableBodySelector) {
      const tbodyEl = targetEl.querySelector(tableBodySelector) as HTMLElement | null;
      if (tbodyEl) {
        const tbodyRect = tbodyEl.getBoundingClientRect();
        tbodyBottomDom = Math.max(0, tbodyRect.bottom - targetRect.top);
      }
    }

    const canvas = await html2canvas(targetEl, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: effectiveWidthPx,
      windowHeight: fullHeight + 40,
      scrollX: 0,
      scrollY: 0
    });

    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format: 'a4',
      compress: true
    });

    const pageWidthMm = pdf.internal.pageSize.getWidth();
    const pageHeightMm = pdf.internal.pageSize.getHeight();
    const contentWidthMm = pageWidthMm - marginMm * 2;
    const contentHeightMm = pageHeightMm - marginMm * 2;

    const pxPerMm = canvas.width / contentWidthMm;
    const maxPageHeightPx = Math.floor(contentHeightMm * pxPerMm);
    const scaleRatio = targetRect.height > 0 ? canvas.height / targetRect.height : 2;
    const canvasBreaks = cssBreakOffsets
      .map(y => Math.round(y * scaleRatio))
      .sort((a, b) => a - b);

    const theadTopPx = Math.round(theadTopDom * scaleRatio);
    const theadHeightPx = Math.round(theadHeightDom * scaleRatio);
    const tbodyBottomPx = tbodyBottomDom > 0 ? Math.round(tbodyBottomDom * scaleRatio) : canvas.height;

    if (canvas.height <= maxPageHeightPx) {
      const imgHeightMm = canvas.height / pxPerMm;
      pdf.addImage(
        canvas.toDataURL('image/png'),
        'PNG',
        marginMm,
        marginMm,
        contentWidthMm,
        imgHeightMm,
        undefined,
        'FAST'
      );
    } else {
      let yStart = 0;
      let pageIndex = 0;

      while (yStart < canvas.height) {
        const shouldPrependHeader =
          pageIndex > 0 &&
          theadHeightPx > 0 &&
          theadHeightPx < maxPageHeightPx * 0.4 &&
          yStart < tbodyBottomPx;

        const headerOffsetPx = shouldPrependHeader ? theadHeightPx : 0;
        const availableBodyHeightPx = Math.max(100, maxPageHeightPx - headerOffsetPx);
        const maxEnd = yStart + availableBodyHeightPx;
        let yEnd: number;

        if (maxEnd >= canvas.height) {
          yEnd = canvas.height;
        } else {
          const minPreferredY = yStart + Math.floor(availableBodyHeightPx * 0.45);
          let bestBreak = -1;
          for (const b of canvasBreaks) {
            if (b > minPreferredY && b <= maxEnd) {
              bestBreak = b;
            }
          }
          yEnd = bestBreak > yStart ? bestBreak : maxEnd;
        }

        const bodySliceHeightPx = Math.max(1, yEnd - yStart);
        const totalSliceHeightPx = headerOffsetPx + bodySliceHeightPx;

        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = totalSliceHeightPx;

        const ctx = sliceCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);

          if (shouldPrependHeader) {
            ctx.drawImage(
              canvas,
              0,
              theadTopPx,
              canvas.width,
              theadHeightPx,
              0,
              0,
              canvas.width,
              theadHeightPx
            );
          }

          ctx.drawImage(
            canvas,
            0,
            yStart,
            canvas.width,
            bodySliceHeightPx,
            0,
            headerOffsetPx,
            canvas.width,
            bodySliceHeightPx
          );
        }

        if (pageIndex > 0) {
          pdf.addPage();
        }

        const sliceHeightMm = totalSliceHeightPx / pxPerMm;
        pdf.addImage(
          sliceCanvas.toDataURL('image/png'),
          'PNG',
          marginMm,
          marginMm,
          contentWidthMm,
          sliceHeightMm,
          undefined,
          'FAST'
        );

        yStart = yEnd;
        pageIndex += 1;
      }
    }

    const safeFilename = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
    pdf.save(safeFilename);
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}
