import React, { useState } from 'react';
import { ArrowLeftRight, Hammer, ShoppingBag, TrendingUp } from 'lucide-react';
import { CRAFT_RECIPES, CROP_SPECS, TIER_SPECS } from '../data/worldData';
import type { CraftProductId, CropId, MarketState, Resident } from '../types/world';
import { ModalDialog } from './ModalDialog';

interface MarketModalProps {
  open: boolean;
  onClose: () => void;
  resident: Resident;
  market: MarketState;
  onBuySpot: (crop: CropId, amount: number) => boolean;
  onSellSpot: (crop: CropId, amount: number) => boolean;
  onBuyListing: (listingId: string) => boolean;
  onBarter: (fromCrop: CropId, fromAmount: number, toCrop: CropId) => boolean;
  onCraft: (recipeId: CraftProductId) => boolean;
}

function Sparkline({ data, color }: { data: number[]; color: string }) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = Math.max(1, max - min);
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * 100;
      const y = 26 - ((v - min) / range) * 22;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg viewBox="0 0 100 28" className="sparkline-svg" aria-hidden="true">
      <polyline fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
}

export const MarketModal: React.FC<MarketModalProps> = ({
  open,
  onClose,
  resident,
  market,
  onBuySpot,
  onSellSpot,
  onBuyListing,
  onBarter,
  onCraft,
}) => {
  const [tab, setTab] = useState<'spot' | 'barter' | 'craft'>('spot');
  const [tradeQty, setTradeQty] = useState<Record<CropId, number>>({
    areca: 2,
    tea: 1,
    durian: 1,
    agarwood: 1,
  });

  const [fromCrop, setFromCrop] = useState<CropId>('areca');
  const [toCrop, setToCrop] = useState<CropId>('durian');
  const [barterAmt, setBarterAmt] = useState(6);

  const fromVal = market.prices[fromCrop] * barterAmt;
  const estOut = fromCrop === toCrop ? 0 : Math.floor(fromVal / market.prices[toCrop]);
  const estChange = fromCrop === toCrop ? 0 : fromVal - estOut * market.prices[toCrop];

  const feeMultiplier = resident.tier === '168888' ? 0 : resident.tier === '9988' ? 0.85 : 1;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="琼崖云境墟市 · 提货前流转与深加工工坊"
      subtitle={`当前操作分身：${resident.name}（${TIER_SPECS[resident.tier].badge}） · 可用岛币 ¥${resident.coins.toLocaleString()}`}
      width="xl"
    >
      <div className="modal-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'spot'}
          className={`tab-btn ${tab === 'spot' ? 'is-active' : ''}`}
          onClick={() => setTab('spot')}
        >
          <TrendingUp size={15} /> 提货凭证行情 & 岛民挂单
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'barter'}
          className={`tab-btn ${tab === 'barter' ? 'is-active' : ''}`}
          onClick={() => setTab('barter')}
        >
          <ArrowLeftRight size={15} /> 跨品类以物易物
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'craft'}
          className={`tab-btn ${tab === 'craft' ? 'is-active' : ''}`}
          onClick={() => setTab('craft')}
        >
          <Hammer size={15} /> 非遗深加工礼盒工坊
        </button>
      </div>

      {tab === 'spot' && (
        <div className="market-spot-layout">
          <div className="crop-market-grid">
            {(Object.keys(CROP_SPECS) as CropId[]).map((cid) => {
              const spec = CROP_SPECS[cid];
              const price = market.prices[cid];
              const hist = market.history[cid];
              const prev = hist[hist.length - 2] ?? spec.basePrice;
              const diffPct = (((price - prev) / prev) * 100).toFixed(1);
              const isUp = price >= prev;
              const qty = tradeQty[cid];
              const held = resident.inventory[cid];

              return (
                <div key={cid} className="market-crop-card">
                  <div className="mcc-head">
                    <div>
                      <span className="mcc-dot" style={{ background: spec.color }} />
                      <strong>{spec.name}</strong>
                    </div>
                    <span className={`mcc-delta ${isUp ? 'is-up' : 'is-down'}`}>
                      {isUp ? '+' : ''}
                      {diffPct}%
                    </span>
                  </div>
                  <div className="mcc-price-row">
                    <div className="mcc-price">
                      ¥{price.toLocaleString()}
                      <small>/{spec.unit}</small>
                    </div>
                    <Sparkline data={hist} color={spec.color} />
                  </div>
                  <div className="mcc-meta">
                    <span>产地：{spec.origin}</span>
                    <span>
                      已持有：<strong>{held}</strong> {spec.unit}
                    </span>
                  </div>
                  <div className="mcc-actions">
                    <input
                      type="number"
                      min={1}
                      max={99}
                      aria-label={`${spec.name}交易数量`}
                      value={qty}
                      onChange={(e) =>
                        setTradeQty((p) => ({
                          ...p,
                          [cid]: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="btn-buy"
                      onClick={() => onBuySpot(cid, qty)}
                    >
                      买入 (¥{(qty * price).toLocaleString()})
                    </button>
                    <button
                      type="button"
                      className="btn-sell"
                      disabled={held < qty}
                      onClick={() => onSellSpot(cid, qty)}
                    >
                      转让
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <section className="listings-panel">
            <h3>
              <ShoppingBag size={16} /> 岛民点对点挂单广场（实时更新）
            </h3>
            {market.listings.length === 0 ? (
              <p className="muted-note">当前暂无其他岛民挂单，AI 分身巡逛墟市时会自动挂出多余份额。</p>
            ) : (
              <div className="listings-list">
                {market.listings.map((lst) => {
                  const spec = CROP_SPECS[lst.crop];
                  const total = lst.amount * lst.pricePerUnit;
                  const isMine = lst.sellerId === resident.id;
                  return (
                    <div key={lst.id} className="listing-row">
                      <div className="listing-info">
                        <span
                          className="mini-tier-dot"
                          style={{ background: TIER_SPECS[lst.sellerTier].accentColor }}
                        />
                        <strong>{lst.sellerName}</strong>
                        <span className="listing-item">
                          出让 {lst.amount} {spec.unit} {spec.name}
                        </span>
                      </div>
                      <div className="listing-right">
                        <span className="listing-price">
                          ¥{lst.pricePerUnit}/{spec.unit} · 合计 ¥{total.toLocaleString()}
                        </span>
                        <button
                          type="button"
                          className="btn-primary btn-xs"
                          disabled={isMine || resident.coins < total}
                          onClick={() => onBuyListing(lst.id)}
                        >
                          {isMine ? '我的挂单' : '立即拍下'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'barter' && (
        <div className="barter-panel">
          <p className="barter-lead">
            在提取线下实物前，支持按墟市实时公允价将富余的槟榔、茶青等提货权凭证，直接置换成树熟榴莲或奇楠沉香份额，差额自动折算岛币找零。
          </p>
          <div className="barter-box">
            <div className="barter-side">
              <label htmlFor="barter-from">转出凭证品类</label>
              <select
                id="barter-from"
                value={fromCrop}
                onChange={(e) => setFromCrop(e.target.value as CropId)}
              >
                {(Object.keys(CROP_SPECS) as CropId[]).map((cid) => (
                  <option key={cid} value={cid}>
                    {CROP_SPECS[cid].name}（持有 {resident.inventory[cid]} {CROP_SPECS[cid].unit} · ¥
                    {market.prices[cid]}）
                  </option>
                ))}
              </select>
              <label htmlFor="barter-amt">转出数量（{CROP_SPECS[fromCrop].unit}）</label>
              <input
                id="barter-amt"
                type="number"
                min={1}
                max={Math.max(1, resident.inventory[fromCrop])}
                value={barterAmt}
                onChange={(e) => setBarterAmt(Math.max(1, Number(e.target.value) || 1))}
              />
              <div className="barter-val">转出总估值：¥{fromVal.toLocaleString()}</div>
            </div>

            <div className="barter-arrow">
              <ArrowLeftRight size={24} />
            </div>

            <div className="barter-side">
              <label htmlFor="barter-to">换入目标品类</label>
              <select
                id="barter-to"
                value={toCrop}
                onChange={(e) => setToCrop(e.target.value as CropId)}
              >
                {(Object.keys(CROP_SPECS) as CropId[]).map((cid) => (
                  <option key={cid} value={cid}>
                    {CROP_SPECS[cid].name}（现价 ¥{market.prices[cid]}/{CROP_SPECS[cid].unit}）
                  </option>
                ))}
              </select>
              <div className="barter-result-card">
                <div>
                  预计可得：
                  <strong>
                    {estOut} {CROP_SPECS[toCrop].unit}
                  </strong>{' '}
                  {CROP_SPECS[toCrop].name}
                </div>
                <span>找零岛币：+¥{estChange.toLocaleString()}</span>
              </div>
              <button
                type="button"
                className="btn-primary"
                disabled={
                  fromCrop === toCrop ||
                  estOut <= 0 ||
                  resident.inventory[fromCrop] < barterAmt
                }
                onClick={() => onBarter(fromCrop, barterAmt, toCrop)}
              >
                确认跨品类置换
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'craft' && (
        <div className="craft-grid">
          {CRAFT_RECIPES.map((rec) => {
            const srcSpec = CROP_SPECS[rec.sourceCrop];
            const fee = Math.round(rec.craftFee * feeMultiplier);
            const hasRaw = resident.inventory[rec.sourceCrop] >= rec.sourceAmount;
            const hasCoins = resident.coins >= fee;
            const ownedCount = resident.crafted[rec.id] ?? 0;

            return (
              <div key={rec.id} className="craft-card">
                <div className="craft-head">
                  <strong>{rec.name}</strong>
                  <span className="craft-badge">{rec.badge}</span>
                </div>
                <p className="craft-desc">{rec.description}</p>
                <div className="craft-req">
                  <span>
                    原料消耗：{srcSpec.name} × {rec.sourceAmount}
                    {srcSpec.unit}（现有 {resident.inventory[rec.sourceCrop]}）
                  </span>
                  <span>
                    工坊加工费：{fee === 0 ? '¥0（168,888 岛主尊免）' : `¥${fee}`}
                  </span>
                </div>
                <div className="craft-foot">
                  <span>
                    成品估值 <strong>¥{rec.estimatedValue.toLocaleString()}</strong> · 已制成{' '}
                    <strong>{ownedCount}</strong> 件
                  </span>
                  <button
                    type="button"
                    className="btn-primary btn-xs"
                    disabled={!hasRaw || !hasCoins}
                    onClick={() => onCraft(rec.id)}
                  >
                    立即加工
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </ModalDialog>
  );
};
