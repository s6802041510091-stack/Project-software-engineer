/* Roomly document exports. Runs from a local file or a static host. */
const roomlyDocuments = (() => {
  const scriptRoot = new URL('.', document.currentScript.src);
  const pendingLibraries = new Map();
  function loadScript(file) {
    if (!pendingLibraries.has(file)) {
      const loading = new Promise((resolve,reject) => {
        const script = document.createElement('script');
        script.src = new URL(file,scriptRoot).href;
        script.onload = resolve;
        script.onerror = () => reject(new Error('โหลดเครื่องมือแปลงเอกสารไม่ได้'));
        document.head.append(script);
      });
      pendingLibraries.set(file, loading);
      loading.catch(() => pendingLibraries.delete(file));
    }
    return pendingLibraries.get(file);
  }

  const loadLibrary = file => loadScript('document-vendor/' + file);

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


  const bookingMonths = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน',
    'กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  const requestRoomMarks = {
    'Techno Park I':[60,572], 'Techno Park II':[238.9,572],
    'Techno Park III':[60,598.3], 'Techno Park IV':[237,598.3]
  };

  function bookingDateParts(date) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
    return match ? [String(Number(match[3])), bookingMonths[Number(match[2])-1], Number(match[1])+543] : [];
  }

  function bookingDateKey(iso) {
    const day = new Date(iso);
    if (!Number.isFinite(day.getTime())) return '';
    const parts = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(day);
    const byType = Object.fromEntries(parts.map(part => [part.type,part.value]));
    return byType.year+'-'+byType.month+'-'+byType.day;
  }

  function bookingMinutes(value) {
    const match = /^(\d{2}):(\d{2})$/.exec(value || '');
    return match ? Number(match[1])*60+Number(match[2]) : 0;
  }

  function bookingAmount(value) {
    return Number(value || 0).toLocaleString('en-US',{maximumFractionDigits:2});
  }

  function bookingFeeType(label, addons) {
    if (addons.some(name => label === name || label.startsWith(name+' (') || label.startsWith(name+' ·'))) return 'extras';
    if (/^เงินประกันความเสียหาย/.test(label)) return 'deposit';
    if (/^ค่าห้องล่วงเวลา/.test(label)) return 'roomOvertime';
    if (/^ค่าห้อง/.test(label)) return 'room';
    if (/^ค่าพนักงานทำความสะอาด|^ค่าแม่บ้านล่วงเวลา/.test(label)) return 'cleaning';
    if (/^ค่าพนักงานดูแลห้อง|^ค่ารปภ\.\/ผู้ดูแลห้องล่วงเวลา/.test(label)) return 'attendant';
    return 'extras';
  }

  async function bookingRequestPreview(item) {
    const form = item.bookingForm;
    if (!form?.contact) throw new Error('ไม่พบสำเนาข้อมูลแบบฟอร์มของคำขอนี้');
    await loadScript('booking-request-template.js');
    const images = await Promise.all(roomlyBookingTemplate.map(page => getImage(page.image)));
    const pages = roomlyBookingTemplate.map((page,index) => {
      const image = images[index];
      const layer = canvasPage(image.width,image.height);
      layer.context.drawImage(image,0,0);
      layer.context.scale(image.width/page.width,image.height/page.height);
      layer.context.fillStyle = '#000';
      layer.context.strokeStyle = '#000';
      return layer;
    });
    const extraDetails = form.contactRecovered ? ['ข้อมูลผู้ประสานงานสำหรับคำขอเดิมดึงจากโปรไฟล์ปัจจุบัน'] : form.reconstructed ? ['คำขอเดิมก่อนเริ่มแนบแบบฟอร์ม ข้อมูลผู้ประสานงานที่ไม่ได้บันทึกจะเว้นว่าง'] : [];
    const format = size => size+'px "Leelawadee UI",Tahoma,sans-serif';
    const c = pages[0].context;
    const costs = pages[1].context;

    function write(context,value,x,baseline,maxWidth,label) {
      if (value == null || value === '') return;
      const raw = String(value).trim();
      let size = 10;
      context.font = format(size);
      while (size > 7 && context.measureText(raw).width > maxWidth) context.font = format(--size);
      let visible = raw;
      if (context.measureText(raw).width > maxWidth) {
        extraDetails.push(label+' '+raw);
        visible = 'ดูรายละเอียดแนบท้าย';
        if (context.measureText(visible).width > maxWidth) visible = 'ดูแนบ';
      }
      context.textBaseline = 'alphabetic';
      context.fillText(visible,x,baseline-4.8);
    }

    function mark(context,x,y) {
      context.lineWidth = 1.25;
      context.beginPath();
      context.moveTo(x+2,y+7.6);
      context.lineTo(x+4.7,y+9.7);
      context.lineTo(x+10.5,y+3.7);
      context.stroke();
    }

    function writeDate(date, positions, baseline) {
      const values = bookingDateParts(date);
      positions.forEach(([x,width],i) => write(c,values[i],x,baseline,width,'วันที่'));
    }

    const contact = form.contact;
    const requester = form.customerType;
    writeDate(bookingDateKey(item.createdAt),[[347,18],[397,80],[505,38]],110.6);
    write(c,contact.fullName,160,212.1,188,'ชื่อผู้ประสานงาน');
    write(c,contact.position,399,212.1,128,'ตำแหน่ง');
    write(c,contact.affiliation,182,237.2,331,'สังกัด/หน่วยงาน');
    write(c,contact.phone,114,262.4,142,'โทรศัพท์');
    write(c,contact.email,294,262.4,230,'อีเมล');
    if (requester === 'internal') {
      mark(c,60,308.5);
      write(c,contact.organization || contact.affiliation,341,320.1,166,'คณะ/สำนัก/สถาบัน');
    } else if (requester === 'external') {
      mark(c,60,335.9);
      write(c,contact.organization || contact.affiliation,329,347.5,192,'บริษัท/องค์กร');
    }

    write(c,item.activityName,165,423.9,356,'ชื่องาน');
    const objectiveMarks = {academic:464.9,community:491.2,other:517.5};
    for (const objective of item.objectives || []) {
      if (Object.hasOwn(objectiveMarks,objective)) mark(c,60,objectiveMarks[objective]);
      if (objective === 'other') write(c,item.objectiveDetails,192,529.1,340,'วัตถุประสงค์อื่น ๆ');
    }

    const roomName = item.roomName || '';
    const officialName = roomName === 'Techno Park IV (ห้องจัดเลี้ยง)' ? 'Techno Park IV' : roomName;
    if (Object.hasOwn(requestRoomMarks,officialName)) mark(c,...requestRoomMarks[officialName]);
    else if (roomName) extraDetails.push('ห้องที่จอง '+roomName);
    if (Number.isInteger(item.attendeeCount) && item.attendeeCount > 0) write(c,item.attendeeCount,354,556,40,'จำนวนผู้เข้าร่วม');

    writeDate(item.startDate,[[144,17],[192,54],[268,31]],661.1);
    writeDate(item.endDate,[[337,17],[386,54],[462,31]],661.1);
    const start = Date.parse(item.startDate+'T00:00:00Z');
    const end = Date.parse(item.endDate+'T00:00:00Z');
    const days = Number.isFinite(start) && end >= start ? (end-start)/86400000+1 : 0;
    if (days > 0) {
      const checkDays = Array.from({length:Math.min(7,days)},(_,i) => new Date(start+i*86400000).getUTCDay());
      if (checkDays.some(day=>day>0&&day<6)) mark(c,118.3,675.8);
      if (checkDays.some(day=>day===0||day===6)) mark(c,245.7,675.8);
    }
    const startMins = bookingMinutes(item.startTime);
    const endMins = bookingMinutes(item.endTime);
    const hours = Math.max(0,endMins-startMins)/60;
    const overtime = Math.max(0,hours-8);
    write(c,item.startTime?.replace(':','.'),185,710.6,32,'เวลาเริ่ม');
    write(c,item.endTime?.replace(':','.'),265,710.6,32,'เวลาสิ้นสุด');
    if (hours) {
      write(c,bookingAmount(hours),393,710.6,25,'ชั่วโมงใช้งานต่อวัน');
      if (hours <= 4) mark(c,142.2,725.3);
      else if (hours <= 8) mark(c,57,751.6);
      else {
        mark(c,222.7,751.6);
        write(c,bookingAmount(overtime),379,763.2,25,'ชั่วโมงล่วงเวลาต่อวัน');
      }
    }
    if (days > 1) extraDetails.push('ระยะเวลาที่ระบุในแบบฟอร์มเป็นชั่วโมงต่อวัน ใช้บริการ '+days+' วัน');

    const amounts = {room:0,roomOvertime:0,cleaning:0,attendant:0,deposit:0,extras:0};
    const addons = item.addons || [];
    for (const row of form.priceItems || []) {
      const name = String(row.label || '');
      const key = bookingFeeType(name,addons);
      amounts[key] += Number(row.amount) || 0;
      if (key === 'extras') extraDetails.push(name+' '+bookingAmount(row.amount)+' บาท');
    }
    if ((form.priceItems || []).length) {
      mark(costs,51,77.2);
      for (const [key,y] of [['room',156.2],['roomOvertime',378],['cleaning',455.5],['attendant',551.1],['deposit',671.7]]) {
        if (!amounts[key]) continue;
        const quantity = key === 'deposit' ? 1 : key === 'roomOvertime'
          ? Math.max(0,Math.ceil((endMins-Math.max(startMins,requester === 'internal' ? 1020 : 960))/60))*days : days;
        write(costs,quantity || '',key === 'roomOvertime' ? 423 : 421,y,15,'จำนวนครั้ง/ชั่วโมง');
        write(costs,bookingAmount(amounts[key]),key === 'roomOvertime' ? 460 : 488,y,key === 'roomOvertime' ? 65 : 40,'ยอด '+key);
      }
      const standardTotal = amounts.room+amounts.roomOvertime+amounts.cleaning+amounts.attendant;
      write(costs,bookingAmount(standardTotal),488,628.6,40,'รวมค่าธรรมเนียมและค่าบำรุง');
    }
    if (extraDetails.length && Number.isFinite(Number(form.total))) extraDetails.push('ยอดประมาณการจากข้อมูลคำขอ '+bookingAmount(form.total)+' บาท');

    if (extraDetails.length) {
      let layer, y;
      function appendixPage() {
        layer = canvasPage(1550,2190);
        pages.push(layer);
        layer.context.font = 'bold 46px "Leelawadee UI",Tahoma,sans-serif';
        layer.context.fillText('รายละเอียดแนบท้ายแบบฟอร์มขอใช้บริการ',125,165);
        layer.context.font = '32px "Leelawadee UI",Tahoma,sans-serif';
        layer.context.fillText('เลขที่คำขอ '+item.id,125,222);
        y = 308;
      }
      appendixPage();
      for (const detail of extraDetails) {
        for (const line of wrappedText(layer.context,detail,1290)) {
          if (y > 2000) appendixPage();
          layer.context.fillText(line,125,y);
          y += 50;
        }
        y += 24;
      }
    }
    const canvases = pages.map(page=>page.canvas);
    return {pages:canvases,toPdf:()=>pdfFromPages(canvases)};
  }

  async function bookingRequestPdf(item) {
    return (await bookingRequestPreview(item)).toPdf();
  }

  return {save,quotationPdf,attachment,bookingRequestPdf,bookingRequestPreview};
})();
