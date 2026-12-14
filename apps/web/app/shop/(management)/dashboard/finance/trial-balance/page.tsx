import LedgerPage from "../ledger/page";

/**
 * Trial Balance in the shop layout. Until a trial balance view exists it
 * shows the ledger, as the old app/(dashboard) alias did.
 */
export default function TrialBalancePage() {
  return <LedgerPage />;
}
