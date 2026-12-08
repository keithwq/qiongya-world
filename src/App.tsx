import React, { useMemo, useState } from 'react';
import {
  Bot,
  Box,
  Compass,
  Crown,
  Gamepad2,
  Leaf,
  Moon,
  Package,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Sparkles,
  Store,
  Sun,
  Sunrise,
  TrendingUp,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { CRAFT_RECIPES, CROP_SPECS, LANDMARKS, TIER_SPECS } from './data/worldData';
import { useWorldState } from './store/useWorldState';
import { WorldCanvas } from './components/WorldCanvas';
import { RecruitModal } from './components/RecruitModal';
import { MarketModal } from './components/MarketModal';
import { RedeemModal } from './components/RedeemModal';
import { FormaAssetsModal } from './components/FormaAssetsModal';
import type { CropId, Resident, SelectedEntity } from './types/world';

function computeResidentValuation(res: Resident, prices: Record<CropId, number>): number {
  const tierBase = TIER_SPECS[res.tier].price;
  const invVal = (Object.keys(CROP_SPECS) as CropId[]).reduce(
    (sum, cid) => sum + res.inventory[cid] * prices[cid],
    0
  );
  const craftVal = CRAFT_RECIPES.reduce(
    (sum, rec) => sum + (res.crafted[rec.id] ?? 0) * rec.estimatedValue,
    0
  );
  return tierBase + res.coins + invVal + craftVal;
}

export default function App() {
  const {
    world,
    activeResident,
    season,
    simSpeed,
    setSimSpeed,
    timeOfDay,
    setTimeOfDay,
    controlMode,
    setControlMode,
    selectedEntity,
    setSelectedEntity,
    toast,
    livePositionsRef,
    recruitResident,
    buyCropSpot,
    sellCropSpot,
    buyListing,
    barterSwap,
    craftProduct,
    redeemPhysical,
    distributeSeasonYield,
    setActiveResidentId,
    resetWorld,
  } = useWorldState();

  const [focusTarget, setFocusTarget] = useState<{
    position: [number, number, number];
    distance?: number;
    nonce: number;
  } | null>(null);

  const [rightTab, setRightTab] = useState<'logs' | 'inspect' | 'ranks'>('logs');
  const [rightOpen, setRightOpen] = useState(true);

  const [recruitOpen, setRecruitOpen] = useState(false);
  const [recruitPlotId, setRecruitPlotId] = useState<string | null>(null);
  const [marketOpen, setMarketOpen] = useState(false);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [formaOpen, setFormaOpen] = useState(false);

  const openPlotsCount = useMemo(
    () => world.plots.filter((p) => !p.residentId).length,
    [world.plots]
  );

  const flyTo = (position: [number, number, number], distance = 22) => {
    setFocusTarget({ position, distance, nonce: Date.now() });
  };

  const handleSelectEntity = (entity: SelectedEntity) => {
    setSelectedEntity(entity);
    if (!entity) return;
    setRightOpen(true);
    setRightTab('inspect');

    if (entity.type === 'resident') {
      const pos = livePositionsRef.current[entity.id];
      const res = world.residents.find((r) => r.id === entity.id);
      if (pos) flyTo(pos, 15);
      else if (res) flyTo(res.position, 15);
    } else if (entity.type === 'plot') {
      const plot = world.plots.find((p) => p.id === entity.id);
      if (plot) flyTo(plot.position, 18);
    } else if (entity.type === 'landmark') {
      flyTo(LANDMARKS[entity.id].position, 20);
    }
  };

  const handleOpenRecruitForPlot = (plotId: string) => {
    setRecruitPlotId(plotId);
    setRecruitOpen(true);
  };

  const handleToggleControlMode = () => {
    if (controlMode === 'ai') {
      setControlMode('manual');
      const pos = livePositionsRef.current[activeResident.id] ?? activeResident.position;
      flyTo(pos, 14);
    } else {
      setControlMode('ai');
    }
  };

  const rankedResidents = useMemo(() => {
    return [...world.residents]
      .map((r) => ({ res: r, valuation: computeResidentValuation(r, world.market.prices) }))
      .sort((a, b) => b.valuation - a.valuation);
  }, [world.residents, world.market.prices]);

  const activeTierSpec = TIER_SPECS[activeResident.tier];
  const activeCraftCount = CRAFT_RECIPES.reduce(
    (acc, r) => acc + (activeResident.crafted[r.id] ?? 0),
    0
  );

  const renderInspector = () => {
    if (!selectedEntity) {
      return (
        <div className="inspect-empty">
          <Compass size={26} />
          <p>点击三维海岛中的任意建筑、农作物、空地块、墟市、码头或漫步居民，即可查看实时数字孪生档案。</p>
        </div>
      );
    }

    if (selectedEntity.type === 'resident') {
      const res = world.residents.find((r) => r.id === selectedEntity.id);
      if (!res) return null;
      const spec = TIER_SPECS[res.tier];
      const val = computeResidentValuation(res, world.market.prices);
      const isActive = res.id === activeResident.id;
      return (
        <div className="inspect-card">
          <div className="inspect-head">
            <span className="inspect-chip" style={{ background: spec.accentColor }}>
              {spec.badge}
            </span>
            <h3>{res.name}</h3>
            <p className="inspect-sub">{res.shareholderAlias} · {res.persona}</p>
          </div>
          <p className="inspect-quote">「{res.speechBubble ?? res.statusText}」</p>
          <p className="inspect-bio">{res.personality}</p>
          <div className="inspect-kv-grid">
            <div>
              <span>庄园宅邸</span>
              <strong>{res.estateTitle}</strong>
            </div>
            <div>
              <span>综合权益估值</span>
              <strong>¥{val.toLocaleString()}</strong>
            </div>
            <div>
              <span>可用虚拟岛币</span>
              <strong>¥{res.coins.toLocaleString()}</strong>
            </div>
            <div>
              <span>墟市成交 / 声望</span>
              <strong>{res.tradesCompleted} 笔 / {res.reputation}</strong>
            </div>
          </div>
          <div className="inspect-crops-mini">
            {(Object.keys(CROP_SPECS) as CropId[]).map((cid) => (
              <div key={cid} className="mini-crop-box">
                <span>{CROP_SPECS[cid].name.slice(-2)}</span>
                <strong>
                  {res.inventory[cid]} {CROP_SPECS[cid].unit}
                </strong>
              </div>
            ))}
          </div>
          <div className="inspect-actions">
            {!isActive ? (
              <button
                type="button"
                className="btn-primary btn-xs"
                onClick={() => setActiveResidentId(res.id)}
              >
                切换为当前操作分身
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary btn-xs"
                onClick={handleToggleControlMode}
              >
                {controlMode === 'manual' ? '交回 AI 托管' : '接管此分身漫游'}
              </button>
            )}
            <button type="button" className="btn-secondary btn-xs" onClick={() => setMarketOpen(true)}>
              进入墟市交易
            </button>
          </div>
        </div>
      );
    }

    if (selectedEntity.type === 'plot') {
      const plot = world.plots.find((p) => p.id === selectedEntity.id);
      if (!plot) return null;
      const spec = TIER_SPECS[plot.tier];
      const owner = plot.residentId
        ? world.residents.find((r) => r.id === plot.residentId)
        : null;
      return (
        <div className="inspect-card">
          <div className="inspect-head">
            <span className="inspect-chip" style={{ background: spec.accentColor }}>
              {spec.badge}
            </span>
            <h3>{plot.name}</h3>
            <p className="inspect-sub">
              {plot.zone} · 地块 {plot.id} · 海拔 {plot.position[1].toFixed(1)}m
            </p>
          </div>
          <p className="inspect-bio">{spec.plotDescription}</p>
          <div className="inspect-kv-grid">
            <div>
              <span>建筑规格</span>
              <strong>{spec.houseName}</strong>
            </div>
            <div>
              <span>权属状态</span>
              <strong>{owner ? `已入驻（${owner.name}）` : '待招收新股东'}</strong>
            </div>
          </div>
          <div className="inspect-actions">
            {owner ? (
              <button
                type="button"
                className="btn-primary btn-xs"
                onClick={() => handleSelectEntity({ type: 'resident', id: owner.id })}
              >
                查看房主数字分身
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary btn-xs"
                onClick={() => handleOpenRecruitForPlot(plot.id)}
              >
                <UserPlus size={14} /> 立即认购入驻此地块
              </button>
            )}
          </div>
        </div>
      );
    }

    if (selectedEntity.type === 'crop') {
      const spec = CROP_SPECS[selectedEntity.id];
      const price = world.market.prices[selectedEntity.id];
      return (
        <div className="inspect-card">
          <div className="inspect-head">
            <span className="inspect-chip" style={{ background: spec.color }}>
              海南高价值农作物
            </span>
            <h3>{spec.name}</h3>
            <p className="inspect-sub">{spec.origin} · {spec.enName}</p>
          </div>
          <p className="inspect-bio">{spec.tagline}</p>
          <div className="inspect-kv-grid">
            <div>
              <span>墟市实时凭证价</span>
              <strong>
                ¥{price.toLocaleString()} / {spec.unit}
              </strong>
            </div>
            <div>
              <span>当前分身持有</span>
              <strong>
                {activeResident.inventory[selectedEntity.id]} {spec.unit}
              </strong>
            </div>
          </div>
          <div className="inspect-actions">
            <button type="button" className="btn-primary btn-xs" onClick={() => setMarketOpen(true)}>
              去墟市买卖 / 以物易物
            </button>
            <button type="button" className="btn-secondary btn-xs" onClick={() => setRedeemOpen(true)}>
              申请实物提货
            </button>
          </div>
        </div>
      );
    }

    if (selectedEntity.type === 'landmark') {
      const lm = LANDMARKS[selectedEntity.id];
      return (
        <div className="inspect-card">
          <div className="inspect-head">
            <span className="inspect-chip" style={{ background: '#1e7d82' }}>
              海岛核心地标
            </span>
            <h3>{lm.name}</h3>
            <p className="inspect-sub">{lm.subtitle}</p>
          </div>
          <div className="inspect-actions">
            {selectedEntity.id === 'bazaar' && (
              <button type="button" className="btn-primary btn-xs" onClick={() => setMarketOpen(true)}>
                <Store size={14} /> 打开云境墟市交易大厅
              </button>
            )}
            {selectedEntity.id === 'harbor' && (
              <button type="button" className="btn-primary btn-xs" onClick={() => setRedeemOpen(true)}>
                <Package size={14} /> 办理线下实物冷链提货
              </button>
            )}
            {selectedEntity.id === 'spring' && (
              <button
                type="button"
                className="btn-primary btn-xs"
                onClick={() => {
                  setRecruitPlotId('P-168888-02');
                  setRecruitOpen(true);
                }}
              >
                <Crown size={14} /> 查看 168,888 沉香庄园席位
              </button>
            )}
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="app-shell">
      {/* Full-Viewport Interactive 3D World powered by Forma GLBs */}
      <WorldCanvas
        plots={world.plots}
        residents={world.residents}
        activeResidentId={world.activeResidentId}
        controlMode={controlMode}
        timeOfDay={timeOfDay}
        simSpeed={simSpeed}
        focusTarget={focusTarget}
        livePositionsRef={livePositionsRef}
        onSelectEntity={handleSelectEntity}
        onOpenRecruitForPlot={handleOpenRecruitForPlot}
      />

      {/* Top Glass Header Bar */}
      <header className="hud-topbar">
        <div className="brand-cluster">
          <div className="brand-logo">
            <Leaf size={18} />
          </div>
          <div>
            <div className="brand-name">
              琼崖·云境庄园 <span className="brand-tag">Forma Rust 3D</span>
            </div>
            <div className="brand-sub">
              第 <strong>{world.day}</strong> 日 · {season} · 居民 {world.residents.length}/
              {world.plots.length} 席
            </div>
          </div>
          <button
            type="button"
            className="harvest-trigger-btn"
            title="结算本季全体股东锁定的海南农产品收益"
            onClick={distributeSeasonYield}
          >
            <Sparkles size={14} /> 结算一季丰收
          </button>
        </div>

        {/* Camera Teleport Landmarks */}
        <nav className="teleport-strip" aria-label="三维海岛快捷视角">
          <button type="button" onClick={() => flyTo([0, 2, 2], 58)}>
            全岛俯瞰
          </button>
          <button type="button" onClick={() => flyTo(LANDMARKS.bazaar.position, 19)}>
            云境墟市
          </button>
          <button type="button" onClick={() => flyTo([-9, 5.6, -15], 22)}>
            沉香秘境
          </button>
          <button type="button" onClick={() => flyTo([8, 3.2, -10], 24)}>
            茶果梯田
          </button>
          <button type="button" onClick={() => flyTo(LANDMARKS.harbor.position, 22)}>
            提货港湾
          </button>
        </nav>

        {/* Environment & Simulation Controls */}
        <div className="env-controls">
          <div className="seg-group" role="group" aria-label="海岛天色切换">
            <button
              type="button"
              className={timeOfDay === 'day' ? 'is-active' : ''}
              title="南海晴日"
              aria-label="南海晴日"
              onClick={() => setTimeOfDay('day')}
            >
              <Sun size={14} />
            </button>
            <button
              type="button"
              className={timeOfDay === 'sunset' ? 'is-active' : ''}
              title="落日椰风"
              aria-label="落日椰风"
              onClick={() => setTimeOfDay('sunset')}
            >
              <Sunrise size={14} />
            </button>
            <button
              type="button"
              className={timeOfDay === 'night' ? 'is-active' : ''}
              title="渔火夜色"
              aria-label="渔火夜色"
              onClick={() => setTimeOfDay('night')}
            >
              <Moon size={14} />
            </button>
          </div>

          <div className="seg-group" role="group" aria-label="世界演化速度">
            <button
              type="button"
              className={simSpeed === 0 ? 'is-active' : ''}
              title="暂停 AI 演化"
              aria-label="暂停"
              onClick={() => setSimSpeed(0)}
            >
              <Pause size={13} />
            </button>
            <button
              type="button"
              className={simSpeed === 1 ? 'is-active' : ''}
              title="1x 正常速度"
              aria-label="1倍速"
              onClick={() => setSimSpeed(1)}
            >
              <Play size={13} />
            </button>
            <button
              type="button"
              className={simSpeed === 3 ? 'is-active' : ''}
              title="3x 快速演化"
              aria-label="3倍速"
              onClick={() => setSimSpeed(3)}
            >
              <Zap size={13} />
            </button>
          </div>

          <button
            type="button"
            className="hud-chip-btn"
            onClick={() => setFormaOpen(true)}
            title="查看由 Forma 纯 Rust 引擎生成的 3D 模型清单与四视图"
          >
            <Box size={14} /> Forma 资产
          </button>

          <button
            type="button"
            className="hud-icon-btn"
            onClick={resetWorld}
            title="重置演示世界"
            aria-label="重置演示世界"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </header>

      {/* Left Floating Card: Active Shareholder Digital Twin & Hybrid Control */}
      <aside className="hud-left-card" aria-label="当前操作数字孪生分身">
        <div className="twin-header">
          <div>
            <div className="twin-name-row">
              <strong>{activeResident.name}</strong>
              <span className="tier-pill" style={{ background: activeTierSpec.accentColor }}>
                {activeTierSpec.badge}
              </span>
            </div>
            <div className="twin-sub">
              {activeResident.city} · {activeResident.estateTitle}
            </div>
          </div>
          <select
            className="resident-switcher"
            aria-label="切换体验其他虚拟股东分身"
            value={activeResident.id}
            onChange={(e) => {
              setActiveResidentId(e.target.value);
              const pos = livePositionsRef.current[e.target.value];
              if (pos) flyTo(pos, 16);
            }}
          >
            {world.residents.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} (¥{TIER_SPECS[r.tier].price.toLocaleString()})
              </option>
            ))}
          </select>
        </div>

        <div className="twin-balance-bar">
          <div>
            <span>虚拟岛币</span>
            <strong>¥{activeResident.coins.toLocaleString()}</strong>
          </div>
          <div>
            <span>深加工礼盒</span>
            <strong>{activeCraftCount} 件</strong>
          </div>
          <div>
            <span>综合估值</span>
            <strong>
              ¥{computeResidentValuation(activeResident, world.market.prices).toLocaleString()}
            </strong>
          </div>
        </div>

        <div className="twin-crop-strip">
          {(Object.keys(CROP_SPECS) as CropId[]).map((cid) => (
            <button
              key={cid}
              type="button"
              className="twin-crop-item"
              onClick={() => handleSelectEntity({ type: 'crop', id: cid })}
            >
              <span className="dot" style={{ background: CROP_SPECS[cid].color }} />
              <span className="label">{CROP_SPECS[cid].name.slice(-2)}</span>
              <strong>
                {activeResident.inventory[cid]}
                <small>{CROP_SPECS[cid].unit}</small>
              </strong>
            </button>
          ))}
        </div>

        <div className="hybrid-control-box">
          <button
            type="button"
            className={`hybrid-btn ${controlMode === 'manual' ? 'is-manual' : ''}`}
            onClick={handleToggleControlMode}
          >
            {controlMode === 'manual' ? (
              <>
                <Bot size={16} /> 交回 AI 24h 自主托管
              </>
            ) : (
              <>
                <Gamepad2 size={16} /> 接管分身 · 亲自 3D 漫游
              </>
            )}
          </button>
          <p className="hybrid-hint">
            {controlMode === 'manual'
              ? '已进入真人接管：按 WASD / 方向键漫游，或 Shift+点击地形行走。'
              : `AI 托管中：${activeResident.statusText}`}
          </p>
        </div>
      </aside>

      {/* Right Floating Collapsible Drawer: Live Logs / Inspector / Shareholder Ranks */}
      <aside className={`hud-right-drawer ${rightOpen ? 'is-open' : 'is-collapsed'}`}>
        <div className="drawer-tabs">
          <button
            type="button"
            className={rightTab === 'logs' && rightOpen ? 'is-active' : ''}
            onClick={() => {
              setRightTab('logs');
              setRightOpen(true);
            }}
          >
            <ScrollText size={14} /> 生态日志
          </button>
          <button
            type="button"
            className={rightTab === 'inspect' && rightOpen ? 'is-active' : ''}
            onClick={() => {
              setRightTab('inspect');
              setRightOpen(true);
            }}
          >
            <Compass size={14} /> 详情检查
          </button>
          <button
            type="button"
            className={rightTab === 'ranks' && rightOpen ? 'is-active' : ''}
            onClick={() => {
              setRightTab('ranks');
              setRightOpen(true);
            }}
          >
            <Users size={14} /> 股东席位
          </button>
          <button
            type="button"
            className="drawer-collapse-btn"
            aria-label={rightOpen ? '收起侧边栏' : '展开侧边栏'}
            onClick={() => setRightOpen((o) => !o)}
          >
            {rightOpen ? '收起' : '展开'}
          </button>
        </div>

        {rightOpen && (
          <div className="drawer-body scroller">
            {rightTab === 'logs' && (
              <div className="log-list">
                {world.logs.map((log) => (
                  <article key={log.id} className={`log-item log-${log.category}`}>
                    <div className="log-meta">
                      <strong>{log.actorName}</strong>
                      <span>
                        第{log.day}日 {log.timeLabel}
                      </span>
                    </div>
                    <p>{log.message}</p>
                  </article>
                ))}
              </div>
            )}

            {rightTab === 'inspect' && renderInspector()}

            {rightTab === 'ranks' && (
              <div className="rank-list">
                <div className="tier-quota-bar">
                  {(['998', '9988', '168888'] as const).map((tid) => {
                    const total = world.plots.filter((p) => p.tier === tid).length;
                    const occ = world.plots.filter((p) => p.tier === tid && p.residentId).length;
                    return (
                      <div key={tid} className="quota-pill">
                        <span style={{ color: TIER_SPECS[tid].accentColor }}>
                          ¥{TIER_SPECS[tid].price.toLocaleString()}
                        </span>
                        <strong>
                          {occ}/{total}
                        </strong>
                      </div>
                    );
                  })}
                </div>
                {rankedResidents.map(({ res, valuation }, idx) => (
                  <button
                    key={res.id}
                    type="button"
                    className={`rank-row ${res.id === activeResident.id ? 'is-active' : ''}`}
                    onClick={() => handleSelectEntity({ type: 'resident', id: res.id })}
                  >
                    <span className="rank-idx">#{idx + 1}</span>
                    <div className="rank-info">
                      <strong>
                        {res.name}{' '}
                        <em style={{ color: TIER_SPECS[res.tier].accentColor }}>
                          {TIER_SPECS[res.tier].label}
                        </em>
                      </strong>
                      <span>
                        {res.city} · {res.estateTitle}
                      </span>
                    </div>
                    <div className="rank-val">¥{valuation.toLocaleString()}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Bottom Floating Action Dock */}
      <nav className="hud-bottom-dock" aria-label="核心庄园功能">
        <button
          type="button"
          className="dock-btn dock-btn--accent"
          onClick={() => {
            setRecruitPlotId(null);
            setRecruitOpen(true);
          }}
        >
          <UserPlus size={18} />
          <span>招收新居民入驻</span>
          {openPlotsCount > 0 && <em className="dock-badge">余 {openPlotsCount} 席</em>}
        </button>

        <button type="button" className="dock-btn" onClick={() => setMarketOpen(true)}>
          <TrendingUp size={18} />
          <span>云境墟市交易</span>
          <em className="dock-sub">沉香 ¥{world.market.prices.agarwood}</em>
        </button>

        <button type="button" className="dock-btn" onClick={() => setRedeemOpen(true)}>
          <Package size={18} />
          <span>线下实物提货</span>
          <em className="dock-sub">{world.redemptions.length} 单已发</em>
        </button>
      </nav>

      {/* Subtle Compliance & Engine Watermark */}
      <div className="hud-footnote">
        海南农业数字孪生与预售提货权益互动演示系统 · 3D 模型由 Rust 无头引擎 Forma 编译生成
      </div>

      {/* Transient Toast Notification */}
      {toast && (
        <div className="hud-toast" role="status" aria-live="polite">
          <Sparkles size={15} /> {toast}
        </div>
      )}

      {/* Native <dialog> Modals */}
      <RecruitModal
        open={recruitOpen}
        onClose={() => setRecruitOpen(false)}
        plots={world.plots}
        preselectedPlotId={recruitPlotId}
        onRecruit={recruitResident}
      />

      <MarketModal
        open={marketOpen}
        onClose={() => setMarketOpen(false)}
        resident={activeResident}
        market={world.market}
        onBuySpot={buyCropSpot}
        onSellSpot={sellCropSpot}
        onBuyListing={buyListing}
        onBarter={barterSwap}
        onCraft={craftProduct}
      />

      <RedeemModal
        open={redeemOpen}
        onClose={() => setRedeemOpen(false)}
        resident={activeResident}
        orders={world.redemptions}
        onRedeem={redeemPhysical}
      />

      <FormaAssetsModal open={formaOpen} onClose={() => setFormaOpen(false)} />
    </div>
  );
}
