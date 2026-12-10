import SellerShell from '../components/SellerShell';
import OrderCaseWorkspace from '../../components/shared/OrderCaseWorkspace';

export default function CasesPage() {
  return (
    <SellerShell>
      <section className="page-banner">
        <div>
          <h1>Cases &amp; Disputes</h1>
          <p>Review return and refund requests for your shop.</p>
        </div>
      </section>
      <OrderCaseWorkspace />
    </SellerShell>
  );
}
