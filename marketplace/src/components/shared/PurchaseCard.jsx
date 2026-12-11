import Icon from '../../seller-pages/components/Icon';
import OrderItemThumb from './OrderItemThumb';
import { purchaseMoney } from './purchaseFormat';
import './PurchaseCard.css';

export function PurchaseStore({ name }) {
  return <span className="purchase-store"><Icon name="store" />{name}</span>;
}

export function PurchaseItem({ item, showStore = false }) {
  const description = [showStore && item.store_name, item.size, item.color, item.quantity ? 'Qty ' + item.quantity : '']
    .filter(Boolean).join(' · ');
  return (
    <div className="purchase-item">
      <div className="purchase-item__image"><OrderItemThumb item={item} /></div>
      <div className="purchase-item__description">
        <strong>{item.name}</strong>
        {description && <small>{description}</small>}
      </div>
      {item.subtotal != null && <strong className="purchase-item__price">{purchaseMoney(item.subtotal)}</strong>}
    </div>
  );
}
