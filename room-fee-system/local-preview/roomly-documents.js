/* Roomly document exports. Runs from a local file or a static host. */
const roomlyDocuments = (() => {
  const scriptRoot = new URL('.', document.currentScript.src);
  const pendingLibraries = new Map();
  function loadLibrary(file) {
    if (!pendingLibraries.has(file)) {
      const loading = new Promise((resolve,reject) => {
        const script = document.createElement('script');
        script.src = new URL('document-vendor/' + file, scriptRoot).href;
        script.onload = resolve;
        script.onerror = () => reject(new Error('โหลดเครื่องมือแปลงเอกสารไม่ได้'));
        document.head.append(script);
      });
      pendingLibraries.set(file, loading);
      loading.catch(() => pendingLibraries.delete(file));
    }
    return pendingLibraries.get(file);
  }

  function save(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  function fromDataUrl(url) {
    const parts = /^data:[^,]*;base64,([a-z0-9+/=\s]+)$/i.exec(url || '');
    if (!parts) throw new Error('ไม่พบข้อมูลไฟล์เอกสาร');
    return Uint8Array.from(atob(parts[1]), letter => letter.charCodeAt(0));
  }

  function canvasPage(width = 1190, height = 1684) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#171717';
    return {canvas, context};
  }

  function getImage(url) {
    return new Promise((resolve,reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('เปิดรูปภาพของเอกสารไม่ได้'));
      image.src = url;
    });
  }

  function fitImage(context, image, x, y, maxWidth, maxHeight) {
    const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
    const width = image.width * scale, height = image.height * scale;
    context.drawImage(image,x+(maxWidth-width)/2,y+(maxHeight-height)/2,width,height);
  }

  // PDF pages embed a raster image from the browser so Thai text and signatures keep their appearance.
  function pdfFromPages(pages) {
    const encoder = new TextEncoder(), parts = [], offsets = [0];
    let length = 0;
    function append(value) {
      const bytes = typeof value === 'string' ? encoder.encode(value) : value;
      parts.push(bytes);
      length += bytes.length;
    }
    function object(id, body, stream) {
      offsets[id] = length;
      append(id + ' 0 obj\n' + body + '\n');
      if (stream) {
        append('stream\n');
        append(stream);
        append('\nendstream\n');
      }
      append('endobj\n');
    }
    append('%PDF-1.4\n');
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' +
      pages.map((_,index) => (3 + index * 3) + ' 0 R').join(' ') + '] >>');
    pages.forEach((canvas,index) => {
      const pageId = 3 + index * 3, imageId = pageId + 1, contentId = pageId + 2;
      const jpeg = fromDataUrl(canvas.toDataURL('image/jpeg',0.93));
      const w = 595.28, h = w * canvas.height / canvas.width;
      const stream = encoder.encode('q ' + w + ' 0 0 ' + h + ' 0 0 cm /Im0 Do Q');
      object(pageId, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + w + ' ' + h + '] ' +
        '/Resources << /XObject << /Im0 ' + imageId + ' 0 R >> >> /Contents ' + contentId + ' 0 R >>');
      object(imageId, '<< /Type /XObject /Subtype /Image /Width ' + canvas.width + ' /Height ' + canvas.height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>',jpeg);
      object(contentId, '<< /Length ' + stream.length + ' >>',stream);
    });
    const xref = length;
    append('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
    for (const offset of offsets.slice(1)) append(String(offset).padStart(10,'0') + ' 00000 n \n');
    append('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(parts,{type:'application/pdf'});
  }

  function wrappedText(context,text,maxWidth) {
    const lines = [];
    const segments = new Intl.Segmenter('th',{granularity:'grapheme'}).segment(String(text));
    let line = '';
    for (const {segment} of segments) {
      if (line && context.measureText(line+segment).width > maxWidth) {
        lines.push(line);
        line = '';
      }
      line += segment;
    }
    lines.push(line);
    return lines;
  }

  async function quotationPdf(item,model) {
    const {rows,date,totalWords,logo,header,addressee,director,footer} = model;
    const [mark,executive,customer] = await Promise.all([logo,item.managementSignature,item.customerSignature]
      .map(url => url ? getImage(url).catch(() => null) : Promise.resolve(null)));
    const pages = [];
    const left = 110, right = 1080, tableWidth = right-left, detailWidth = 710;
    let context,y;
    function font(size,bold = false) {
      context.font = (bold ? 'bold ' : '') + size + 'px "TH SarabunPSK","Leelawadee UI",Tahoma,sans-serif';
    }
    function text(value,x,top,align='left') {
      context.textAlign = align;
      context.fillText(value,x,top);
    }
    function startPage(first) {
      const page = canvasPage();
      pages.push(page.canvas);
      context = page.context;
      if (mark) fitImage(context,mark,left,75,130,92);
      font(21);
      header.forEach((line,index) => text(line,left+145,92+index*29));
      font(29,true);
      text('ใบเสนอราคา (Quotation)',595,215,'center');
      font(24);
      text('วันที่ ' + date,720,265);
      text('เลขที่ ' + (item.quotationNumber || ''),720,302);
      y = 360;
      if (first) {
        addressee.forEach(line => {
          wrappedText(context,line,tableWidth).forEach(part => {text(part,left,y);y+=32;});
        });
        y += 14;
      }
      font(24,true);
      context.strokeRect(left,y,tableWidth,40);
      context.strokeRect(left,y,detailWidth,40);
      text('รายละเอียด',left+detailWidth/2,y+28,'center');
      text('จำนวนเงิน (บาท)',left+detailWidth+(tableWidth-detailWidth)/2,y+28,'center');
      y += 40;
    }
    function row(lines,cents,bold) {
      const height = 16 + lines.length*32;
      context.strokeRect(left,y,tableWidth,height);
      context.strokeRect(left,y,detailWidth,height);
      context.strokeRect(right-62,y,62,height);
      font(24,bold);
      lines.forEach((line,index) => text(line,left+12,y+31+index*32));
      text(Math.floor(cents/100).toLocaleString('en-US'),right-73,y+31,'right');
      text(String(cents%100).padStart(2,'0'),right-31,y+31,'center');
      y += height;
    }
    startPage(true);
    rows.forEach((entry,index) => {
      font(24);
      const lines = wrappedText(context,(index+1)+'. '+entry.label,detailWidth-25);
      if (y + 16 + lines.length*32 > 1470) startPage(false);
      row(lines,entry.cents,false);
    });
    if (y > 1120) startPage(false);
    font(24,true);
    row(wrappedText(context,'รวมเป็นเงินทั้งสิ้น ('+totalWords+')',detailWidth-25),Math.round(Number(item.total)*100),true);
    font(23);
    text('หมายเหตุ : ยืนยันราคาภายใน 15 วัน',left,y+35);
    if (executive) fitImage(context,executive,630,y+59,430,74);
    text('ลงชื่อ....................................................................',right-210,y+146,'center');
    director.forEach((line,index) => text(line,right-210,y+176+index*29,'center'));
    context.strokeRect(left,y+240,19,19);
    context.strokeRect(left,y+274,19,19);
    text('ยืนยันราคา',left+30,y+258);
    text('แก้ไขใบเสนอราคา',left+30,y+292);
    text('ผู้รับใบเสนอราคา',left,y+329);
    if (customer) fitImage(context,customer,left,y+340,280,64);
    text('ลงชื่อ....................................................................',left,y+420);
    font(19);
    footer.forEach((line,index) => text(line,left,1550+index*25));
    return pdfFromPages(pages);
  }

  function isPdf(bytes) {
    return new TextDecoder().decode(bytes.slice(0,1024)).includes('%PDF-');
  }

  async function imagePage(url) {
    const image = await getImage(url);
    const {canvas,context} = canvasPage();
    fitImage(context,image,45,45,canvas.width-90,canvas.height-90);
    return canvas;
  }

  async function renderPdfPages(bytes, onPage) {
    await loadLibrary('pdf-worker.js');
    await loadLibrary('pdf.js');
    const job = globalThis.pdfjsLib.getDocument({
      data: bytes, isEvalSupported: false, useSystemFonts: true, useWorkerFetch: false
    });
    try {
      const pdf = await job.promise;
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const natural = page.getViewport({scale:1});
        const viewport = page.getViewport({scale:Math.min(2,1600/Math.max(natural.width,natural.height))});
        const {canvas,context} = canvasPage(Math.ceil(viewport.width),Math.ceil(viewport.height));
        await page.render({canvas,canvasContext:context,viewport}).promise;
        await onPage(canvas);
        page.cleanup();
      }
    } finally {
      await job.destroy();
    }
  }

  async function attachment(file, format) {
    const bytes = fromDataUrl(file?.dataUrl);
    const pdf = isPdf(bytes);
    if (format === 'pdf') {
      return pdf ? new Blob([bytes],{type:'application/pdf'}) : pdfFromPages([await imagePage(file.dataUrl)]);
    }
    await loadLibrary('docx.js');
    const word = globalThis.docx;
    const sections = [];
    const addPage = canvas => {
      const ratio = Math.min(710/canvas.width,1000/canvas.height);
      sections.push({
        properties:{page:{size:{width:11906,height:16838},margin:{top:450,bottom:450,left:450,right:450}}},
        children:[new word.Paragraph({alignment:word.AlignmentType.CENTER,children:[new word.ImageRun({
          data: fromDataUrl(canvas.toDataURL('image/jpeg',0.92)), type:'jpg',
          transformation:{width:Math.round(canvas.width*ratio),height:Math.round(canvas.height*ratio)}
        })]})]
      });
    };
    if (pdf) await renderPdfPages(bytes,addPage);
    else addPage(await imagePage(file.dataUrl));
    return word.Packer.toBlob(new word.Document({sections}));
  }

  return {save,quotationPdf,attachment};
})();
