# Project-software-engineer

โปรเจกต์วิชา Software Engineer — **ระบบคำนวณค่าบริการห้องประชุมและบริหารจัดการรายได้** อุทยานเทคโนโลยี มจพ.

## ในนี้มีอะไร

| โฟลเดอร์ / ไฟล์ | คืออะไร |
|---|---|
| `สรุปประชุม_Requirement_ระบบค่าบริการห้องประชุม.docx` / `.pdf` | สรุป requirement จากการประชุมกับลูกค้า |
| `workflow/` | Workflow ระบบ (เปิด `index.html` ในเบราว์เซอร์) + รูป PNG |
| `erd/` | ER Diagram 19 ตาราง (เปิด `index.html`) + `ER_Diagram.png` |
| `room-fee-system/` | โค้ดเว็บ: Next.js + Express + Prisma + PostgreSQL รันด้วย Docker |

## เริ่มรันเว็บ

ติดตั้ง [Docker Desktop](https://www.docker.com/products/docker-desktop/) แล้ว

```bash
cd room-fee-system
docker compose up --build
```

เปิด http://localhost:3000 แล้วกด **เข้าสู่ระบบ** เพื่อเลือกบทบาททดสอบ รายละเอียดทั้งหมด (โครงสร้าง, API, การแบ่งงาน, สิ่งที่ยังไม่ทำ) อยู่ใน [room-fee-system/README.md](room-fee-system/README.md)

## งานถัดไป

- หน้าแอดมินจัดการข้อมูลหลัก (ห้อง, อัตราราคา/ระเบียบ, บริการเสริม, หน่วยงาน, ผู้ใช้, คำถามแบบประเมิน) และแยกโซนผู้ใช้ / เจ้าหน้าที่ (`/admin`)
- ยืนยันกติกาคิดเงินกับลูกค้า แล้วแก้ใน `room-fee-system/api/src/config/workflow.ts`
- เปลี่ยนราคาตัวอย่างใน seed เป็นราคาจริง
- SSO, เชื่อมระบบจองเดิม, PDF ใบเสนอราคา
