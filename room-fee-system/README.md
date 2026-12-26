# ระบบคำนวณค่าบริการห้องประชุมและบริหารรายได้

โปรเจกต์วิชา Software Engineer — ระบบสำหรับอุทยานเทคโนโลยี มจพ. ให้ผู้ขอดูห้องและราคา ยื่นคำขอออนไลน์ แล้วให้งานอาคาร ฝ่ายฝึกอบรม ผู้อนุมัติ และการเงินทำงานต่อในระบบเดียว ตั้งแต่ยื่นคำขอจนปิดงานและคืนเงินประกัน

ออกแบบจาก [Workflow](../workflow/index.html) และ [ER Diagram](../erd/index.html) ของทีม

## สถาปัตยกรรม

```mermaid
flowchart LR
  B[เบราว์เซอร์] -->|:3000| W[web<br/>Next.js 15 + React 19]
  W -->|/api/* rewrite| A[api<br/>Express 5 + Prisma 6]
  A --> D[(db<br/>PostgreSQL 17)]
  A -->|SMTP| M[mailpit<br/>อีเมลจำลอง]
  A -.->|ยังไม่ทำ| L[ระบบจองเดิม]
  A -.->|ยังไม่ทำ| S[SSO มหาวิทยาลัย]
  AD[adminer] --> D
```

| Service | ทำอะไร | URL |
|---|---|---|
| `web` | หน้าเว็บทุกบทบาท (Next.js App Router, TypeScript) | http://localhost:3000 |
| `api` | REST API, กฎธุรกิจ, คิดราคา, state machine ของคำขอ | http://localhost:4000 |
| `db` | PostgreSQL 17 ตารางตาม ERD 19 ตาราง | localhost:5432 |
| `adminer` | ดู/แก้ข้อมูลในฐานข้อมูลผ่านเว็บ | http://localhost:8081 |
| `mailpit` | รับอีเมลแจ้งเตือนทั้งหมดของระบบ (ไม่ส่งออกจริง) | http://localhost:8025 |

ทุกภาษาเป็น TypeScript ทั้งหน้าเว็บและ API ทีมจึงใช้ภาษาเดียวกันทั้งโปรเจกต์

## เริ่มใช้งาน

ต้องมี [Docker Desktop](https://www.docker.com/products/docker-desktop/) อย่างเดียว ไม่ต้องลง Node หรือ PostgreSQL ในเครื่อง

```powershell
docker compose up --build
```

ครั้งแรกใช้เวลาสักครู่ เมื่อเห็น `API พร้อมที่ http://localhost:4000` ให้เปิด http://localhost:3000 แล้วกด **เข้าสู่ระบบ** เพื่อเลือกผู้ใช้ตัวอย่างตามบทบาท

- API สร้างตารางและใส่ข้อมูลตั้งต้นให้เอง (ห้อง 8 ห้อง ผู้ใช้ 9 คน ราคา และคำถามแบบประเมิน)
- แก้โค้ดใน `api/` หรือ `web/` แล้วระบบรีโหลดให้เอง ไม่ต้อง build ใหม่
- ถ้าแก้ `package.json` (เพิ่ม library) ให้รัน `docker compose up --build -V`

### ผู้ใช้ตัวอย่าง

| บทบาท | ทำอะไรในระบบ |
|---|---|
| ผู้ขอภายใน / ลูกค้าภายนอก | ดูห้อง ประเมินราคา ยื่นคำขอ ยืนยันใบเสนอราคา ทำแบบประเมิน |
| งานอาคาร | ยืนยันห้องว่าง/ไม่ว่าง บันทึกเวลาใช้จริง |
| ฝ่ายฝึกอบรม | บันทึกคำขอแทน (walk-in / หนังสือ) ตรวจราคา ให้ส่วนลด ยกเว้นเงินประกัน ปิดงาน |
| หัวหน้าสำนักงาน / รอง ผอ. / ผอ. | อนุมัติ ไม่อนุมัติ หรือส่งกลับแก้ ตามลำดับสาย |
| การเงิน | แนบใบแจ้งหนี้ ใบเสร็จ คืนเงินประกัน |
| ผู้บริหาร | ดูรายงานจำนวนคำขอ รายได้ การใช้ห้อง และคะแนนประเมิน |

> หน้า `/login` เป็นการเข้าสู่ระบบจำลองสำหรับช่วงพัฒนาเท่านั้น (`AUTH_MODE=dev`) ก่อนใช้งานจริงต้องเปลี่ยนเป็น SSO ใน `api/src/middleware/auth.ts`

## ฐานข้อมูลบน Supabase

ไฟล์ [supabase/setup.sql](supabase/setup.sql) สร้าง 19 ตารางในสคีมา `roomly` ตาม Prisma migration `20261211155120_init` เมื่อรันครั้งแรกใน SQL Editor หากสคีมามีอยู่แล้ว สคริปต์จะตรวจตารางและสิทธิ์เข้าถึงของสคีมาเดิม ผลลัพธ์ที่คาดไว้คือ `roomly_tables = 19`, `rls_enabled = 19`, `missing_tables = null` และสิทธิ์เข้าถึงสคีมาของ `anon` และ `authenticated` เป็น `false` ทั้งคู่ หาก `missing_tables` แสดงรายชื่อตาราง ให้ตรวจสอบสคีมาเดิมก่อนลงข้อมูล

| ข้อมูล | ตาราง |
|---|---|
| ผู้ใช้ บทบาท ผู้ติดต่อ และหน่วยงาน | `app_user`, `organization` |
| ห้อง ความจุ รูปแบบการจัดห้อง ราคา ระเบียบ และบริการเสริม | `room`, `room_layout`, `rate_rule`, `regulation`, `addon` |
| คำขอใช้ห้อง วันเวลาใช้จริงและที่จอง บริการที่เลือก และรายการคำนวณราคา | `booking_request`, `request_item`, `request_addon`, `charge_line` |
| ขั้นอนุมัติและประวัติการเปลี่ยนสถานะ | `approval_step`, `status_log` |
| ใบเสนอราคา ใบแจ้งหนี้ ใบเสร็จ และเงินประกัน | `quotation`, `invoice`, `receipt`, `deposit` |
| คำถามและผลแบบประเมินหลังใช้ห้อง | `survey_question`, `survey_response` |

รายงานรวมข้อมูลจากตารางคำขอ การใช้ห้อง และใบเสร็จ ส่วนตารางเอกสารเก็บเลขที่ ยอด สถานะ และพาธไฟล์ตามที่ Express ใช้อยู่ ไฟล์จริงอยู่ใน `UPLOAD_DIR` ของ API

สำหรับ Express/Prisma ให้ตั้ง `DATABASE_URL` ของเซิร์ฟเวอร์เป็น PostgreSQL connection string จากเมนู **Connect** โดยเลือก **Session pooler** พอร์ต `5432` และเพิ่ม `?schema=roomly&sslmode=require` ท้าย URL (ถ้ามี query string อยู่แล้ว ให้ต่อด้วย `&`) ใช้รหัสผ่านฐานข้อมูลใน URL และเก็บค่านี้ไว้ฝั่งเซิร์ฟเวอร์

เมื่อสร้างตารางผ่าน SQL Editor แล้ว ให้รันใน `room-fee-system/api` หลังตั้ง `DATABASE_URL` และติดตั้ง dependencies เพื่อให้ Prisma บันทึก migration ที่ใช้ไปแล้วและจัดการ migration ถัดไปได้

```powershell
npx prisma migrate resolve --applied 20261211155120_init
npx prisma migrate deploy
```

Express เป็นช่องทางจัดการคำขอจองของเว็บ Next.js สคีมา `roomly` เปิด RLS ครบทุกตาราง และสคริปต์ตั้งต้นสร้างตารางเปล่า

### สมัครสมาชิกจากหน้า Roomly Preview

เปิด [local-preview/index.html](local-preview/index.html) จากเว็บเซิร์ฟเวอร์ของโปรเจกต์ หน้า Preview ใช้ Supabase Auth สำหรับสมัครสมาชิกและเข้าสู่ระบบ ให้รัน [supabase/account-sync.sql](supabase/account-sync.sql) ใน SQL Editor หลัง `setup.sql` เพื่อบันทึกชื่อ อีเมล และประเภทผู้จองลง `roomly.app_user` เมื่อสมัคร จากนั้นฟอร์มข้อมูลผู้ประสานงานจะอัปเดตเบอร์ อีเมลติดต่อ ตำแหน่ง และสังกัดในแถวเดิม ฐานข้อมูลกำหนดบทบาท `REQUESTER` ให้บัญชีใหม่เสมอ

ดูบัญชีได้ใน **Authentication → Users** และดูโปรไฟล์ได้ใน **Table Editor → roomly → app_user** ตั้ง **Authentication → URL Configuration** ให้ตรงกับ URL ที่เปิดหน้า Preview เพื่อให้ลิงก์ยืนยันพากลับมาที่ Roomly หากใช้บริการส่งอีเมลเริ่มต้นของ Supabase ให้ทดสอบกับอีเมลสมาชิกทีมโปรเจกต์ การสมัครด้วยอีเมลทั่วไปต้องมี Custom SMTP หรือ Send Email Hook

บัญชี Preview ที่เคยสร้างในเบราว์เซอร์ต้องสมัครใหม่ รายการจองตัวอย่างยังบันทึกในเบราว์เซอร์

## โครงสร้างโฟลเดอร์

```
room-fee-system/
├─ docker-compose.yml        ทุก service สำหรับพัฒนา
├─ api/
│  ├─ prisma/
│  │  ├─ schema.prisma       ตารางทั้งหมด (แปลงจาก ERD)
│  │  ├─ migrations/         ประวัติการเปลี่ยนโครงสร้างตาราง
│  │  └─ seed.ts             ข้อมูลตั้งต้น
│  └─ src/
│     ├─ index.ts            ประกอบ router ทั้งหมด
│     ├─ config/workflow.ts  ค่าที่รอยืนยันกับลูกค้า: เวลาทำการ, ครึ่งวัน/เต็มวัน, สายอนุมัติ
│     ├─ middleware/auth.ts  ระบุตัวผู้ใช้และตรวจบทบาท
│     ├─ lib/                prisma, error, เลขที่เอกสาร, อีเมลแจ้งเตือน
│     ├─ integrations/       จุดเชื่อมระบบจองเดิม
│     └─ modules/            แยกตามโมดูลใน Workflow
│        ├─ rooms/           ห้อง รูปแบบการจัด ราคา บริการเสริม (สาธารณะ)
│        ├─ pricing/         คำนวณราคา + unit test
│        ├─ requests/        คำขอ, state machine (status.ts) + unit test
│        ├─ approvals/       สายอนุมัติ
│        ├─ finance/         ใบแจ้งหนี้ ใบเสร็จ เงินประกัน
│        ├─ surveys/         แบบประเมิน
│        ├─ reports/         รายงานผู้บริหาร
│        └─ files/           อัปโหลดไฟล์แนบ
└─ web/src/
   ├─ app/                   หน้าเว็บ (หนึ่งโฟลเดอร์ = หนึ่ง URL)
   ├─ components/            ฟอร์มและปุ่มที่โต้ตอบได้
   └─ lib/                   เรียก API, ชนิดข้อมูล, ข้อความภาษาไทย
```

## หน้าเว็บ

| URL | หน้า | ใครใช้ |
|---|---|---|
| `/` | รายการห้อง ความจุ ราคาเริ่มต้น | ทุกคน (ไม่ต้องเข้าสู่ระบบ) |
| `/rooms/[id]` | รายละเอียดห้อง ตารางราคา ประเมินราคา | ทุกคน |
| `/requests/new` | ฟอร์มขอใช้ห้อง หลายห้อง/หลายวัน + บริการเสริม | ผู้ขอ, ฝ่ายฝึกอบรม (บันทึกแทน) |
| `/requests` | รายการคำขอ กรองตามสถานะ | ผู้ขอเห็นของตัวเอง เจ้าหน้าที่เห็นทั้งหมด |
| `/requests/[id]` | รายละเอียด ราคา สายอนุมัติ เอกสาร ประวัติ และปุ่ม "ขั้นตอนถัดไป" ตามบทบาท | ทุกบทบาท |
| `/approvals` | คำขอที่ถึงคิวของตำแหน่งตัวเอง | ผู้อนุมัติ |
| `/finance` | งานค้างของการเงินแยกตามขั้น | การเงิน, ฝ่ายฝึกอบรม |
| `/reports` | สรุปจำนวน รายได้ ภายใน/ภายนอก การใช้ห้อง ความพึงพอใจ | ผู้บริหาร, ฝ่ายฝึกอบรม, การเงิน |
| `/survey/[id]` | แบบประเมิน 1–5 คะแนน | ผู้ขอ หลังใช้ห้อง |

## Workflow → API

ทุกการเปลี่ยนสถานะผ่าน `changeStatus()` ใน `requests.service.ts` ซึ่งตรวจกับตาราง `TRANSITIONS` ใน `status.ts` และบันทึก `status_log` ทุกครั้ง

| ขั้น | ใคร | Endpoint | สถานะ |
|---|---|---|---|
| สร้างร่าง | ผู้ขอ / ฝ่ายฝึกอบรม | `POST /requests` | DRAFT |
| ยื่นคำขอ: ตรวจห้องชน คิดราคา แจ้งงานอาคาร+ฝ่ายฝึกอบรมพร้อมกัน | ผู้สร้าง | `POST /requests/:id/submit` | SUBMITTED → REVIEWING |
| ยืนยันห้อง | งานอาคาร | `POST /requests/:id/confirm-room` | (ไม่ว่าง → ROOM_UNAVAILABLE) |
| ตรวจราคา เก็บ/ไม่เก็บ ส่วนลด ยกเว้นประกัน | ฝ่ายฝึกอบรม | `POST /requests/:id/confirm-price` | |
| ครบทั้งสองฝั่ง: ออกใบเสนอราคา สร้างสายอนุมัติ | ระบบ | — | → PENDING_APPROVAL |
| อนุมัติตามลำดับ | ผู้อนุมัติ | `POST /approvals/:stepId/decide` | ภายนอก → AWAITING_CUSTOMER, ภายใน → AWAITING_INVOICE, ไม่เก็บเงิน → รอใช้ห้อง |
| ลูกค้ายืนยันใบเสนอราคา | ลูกค้า / ฝ่ายฝึกอบรม | `POST /requests/:id/customer-confirm` | → AWAITING_INVOICE |
| แนบใบแจ้งหนี้ | การเงิน | `POST /finance/requests/:id/invoices` | → AWAITING_PAYMENT |
| แนบใบเสร็จ (ยอดครบ) | การเงิน / ฝ่ายฝึกอบรม | `POST /finance/invoices/:id/receipts` | → PAID |
| บันทึกเวลาใช้จริง (เกินเวลาเพิ่มรายการส่วนต่างให้) | งานอาคาร | `POST /requests/:id/usage` | → USED |
| แบบประเมิน | ผู้ขอ | `POST /surveys/requests/:id` | |
| ปิดงาน | ฝ่ายฝึกอบรม / การเงิน | `POST /requests/:id/close` | → AWAITING_REFUND หรือ CLOSED |
| คืน/หักเงินประกัน | การเงิน | `POST /finance/requests/:id/deposit` | → CLOSED |
| ยกเลิก (ก่อนชำระ) | ผู้ขอ / ฝ่ายฝึกอบรม | `POST /requests/:id/cancel` | → CANCELLED |

Endpoint อื่น: `GET /rooms`, `GET /rooms/:id`, `GET /addons`, `GET /organizations`, `POST /pricing/estimate`, `GET /requests`, `GET /requests/:id`, `GET /approvals/pending`, `GET /finance/queue`, `GET /reports/summary?from=&to=`, `POST /files`, `GET /auth/me`

## คำสั่งที่ใช้บ่อย

```powershell
docker compose up -d                                   # เปิดทุก service เบื้องหลัง
docker compose logs -f api                             # ดู log ของ API
docker compose exec api npm test                       # unit test (คิดราคา, state machine)
docker compose exec api npm run typecheck              # ตรวจ type ของ API
docker compose exec web npm run typecheck              # ตรวจ type ของเว็บ
docker compose exec api npx prisma migrate dev --name <ชื่อ>   # หลังแก้ schema.prisma
docker compose exec api npm run db:reset               # ล้างฐานข้อมูลแล้วใส่ข้อมูลตั้งต้นใหม่
docker compose down                                    # ปิดทุก service (ข้อมูลยังอยู่)
docker compose down -v                                 # ปิดและลบข้อมูลทั้งหมด
```

## ส่วนที่ต่างจาก ER Diagram

- `app_user.position` — ตำแหน่ง ใช้จับคู่กับ `approval_step.approver_role`
- `booking_request.room_confirmed_at`, `price_checked_at` — ให้งานอาคารกับฝ่ายฝึกอบรมทำพร้อมกันได้ ครบทั้งคู่จึงส่งอนุมัติ
- `booking_request.contact_name/phone/email`, `note` — ผู้ติดต่อกรณีบันทึกแทนลูกค้าที่ไม่มีบัญชี
- `survey_question.sort_order`, `room.description`
- ชื่อฟิลด์ในโค้ดเป็น camelCase (เช่น `requestNo`) แต่ชื่อตารางเป็น snake_case ตาม ERD

## ยังเป็นสมมติฐาน / ยังไม่ได้ทำ

- **ราคาทั้งหมดในข้อมูลตั้งต้นเป็นตัวเลขสมมติ** ต้องแทนด้วยประกาศอัตราค่าบริการจริง
- กติกาคิดเงินรอยืนยัน: ครึ่งวัน ≤ 4 ชม., นอกเวลาปัดขึ้นเป็นชั่วโมง, เงินประกันเก็บครั้งเดียวต่อคำขอ, สายอนุมัติภายนอกข้ามรอง ผอ. — แก้ได้ที่ `api/src/config/workflow.ts`
- เข้าสู่ระบบด้วย SSO ของมหาวิทยาลัย
- เชื่อมระบบจองห้องเดิม (`api/src/integrations/legacyBooking.ts` ยังคืนค่าว่าง)
- สร้างไฟล์ PDF ใบเสนอราคา (ตอนนี้เก็บเลขที่และยอด ส่วนไฟล์ใช้แนบ)
- Dockerfile สำหรับขึ้นระบบจริง (ตอนนี้เป็นโหมดพัฒนา) และสิทธิ์การเปิดไฟล์แนบรายคำขอ
- เลขที่เอกสารนับจากจำนวนแถว ถ้าขึ้นระบบจริงควรใช้ sequence ของ PostgreSQL

## แบ่งงานในทีม (ข้อเสนอ)

แยกตามโมดูลทำให้แต่ละคนแก้คนละโฟลเดอร์ ชนกันน้อย

| คน | API | หน้าเว็บ |
|---|---|---|
| 1 | `rooms`, `pricing`, seed ราคา | `/`, `/rooms/[id]` |
| 2 | `requests` (สร้าง ยื่น ตรวจห้องชน) | `/requests/new`, `/requests` |
| 3 | `requests` (ตรวจราคา ใช้จริง ปิดงาน), `approvals` | `/requests/[id]`, `/approvals` |
| 4 | `finance`, `files` | `/finance`, ส่วนเอกสารใน `/requests/[id]` |
| 5 | `surveys`, `reports`, auth/SSO, Docker | `/survey/[id]`, `/reports`, `/login` |
