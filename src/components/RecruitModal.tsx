import React, { useEffect, useState } from 'react';
import { Check, Home, MapPin, Sparkles, UserPlus } from 'lucide-react';
import { CROP_SPECS, TIER_SPECS } from '../data/worldData';
import type { CropId, PlotSlot, TierId } from '../types/world';
import type { RecruitInput } from '../store/useWorldState';
import { ModalDialog } from './ModalDialog';

interface RecruitModalProps {
  open: boolean;
  onClose: () => void;
  plots: PlotSlot[];
  preselectedPlotId: string | null;
  onRecruit: (input: RecruitInput) => boolean;
}

const TUNIC_PALETTE = [
  { name: '椰林翠', hex: '#268c65' },
  { name: '南海青', hex: '#1d8a9c' },
  { name: '奇楠金', hex: '#bd8328' },
  { name: '黎锦红', hex: '#b84239' },
  { name: '海天蓝', hex: '#386ca6' },
  { name: '沉香紫', hex: '#774c8f' },
];

const PERSONA_PRESETS = [
  { label: '沉香收藏家', personality: '雅致稳健，偏好长线持有珍稀沉香与高端礼盒定制' },
  { label: '茶艺生活家', personality: '热衷品茗社交，常在云境墟市以茶会友、置换鲜果' },
  { label: '热带果园主', personality: '紧盯树熟榴莲与槟榔丰产周期，擅长波段挂单撮合' },
  { label: '数字游民', personality: '线上享受海岛慢生活，提货前靠以物易物赚取惊喜' },
];

export const RecruitModal: React.FC<RecruitModalProps> = ({
  open,
  onClose,
  plots,
  preselectedPlotId,
  onRecruit,
}) => {
  const openPlots = plots.filter((p) => !p.residentId);
  const initialPlot = openPlots.find((p) => p.id === preselectedPlotId) ?? openPlots[0];

  const [tier, setTier] = useState<TierId>(initialPlot?.tier ?? '9988');
  const [plotId, setPlotId] = useState<string>(initialPlot?.id ?? '');
  const [name, setName] = useState('');
  const [city, setCity] = useState('上海');
  const [persona, setPersona] = useState(PERSONA_PRESETS[1].label);
  const [personality, setPersonality] = useState(PERSONA_PRESETS[1].personality);
  const [estateTitle, setEstateTitle] = useState('');
  const [tunicColor, setTunicColor] = useState(TUNIC_PALETTE[1].hex);

  useEffect(() => {
    if (!open) return;
    if (preselectedPlotId) {
      const target = plots.find((p) => p.id === preselectedPlotId && !p.residentId);
      if (target) {
        setTier(target.tier);
        setPlotId(target.id);
        return;
      }
    }
    const matching = plots.filter((p) => !p.residentId && p.tier === tier);
    if (matching.length > 0 && !matching.some((p) => p.id === plotId)) {
      setPlotId(matching[0].id);
    } else if (matching.length === 0) {
      const anyOpen = plots.find((p) => !p.residentId);
      if (anyOpen) {
        setTier(anyOpen.tier);
        setPlotId(anyOpen.id);
      }
    }
  }, [open, preselectedPlotId, plots, tier, plotId]);

  const tierPlots = plots.filter((p) => !p.residentId && p.tier === tier);
  const tierSpec = TIER_SPECS[tier];

  const handleSelectTier = (nextTier: TierId) => {
    setTier(nextTier);
    const first = plots.find((p) => !p.residentId && p.tier === nextTier);
    setPlotId(first?.id ?? '');
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.checkValidity() || !plotId) return;
    const ok = onRecruit({
      name,
      city,
      tier,
      plotId,
      persona,
      personality,
      estateTitle,
      tunicColor,
    });
    if (ok) {
      setName('');
      setEstateTitle('');
      onClose();
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="招收新居民 · 线下虚拟股东数字孪生入驻"
      subtitle="选择 998 / 9,988 / 168,888 认购等级锁定海南农产品收益，即刻在 3D 海岛生成专属宅院、作物林与 24h AI 分身"
      width="xl"
    >
      {openPlots.length === 0 ? (
        <div className="empty-state-box">
          <Sparkles size={28} />
          <p>当前一期海岛 13 席虚拟股东领地已全部满员！可先体验现有居民交易，或点击右上角重置演示数据。</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="recruit-form">
          {/* Step 1: Tier Cards */}
          <section className="form-section">
            <h2 className="section-label">1. 选择认购等级（决定 3D 庄园建筑规格与锁定农产品产出）</h2>
            <div className="tier-grid">
              {(['998', '9988', '168888'] as TierId[]).map((tid) => {
                const spec = TIER_SPECS[tid];
                const availCount = plots.filter((p) => !p.residentId && p.tier === tid).length;
                const active = tier === tid;
                return (
                  <button
                    key={tid}
                    type="button"
                    disabled={availCount === 0}
                    className={`tier-card ${active ? 'is-selected' : ''}`}
                    style={{ '--tier-accent': spec.accentColor } as React.CSSProperties}
                    onClick={() => handleSelectTier(tid)}
                  >
                    <div className="tier-card-top">
                      <span className="tier-badge">{spec.label}</span>
                      <span className="tier-avail">剩余 {availCount} 席</span>
                    </div>
                    <div className="tier-price">¥{spec.price.toLocaleString()}</div>
                    <div className="tier-house">
                      <Home size={14} /> {spec.houseName}
                    </div>
                    <div className="tier-crops-summary">
                      {(Object.keys(spec.initialInventory) as CropId[])
                        .filter((cid) => spec.initialInventory[cid] > 0)
                        .map((cid) => (
                          <span key={cid} className="crop-chip">
                            {CROP_SPECS[cid].name.slice(-2)} ×{spec.initialInventory[cid]}
                            {CROP_SPECS[cid].unit}
                          </span>
                        ))}
                    </div>
                    <ul className="tier-perks">
                      {spec.perks.slice(0, 3).map((perk) => (
                        <li key={perk}>
                          <Check size={12} /> {perk}
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 2: Plot Selection & Digital Twin Profile */}
          <div className="recruit-two-col">
            <section className="form-section">
              <h2 className="section-label">2. 选定三维领地坐标（{tierSpec.zoneName}）</h2>
              <div className="plot-picker">
                {tierPlots.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`plot-option ${plotId === p.id ? 'is-selected' : ''}`}
                    onClick={() => setPlotId(p.id)}
                  >
                    <MapPin size={15} />
                    <div>
                      <strong>{p.name}</strong>
                      <span>
                        地块编号 {p.id} · 海拔 {p.position[1].toFixed(1)}m
                      </span>
                    </div>
                  </button>
                ))}
              </div>
              <p className="hint-inline">{tierSpec.plotDescription}</p>

              <div className="field" style={{ marginTop: '14px' }}>
                <label htmlFor="recruit-estate">庄园 / 宅院冠名（选填）</label>
                <span id="recruit-estate-hint" className="field-hint">
                  将显示于三维地图标牌，例如：南海听涛小院、奇楠藏香阁
                </span>
                <input
                  id="recruit-estate"
                  type="text"
                  maxLength={16}
                  placeholder={`默认：XX的${tierSpec.houseName}`}
                  aria-describedby="recruit-estate-hint"
                  value={estateTitle}
                  onChange={(e) => setEstateTitle(e.target.value)}
                />
              </div>
            </section>

            <section className="form-section">
              <h2 className="section-label">3. 定制股东数字孪生分身</h2>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="recruit-name">居民 / 股东昵称 *</label>
                  <span id="recruit-name-hint" className="field-hint">
                    2 至 10 个中文或字母字符
                  </span>
                  <input
                    id="recruit-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={10}
                    autoFocus
                    placeholder="如：陈清风"
                    aria-describedby="recruit-name-hint"
                    data-error="recruit-name-error"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <div id="recruit-name-error" className="error-msg">
                    <span role="img" aria-label="错误">⚠️</span> 请输入 2-10 位居民昵称。
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="recruit-city">线下所在城市 *</label>
                  <span id="recruit-city-hint" className="field-hint">
                    用于生成虚拟股东席位编号
                  </span>
                  <input
                    id="recruit-city"
                    type="text"
                    required
                    minLength={2}
                    maxLength={10}
                    placeholder="如：深圳 / 北京"
                    aria-describedby="recruit-city-hint"
                    data-error="recruit-city-error"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                  <div id="recruit-city-error" className="error-msg">
                    <span role="img" aria-label="错误">⚠️</span> 请填写线下所在城市。
                  </div>
                </div>
              </div>

              <div className="field">
                <label>AI 分身生活人设（托管模式下决定社交与交易风格）</label>
                <div className="preset-pills">
                  {PERSONA_PRESETS.map((pr) => (
                    <button
                      key={pr.label}
                      type="button"
                      className={`pill-btn ${persona === pr.label ? 'is-active' : ''}`}
                      onClick={() => {
                        setPersona(pr.label);
                        setPersonality(pr.personality);
                      }}
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                  aria-label="AI 分身性格描述"
                />
              </div>

              <div className="field">
                <label>3D 角色海岛服饰色</label>
                <div className="swatch-row">
                  {TUNIC_PALETTE.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      className={`swatch-btn ${tunicColor === sw.hex ? 'is-active' : ''}`}
                      style={{ background: sw.hex }}
                      title={sw.name}
                      aria-label={`选择服饰色：${sw.name}`}
                      onClick={() => setTunicColor(sw.hex)}
                    />
                  ))}
                </div>
              </div>
            </section>
          </div>

          <footer className="modal-footer-bar">
            <div className="footer-summary">
              认购锁定权益：<strong>{tierSpec.badge}</strong> · 启动岛币{' '}
              <strong>¥{tierSpec.initialCoins.toLocaleString()}</strong> · 即刻落成 3D{' '}
              <strong>{tierSpec.houseName}</strong>
            </div>
            <div className="footer-actions">
              <button type="button" className="btn-secondary" onClick={onClose}>
                先逛逛海岛
              </button>
              <button type="submit" className="btn-primary">
                <UserPlus size={16} /> 确认入驻并生成 3D 分身
              </button>
            </div>
          </footer>
        </form>
      )}
    </ModalDialog>
  );
};
