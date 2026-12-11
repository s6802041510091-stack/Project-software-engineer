// โครงข้อมูลที่ได้จาก API (ตัวเลขทศนิยมจาก Prisma Decimal มาเป็น string)

export type Money = string;
export type Org = { id: number; name: string; orgType: 'INTERNAL' | 'EXTERNAL' };
export type User = { id: number; fullName: string; email: string; role: string; position: string | null; orgId: number | null; org: Org | null };
export type Layout = { id: number; layoutType: string; capacity: number };
export type Rate = {
  id: number; customerType: string; period: string; roomPrice: Money; overtimeRate: Money;
  housekeepingFee: Money; controllerFee: Money; depositAmount: Money; regulation?: { title: string; isTemporary: boolean };
};
export type Room = {
  id: number; name: string; floor: number; roomType: string; description: string | null;
  layouts: Layout[]; rateRules: Rate[]; children: { id: number; name: string }[]; parent?: { id: number; name: string } | null;
};
export type Addon = { id: number; name: string; unit: string; priceInternal: Money; priceExternal: Money };
export type Line = { id?: number; chargeType: string; description: string; qty: Money | number; unitPrice: Money | number; amount: Money | number; isAdjustment?: boolean };
export type Item = { id: number; roomId: number; room: { name: string }; layout?: Layout | null; useDate: string; startTime: string; endTime: string; actualStart: string | null; actualEnd: string | null };

export type RequestRow = {
  id: number; requestNo: string; eventName: string; status: string; createdAt: string; isChargeable: boolean;
  org: Org; items: Item[]; chargeLines: { amount: Money }[];
};

export type RequestDetail = Omit<RequestRow, 'chargeLines'> & {
  attendees: number; channel: string; memoNo: string | null; note: string | null;
  contactName: string | null; contactPhone: string | null; contactEmail: string | null;
  requesterId: number | null; createdById: number | null;
  requester: { fullName: string; email: string } | null; createdBy: { fullName: string } | null;
  roomConfirmedAt: string | null; priceCheckedAt: string | null;
  chargeLines: Line[];
  addons: { qty: number; unitPrice: Money; addon: Addon }[];
  approvalSteps: { id: number; seq: number; approverRole: string; decision: string; comment: string | null; decidedAt: string | null; approver: { fullName: string } | null }[];
  statusLogs: { id: number; fromStatus: string | null; toStatus: string; note: string | null; changedAt: string; changedBy: { fullName: string } | null }[];
  quotations: { id: number; quoteNo: string; version: number; total: Money; issuedAt: string; confirmedAt: string | null; signedFile: string | null }[];
  invoices: { id: number; invoiceNo: string; amount: Money; file: string | null; isSupplementary: boolean; issuedAt: string; receipts: { id: number; receiptNo: string; amount: Money; paidAt: string; file: string | null }[] }[];
  deposit: { amount: Money; status: string } | null;
  surveyResponses: { id: number }[];
  nextStatuses: string[];
};
