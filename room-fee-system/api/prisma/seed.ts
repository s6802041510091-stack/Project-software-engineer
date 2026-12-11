// ข้อมูลตั้งต้นสำหรับพัฒนา: ห้องชั้น 4, ผู้ใช้ทุกบทบาท, กฎราคา และคำถามแบบประเมิน
// ราคาทั้งหมดเป็นตัวเลขสมมติ ยังไม่ใช่ราคาจริงของอุทยานฯ — แทนที่เมื่อได้ประกาศอัตราค่าบริการ
import { PrismaClient, CustomerType, LayoutType, RatePeriod, RoomType, Role } from '@prisma/client';

const prisma = new PrismaClient();

type Price = { half: number; full: number; ot: number; maid: number; ctrl: number; deposit: number };
const rates = (internal: Price, external: Price) => ({ internal, external });

async function main() {
  if ((await prisma.room.count()) > 0) {
    console.log('seed: มีข้อมูลอยู่แล้ว ข้าม');
    return;
  }

  // ---------- หน่วยงานและผู้ใช้ ----------
  const office = await prisma.organization.create({ data: { name: 'สำนักงานอุทยานเทคโนโลยี', orgType: CustomerType.INTERNAL } });
  const eng = await prisma.organization.create({ data: { name: 'คณะวิศวกรรมศาสตร์', orgType: CustomerType.INTERNAL } });
  await prisma.organization.createMany({
    data: [
      { name: 'คณะวิทยาศาสตร์ประยุกต์', orgType: CustomerType.INTERNAL },
      { name: 'บัณฑิตวิทยาลัย', orgType: CustomerType.INTERNAL },
    ],
  });
  const company = await prisma.organization.create({
    data: { name: 'บริษัท ตัวอย่าง จำกัด', orgType: CustomerType.EXTERNAL, taxId: '0000000000000', address: 'ที่อยู่สำหรับออกเอกสาร (ตัวอย่าง)' },
  });

  await prisma.user.createMany({
    data: [
      { fullName: 'ผู้ขอภายใน (ตัวอย่าง)', email: 'requester@example.com', role: Role.REQUESTER, orgId: eng.id, ssoId: 'sso-requester' },
      { fullName: 'ลูกค้าภายนอก (ตัวอย่าง)', email: 'customer@example.com', role: Role.REQUESTER, orgId: company.id },
      { fullName: 'งานอาคาร (ตัวอย่าง)', email: 'building@example.com', role: Role.BUILDING, orgId: office.id, ssoId: 'sso-building' },
      { fullName: 'ฝ่ายฝึกอบรม (ตัวอย่าง)', email: 'training@example.com', role: Role.TRAINING, orgId: office.id, ssoId: 'sso-training' },
      { fullName: 'หัวหน้าสำนักงาน (ตัวอย่าง)', email: 'head@example.com', role: Role.APPROVER, position: 'หัวหน้าสำนักงาน', orgId: office.id, ssoId: 'sso-head' },
      { fullName: 'รองผู้อำนวยการ (ตัวอย่าง)', email: 'deputy@example.com', role: Role.APPROVER, position: 'รองผู้อำนวยการ', orgId: office.id, ssoId: 'sso-deputy' },
      { fullName: 'ผู้อำนวยการ (ตัวอย่าง)', email: 'director@example.com', role: Role.APPROVER, position: 'ผู้อำนวยการ', orgId: office.id, ssoId: 'sso-director' },
      { fullName: 'การเงิน (ตัวอย่าง)', email: 'finance@example.com', role: Role.FINANCE, orgId: office.id, ssoId: 'sso-finance' },
      { fullName: 'ผู้บริหาร (ตัวอย่าง)', email: 'executive@example.com', role: Role.EXECUTIVE, orgId: office.id, ssoId: 'sso-exec' },
    ],
  });

  // ---------- ระเบียบ ----------
  const reg = await prisma.regulation.create({
    data: { title: 'อัตราค่าบริการตัวอย่างสำหรับพัฒนา (ยังไม่ใช่ราคาจริง)', isTemporary: true },
  });
  const from = new Date('2026-01-01');

  // ---------- ห้อง ----------
  const rooms: { name: string; floor: number; type: RoomType; layouts: [LayoutType, number][]; price: ReturnType<typeof rates> }[] = [
    {
      name: 'ปฐพี', floor: 4, type: RoomType.MEETING,
      layouts: [[LayoutType.CLASSROOM, 80], [LayoutType.THEATER, 200]],
      price: rates({ half: 3000, full: 5000, ot: 500, maid: 200, ctrl: 200, deposit: 0 }, { half: 8000, full: 15000, ot: 1500, maid: 300, ctrl: 300, deposit: 5000 }),
    },
    {
      name: 'วายุ', floor: 4, type: RoomType.MEETING,
      layouts: [[LayoutType.MEETING, 40], [LayoutType.CLASSROOM, 50]],
      price: rates({ half: 1500, full: 2500, ot: 300, maid: 200, ctrl: 200, deposit: 0 }, { half: 4000, full: 7000, ot: 800, maid: 300, ctrl: 300, deposit: 5000 }),
    },
    {
      name: 'ธารา', floor: 4, type: RoomType.MEETING,
      layouts: [[LayoutType.BANQUET, 60], [LayoutType.CLASSROOM, 60]],
      price: rates({ half: 1500, full: 2500, ot: 300, maid: 200, ctrl: 200, deposit: 0 }, { half: 4500, full: 8000, ot: 900, maid: 300, ctrl: 300, deposit: 5000 }),
    },
    {
      name: 'อัคนี', floor: 4, type: RoomType.MEETING,
      layouts: [[LayoutType.MEETING, 40], [LayoutType.GROUP, 40]],
      price: rates({ half: 1500, full: 2500, ot: 300, maid: 200, ctrl: 200, deposit: 0 }, { half: 4000, full: 7000, ot: 800, maid: 300, ctrl: 300, deposit: 5000 }),
    },
    {
      name: 'ห้องกระจก', floor: 1, type: RoomType.MEETING,
      layouts: [[LayoutType.MEETING, 12]],
      price: rates({ half: 500, full: 1000, ot: 200, maid: 0, ctrl: 0, deposit: 0 }, { half: 1000, full: 2000, ot: 300, maid: 0, ctrl: 0, deposit: 5000 }),
    },
    {
      name: 'ห้องฝึกอบรม ชั้น 3', floor: 3, type: RoomType.TRAINING,
      layouts: [[LayoutType.CLASSROOM, 40]],
      price: rates({ half: 1500, full: 2500, ot: 300, maid: 200, ctrl: 200, deposit: 0 }, { half: 5000, full: 9000, ot: 900, maid: 300, ctrl: 300, deposit: 5000 }),
    },
  ];

  const created: Record<string, number> = {};
  const addRoom = async (r: (typeof rooms)[number], parentRoomId?: number) => {
    const room = await prisma.room.create({
      data: {
        name: r.name, floor: r.floor, roomType: r.type, parentRoomId,
        layouts: { create: r.layouts.map(([layoutType, capacity]) => ({ layoutType, capacity })) },
      },
    });
    created[r.name] = room.id;
    for (const [customerType, p] of [[CustomerType.INTERNAL, r.price.internal], [CustomerType.EXTERNAL, r.price.external]] as const) {
      for (const [period, price] of [[RatePeriod.HALF_DAY, p.half], [RatePeriod.FULL_DAY, p.full]] as const) {
        await prisma.rateRule.create({
          data: {
            roomId: room.id, regulationId: reg.id, customerType, period, roomPrice: price,
            overtimeRate: p.ot, housekeepingFee: p.maid, controllerFee: p.ctrl, depositAmount: p.deposit, effectiveFrom: from,
          },
        });
      }
    }
    return room;
  };

  // ห้องรวม ธารา+อัคนี สร้างก่อน แล้วให้ห้องย่อยชี้มาที่ห้องรวม
  const merged = await addRoom({
    name: 'ธารา+อัคนี (ห้องรวม)', floor: 4, type: RoomType.MEETING,
    layouts: [[LayoutType.CLASSROOM, 100], [LayoutType.BANQUET, 100]],
    price: rates({ half: 2500, full: 4500, ot: 500, maid: 300, ctrl: 300, deposit: 0 }, { half: 8000, full: 14000, ot: 1500, maid: 400, ctrl: 400, deposit: 5000 }),
  });
  for (const r of rooms) await addRoom(r, ['ธารา', 'อัคนี'].includes(r.name) ? merged.id : undefined);

  // ห้องเลี้ยง: ภายในไม่คิดเงิน ภายนอกคิด
  await addRoom({
    name: 'ห้องรับประทานอาหาร', floor: 4, type: RoomType.DINING,
    layouts: [[LayoutType.BANQUET, 60]],
    price: rates({ half: 0, full: 0, ot: 0, maid: 0, ctrl: 0, deposit: 0 }, { half: 2000, full: 3500, ot: 300, maid: 300, ctrl: 0, deposit: 0 }),
  });

  // ---------- บริการเสริม ----------
  await prisma.addon.createMany({
    data: [
      { name: 'ไมโครโฟนไร้สายเพิ่ม', unit: 'ตัว/วัน', priceInternal: 0, priceExternal: 300 },
      { name: 'จอ LED', unit: 'วัน', priceInternal: 1000, priceExternal: 3000 },
      { name: 'ช่างภาพ', unit: 'วัน', priceInternal: 1500, priceExternal: 3000 },
    ],
  });

  // ---------- แบบประเมิน ----------
  await prisma.surveyQuestion.createMany({
    data: [
      { category: 'ห้อง', questionText: 'ความสะอาดและความพร้อมของห้อง', sortOrder: 1 },
      { category: 'อุปกรณ์', questionText: 'อุปกรณ์โสตทัศนูปกรณ์ใช้งานได้ดี', sortOrder: 2 },
      { category: 'บริการ', questionText: 'การบริการของเจ้าหน้าที่', sortOrder: 3 },
      { category: 'บริการ', questionText: 'ความสะดวกในการจองและชำระเงิน', sortOrder: 4 },
      { category: 'ภาพรวม', questionText: 'ความพึงพอใจโดยรวม', sortOrder: 5 },
    ],
  });

  console.log('seed: เพิ่มข้อมูลตั้งต้นแล้ว', Object.keys(created).length, 'ห้อง');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
