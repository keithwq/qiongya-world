import React, { useState } from 'react';
import { PackageCheck, Ship, Truck } from 'lucide-react';
import { CRAFT_RECIPES, CROP_SPECS } from '../data/worldData';
import type { CraftProductId, CropId, RedemptionOrder, Resident } from '../types/world';
import { ModalDialog } from './ModalDialog';

interface RedeemModalProps {
  open: boolean;
  onClose: () => void;
  resident: Resident;
  orders: RedemptionOrder[];
  onRedeem: (payload: {
    kind: 'crop' | 'crafted';
    itemId: CropId | CraftProductId;
    quantity: number;
    recipient: string;
    phone: string;
    address: string;
  }) => boolean;
}

export const RedeemModal: React.FC<RedeemModalProps> = ({
  open,
  onClose,
  resident,
  orders,
  onRedeem,
}) => {
  const [kind, setKind] = useState<'crop' | 'crafted'>('crop');
  const [itemId, setItemId] = useState<string>('tea');
  const [quantity, setQuantity] = useState(1);
  const [recipient, setRecipient] = useState(resident.name);
  const [phone, setPhone] = useState('13900138800');
  const [address, setAddress] = useState(`${resident.city}市中心示范收货地址`);

  const maxAvail =
    kind === 'crop'
      ? resident.inventory[itemId as CropId] ?? 0
      : resident.crafted[itemId as CraftProductId] ?? 0;

  const handleKindChange = (nextKind: 'crop' | 'crafted') => {
    setKind(nextKind);
    if (nextKind === 'crop') {
      const firstAvail = (Object.keys(CROP_SPECS) as CropId[]).find(
        (c) => resident.inventory[c] > 0
      );
      setItemId(firstAvail ?? 'areca');
    } else {
      const firstCraft = CRAFT_RECIPES.find((r) => (resident.crafted[r.id] ?? 0) > 0);
      setItemId(firstCraft?.id ?? CRAFT_RECIPES[0].id);
    }
    setQuantity(1);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.checkValidity() || maxAvail < quantity) return;
    const ok = onRedeem({
      kind,
      itemId: itemId as CropId | CraftProductId,
      quantity,
      recipient,
      phone,
      address,
    });
    if (ok) {
      setQuantity(1);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="琼崖提货港 · 线下实物冷链核销发货"
      subtitle="将数字孪生世界中锁定的农产品提货凭证或非遗深加工礼盒，核销为海南产地冷链直邮实物"
      width="xl"
    >
      <div className="redeem-layout">
        <form onSubmit={handleSubmit} className="redeem-form">
          <div className="pill-switch">
            <button
              type="button"
              className={`pill-btn ${kind === 'crop' ? 'is-active' : ''}`}
              onClick={() => handleKindChange('crop')}
            >
              提取原产农货凭证
            </button>
            <button
              type="button"
              className={`pill-btn ${kind === 'crafted' ? 'is-active' : ''}`}
              onClick={() => handleKindChange('crafted')}
            >
              提取深加工尊享礼盒
            </button>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="redeem-item">选择提货标的</label>
              <select
                id="redeem-item"
                value={itemId}
                onChange={(e) => {
                  setItemId(e.target.value);
                  setQuantity(1);
                }}
              >
                {kind === 'crop'
                  ? (Object.keys(CROP_SPECS) as CropId[]).map((cid) => (
                      <option key={cid} value={cid}>
                        {CROP_SPECS[cid].name}（可提 {resident.inventory[cid]} {CROP_SPECS[cid].unit}）
                      </option>
                    ))
                  : CRAFT_RECIPES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}（可提 {resident.crafted[r.id] ?? 0} 件）
                      </option>
                    ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="redeem-qty">本次核销数量</label>
              <span id="redeem-qty-hint" className="field-hint">
                当前可用库存：{maxAvail}
              </span>
              <input
                id="redeem-qty"
                type="number"
                required
                min={1}
                max={Math.max(1, maxAvail)}
                aria-describedby="redeem-qty-hint"
                data-error="redeem-qty-error"
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
              />
              <div id="redeem-qty-error" className="error-msg">
                <span role="img" aria-label="错误">⚠️</span> 核销数量需在 1 至可用库存之间。
              </div>
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="redeem-recipient">收件人姓名 *</label>
              <span id="redeem-rec-hint" className="field-hint">
                用于海南冷链面单打印
              </span>
              <input
                id="redeem-recipient"
                type="text"
                required
                minLength={2}
                autoFocus
                aria-describedby="redeem-rec-hint"
                data-error="redeem-rec-error"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
              />
              <div id="redeem-rec-error" className="error-msg">
                <span role="img" aria-label="错误">⚠️</span> 请填写至少 2 位收件人姓名。
              </div>
            </div>

            <div className="field">
              <label htmlFor="redeem-phone">联系电话 *</label>
              <span id="redeem-phone-hint" className="field-hint">
                11 位中国大陆手机号
              </span>
              <input
                id="redeem-phone"
                type="tel"
                required
                pattern="^1\d{10}$"
                aria-describedby="redeem-phone-hint"
                data-error="redeem-phone-error"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <div id="redeem-phone-error" className="error-msg">
                <span role="img" aria-label="错误">⚠️</span> 请输入正确的 11 位手机号码（1 开头）。
              </div>
            </div>
          </div>

          <div className="field">
            <label htmlFor="redeem-address">线下详细收货地址 *</label>
            <span id="redeem-addr-hint" className="field-hint">
              支持全国顺丰航空冷链 48h 鲜达（演示模式本地保存，不发生真实扣款）
            </span>
            <input
              id="redeem-address"
              type="text"
              required
              minLength={6}
              aria-describedby="redeem-addr-hint"
              data-error="redeem-addr-error"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <div id="redeem-addr-error" className="error-msg">
              <span role="img" aria-label="错误">⚠️</span> 请输入至少 6 个字符的详细收货地址。
            </div>
          </div>

          <button type="submit" className="btn-primary btn-full" disabled={maxAvail < 1}>
            <Ship size={16} />{' '}
            {maxAvail < 1 ? '当前标的暂无可提余额，请先前往墟市购入或加工' : '确认核销凭证并安排海南冷链发运'}
          </button>
        </form>

        <section className="orders-panel">
          <h3>
            <Truck size={16} /> 琼崖提货港发运记录（{orders.length} 单）
          </h3>
          <div className="orders-list scroller">
            {orders.map((ord) => (
              <article key={ord.id} className="order-card">
                <div className="order-top">
                  <strong>{ord.itemName}</strong>
                  <span className="order-status">
                    <PackageCheck size={13} /> {ord.status}
                  </span>
                </div>
                <div className="order-meta">
                  <span>数量：{ord.quantityLabel}</span>
                  <span>提货股东：{ord.residentName}</span>
                </div>
                <div className="order-meta">
                  <span>单号：{ord.orderNo}</span>
                  <span>冷链运单：{ord.trackingNo}</span>
                </div>
                <div className="order-addr">
                  收件：{ord.recipient} · {ord.address}
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </ModalDialog>
  );
};
