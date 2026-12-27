"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { ChoiceChips } from "@/components/form-ui";
import { ListSkeleton } from "@/components/Skeleton";
import type { Invoice } from "@/lib/extras-types";
import type { OwedRow } from "@/lib/finance/view";
import { FormModal } from "./FormModal";
import { EntryForm, PayTeam, ReceiveFund, type Books } from "./MoneyForms";
import { ReceiveInvoice } from "./ReceiveInvoice";

export type ReceiveWay = "client" | "fund" | "other";
type PayWay = "team" | "other";
type BooksState = { books?: Books; error: Error | null; retry: () => void };

function WithBooks({ state, children }: { state: BooksState; children: (books: Books) => React.ReactNode }) {
  if (state.books) return children(state.books);
  if (state.error) return <div className="space-y-3 py-6 text-center"><p>โหลดข้อมูลประกอบไม่สำเร็จ</p><Button variant="secondary" onClick={state.retry}>ลองอีกครั้ง</Button></div>;
  return <ListSkeleton rows={3} label="กำลังโหลดข้อมูลประกอบ" />;
}

type ReceiveProps = {
  rows?: OwedRow[];
  invoiceId?: string;
  way?: ReceiveWay;
  /** ฝ่ายบัญชีและแอดมินรับเงินกองกลางกับรายรับอื่นได้ด้วย */
  canKeepBooks: boolean;
  state: BooksState;
  onClose: () => void;
  onCreateInvoice: () => void;
  onOpenDocument: (invoice: Invoice) => void;
};

export function ReceiveMoney({ rows, invoiceId, way: start = "client", canKeepBooks, state, onClose, onCreateInvoice, onOpenDocument }: ReceiveProps) {
  const [chosen, setWay] = useState<ReceiveWay>(start);
  const way = canKeepBooks ? chosen : "client";
  return (
    <FormModal onClose={onClose} title="รับเงิน">
      {(saving) => <div className="space-y-5">
        {canKeepBooks && !invoiceId && (
          <fieldset disabled={saving}><ChoiceChips<ReceiveWay> label="รับเงินจาก" columns={3} value={way} onChange={setWay} options={[{ value: "client", label: "ลูกค้า" }, { value: "fund", label: "กองกลาง" }, { value: "other", label: "อื่นๆ" }]} /></fieldset>
        )}
        {way === "client" && (rows ? <ReceiveInvoice rows={rows} invoiceId={invoiceId} onClose={onClose} onCreateInvoice={onCreateInvoice} onOpenDocument={onOpenDocument} /> : <ListSkeleton rows={3} label="กำลังโหลดใบแจ้งหนี้" />)}
        {way === "fund" && <WithBooks state={state}>{(books) => <ReceiveFund books={books} onDone={onClose} />}</WithBooks>}
        {way === "other" && <WithBooks state={state}>{(books) => <EntryForm key="income" books={books} type="income" onDone={onClose} />}</WithBooks>}
      </div>}
    </FormModal>
  );
}

export function PayMoney({ payeeId, state, onClose }: { payeeId?: string; state: BooksState; onClose: () => void }) {
  const [way, setWay] = useState<PayWay>("team");
  return (
    <FormModal onClose={onClose} title="จ่ายเงิน">
      {(saving) => <div className="space-y-5">
        {!payeeId && <fieldset disabled={saving}><ChoiceChips<PayWay> label="จ่ายให้" columns={2} value={way} onChange={setWay} options={[{ value: "team", label: "คนในทีม" }, { value: "other", label: "ค่าใช้จ่ายอื่น" }]} /></fieldset>}
        <WithBooks state={state}>
          {(books) => (way === "team" ? <PayTeam books={books} payeeId={payeeId} onDone={onClose} /> : <EntryForm key="expense" books={books} type="expense" onDone={onClose} />)}
        </WithBooks>
      </div>}
    </FormModal>
  );
}
