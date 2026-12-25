import { PayableView } from "@/components/features/suppliers/payable-view";

/** Suppliers the owner still has to pay (client's Finance.pdf part 3). */
export default function WarehousePayablePage() {
  return <PayableView portal="warehouse" />;
}
