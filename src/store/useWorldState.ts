import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AI_LIFE_SNIPPETS,
  CRAFT_RECIPES,
  CROP_SPECS,
  INITIAL_LISTINGS,
  INITIAL_PLOTS,
  INITIAL_RESIDENTS,
  LANDMARKS,
  TIER_SPECS,
} from '../data/worldData';
import type {
  CraftProductId,
  CropId,
  MarketListing,
  MarketState,
  PlotSlot,
  RedemptionOrder,
  Resident,
  ResidentActivity,
  SelectedEntity,
  TierId,
  TimeOfDay,
  WorldEventLog,
} from '../types/world';

const STORAGE_KEY = 'qiongya-world-state-v1';

const SEASONS = ['春芽采茶季', '夏熟榴莲季', '秋收槟榔季', '冬蕴沉香季'] as const;

interface PersistedWorld {
  day: number;
  plots: PlotSlot[];
  residents: Resident[];
  activeResidentId: string;
  market: MarketState;
  logs: WorldEventLog[];
  redemptions: RedemptionOrder[];
}

function createInitialMarket(): MarketState {
  return {
    prices: {
      areca: CROP_SPECS.areca.basePrice,
      tea: CROP_SPECS.tea.basePrice,
      durian: CROP_SPECS.durian.basePrice,
      agarwood: CROP_SPECS.agarwood.basePrice,
    },
    history: {
      areca: [64, 65, 66, 65, 67, 68, 69, 68, 67, 68],
      tea: [282, 286, 290, 288, 294, 296, 299, 295, 297, 298],
      durian: [345, 352, 358, 355, 360, 364, 362, 366, 365, 368],
      agarwood: [1190, 1210, 1225, 1230, 1245, 1255, 1260, 1272, 1275, 1280],
    },
    listings: INITIAL_LISTINGS,
  };
}

function createInitialLogs(): WorldEventLog[] {
  return [
    {
      id: 'log-init-1',
      day: 12,
      timeLabel: '09:10',
      category: 'harvest',
      actorName: '琼崖庄园管委会',
      message: '本季 11 组三维海岛生态模型已由 Forma 纯 Rust 引擎编译就绪，四大海南高价值作物进入旺产期。',
    },
    {
      id: 'log-init-2',
      day: 12,
      timeLabel: '09:24',
      category: 'trade',
      actorName: '苏曼妮',
      message: '在云境墟市挂单 4 罐五指山高山红茶提货券，单价 ¥305，欢迎岛民以物易物。',
    },
    {
      id: 'log-init-3',
      day: 12,
      timeLabel: '09:42',
      category: 'life',
      actorName: '林清远',
      message: '在云顶奇楠揽海庄园品香会友，回传百年沉香林实时结香报告。',
    },
    {
      id: 'log-init-4',
      day: 12,
      timeLabel: '10:05',
      category: 'redeem',
      actorName: '陈阿海',
      message: '前往琼崖冷链提货港查看保亭树熟榴莲出岛帆船排期，准备直发广州。',
    },
  ];
}

function createInitialRedemptions(): RedemptionOrder[] {
  return [
    {
      id: 'ord-init-1',
      orderNo: 'QY20261207-001',
      residentId: 'res-chen',
      residentName: '陈阿海',
      itemName: '北纬18°树熟榴莲航空冰鲜礼盒',
      quantityLabel: '1 盒',
      recipient: '陈先生',
      phone: '138****8820',
      address: '广东省广州市天河区珠江新城',
      createdAt: '第 11 日',
      status: '琼州海峡发运中',
      trackingNo: 'SF-HN88924103',
    },
  ];
}

function createDefaultState(): PersistedWorld {
  return {
    day: 12,
    plots: INITIAL_PLOTS,
    residents: INITIAL_RESIDENTS,
    activeResidentId: 'res-zhou',
    market: createInitialMarket(),
    logs: createInitialLogs(),
    redemptions: createInitialRedemptions(),
  };
}

function loadState(): PersistedWorld {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as PersistedWorld;
    if (!parsed || !Array.isArray(parsed.residents) || !Array.isArray(parsed.plots)) {
      return createDefaultState();
    }
    return parsed;
  } catch {
    return createDefaultState();
  }
}

function formatNowTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export interface RecruitInput {
  name: string;
  city: string;
  tier: TierId;
  plotId: string;
  persona: string;
  personality: string;
  estateTitle: string;
  tunicColor: string;
}

export function useWorldState() {
  const [world, setWorld] = useState<PersistedWorld>(loadState);
  const [simSpeed, setSimSpeed] = useState<0 | 1 | 3>(1);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [controlMode, setControlMode] = useState<'ai' | 'manual'>('ai');
  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  }, []);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(world));
    } catch {
      // ignore storage quota errors
    }
  }, [world]);

  const activeResident =
    world.residents.find((r) => r.id === world.activeResidentId) ?? world.residents[0];

  const season = SEASONS[Math.floor((world.day - 1) / 10) % SEASONS.length];

  // Live position sync from 3D world back to React ref/state without heavy re-renders
  const livePositionsRef = useRef<Record<string, [number, number, number]>>({});
  useEffect(() => {
    for (const r of world.residents) {
      if (!livePositionsRef.current[r.id]) {
        livePositionsRef.current[r.id] = [...r.position];
      }
    }
  }, [world.residents]);

  // Autonomous AI digital twin simulation loop
  useEffect(() => {
    if (simSpeed === 0) return;
    const intervalMs = simSpeed === 3 ? 2600 : 5800;

    const timer = window.setInterval(() => {
      setWorld((prev) => {
        const nextDay = Math.random() < 0.35 ? prev.day + 1 : prev.day;

        // 1. Update live Hainan crop spot prices gently (realistic seasonal drift)
        const nextPrices = { ...prev.market.prices };
        const nextHistory = { ...prev.market.history };
        (Object.keys(CROP_SPECS) as CropId[]).forEach((cropId) => {
          const base = CROP_SPECS[cropId].basePrice;
          const cur = prev.market.prices[cropId];
          const meanPull = (base - cur) * 0.08;
          const shock = (Math.random() - 0.48) * base * 0.045;
          const updated = Math.max(
            Math.round(base * 0.78),
            Math.min(Math.round(base * 1.42), Math.round(cur + meanPull + shock))
          );
          nextPrices[cropId] = updated;
          nextHistory[cropId] = [...prev.market.history[cropId].slice(-11), updated];
        });

        // 2. Pick 1–2 AI residents to transition activity, roam, or execute a peer trade
        const aiCandidates = prev.residents.filter(
          (r) => !(controlMode === 'manual' && r.id === prev.activeResidentId)
        );
        if (aiCandidates.length === 0) {
          return { ...prev, day: nextDay, market: { ...prev.market, prices: nextPrices, history: nextHistory } };
        }

        const actor = pickRandom(aiCandidates);
        const actorPlot = prev.plots.find((p) => p.id === actor.plotId);
        const activities: Array<Exclude<ResidentActivity, 'manual_control'>> = [
          'patrolling_crops',
          'visiting_bazaar',
          'socializing',
          'resting_home',
          'visiting_harbor',
        ];
        const nextActivity = pickRandom(activities);

        let targetPos: [number, number, number] = [4, 1.2, 11];
        if (nextActivity === 'visiting_bazaar') {
          const angle = Math.random() * Math.PI * 2;
          targetPos = [
            LANDMARKS.bazaar.position[0] + Math.cos(angle) * 5.2,
            1.2,
            LANDMARKS.bazaar.position[2] + Math.sin(angle) * 5.2,
          ];
        } else if (nextActivity === 'visiting_harbor') {
          targetPos = [27 + Math.random() * 5, 1.2, 13.5 + Math.random() * 3];
        } else if (nextActivity === 'resting_home' && actorPlot) {
          targetPos = [
            actorPlot.position[0] + (Math.random() - 0.5) * 3.5,
            actorPlot.position[1],
            actorPlot.position[2] + 3.8,
          ];
        } else if (nextActivity === 'patrolling_crops') {
          if (actor.tier === '168888') {
            targetPos = [-13 + (Math.random() - 0.5) * 9, 5.6, -15 + (Math.random() - 0.5) * 9];
          } else if (actor.tier === '9988') {
            targetPos =
              Math.random() < 0.5
                ? [10 + (Math.random() - 0.5) * 9, 3.2, -9 + (Math.random() - 0.5) * 8]
                : [-18 + (Math.random() - 0.5) * 8, 3.2, 0 + (Math.random() - 0.5) * 8];
          } else {
            targetPos = [-14 + (Math.random() - 0.5) * 14, 1.2, 18 + (Math.random() - 0.5) * 9];
          }
        } else {
          const other = pickRandom(prev.residents);
          const otherPlot = prev.plots.find((p) => p.id === other.plotId);
          if (otherPlot) {
            targetPos = [
              otherPlot.position[0] + (Math.random() - 0.5) * 4,
              otherPlot.position[1],
              otherPlot.position[2] + 4.2,
            ];
          }
        }

        const snippet = pickRandom(AI_LIFE_SNIPPETS[nextActivity]);
        let newLog: WorldEventLog = {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          day: nextDay,
          timeLabel: formatNowTime(),
          category: 'life',
          actorName: actor.name,
          message: snippet.log(actor.name),
        };

        let updatedCoins = actor.coins;
        const updatedInv = { ...actor.inventory };
        let updatedTrades = actor.tradesCompleted;
        let updatedRep = actor.reputation + 3;
        let customBubble = snippet.bubble;
        let nextListings = prev.market.listings;

        // 35% chance when visiting bazaar: execute a real simulated AI trade or post a listing!
        if (nextActivity === 'visiting_bazaar' && Math.random() < 0.45) {
          const cropPool: CropId[] =
            actor.tier === '168888'
              ? ['agarwood', 'durian', 'tea', 'areca']
              : actor.tier === '9988'
                ? ['durian', 'tea', 'areca']
                : ['areca', 'tea'];
          const tradeCrop = pickRandom(cropPool);
          const price = nextPrices[tradeCrop];
          const spec = CROP_SPECS[tradeCrop];

          if (updatedInv[tradeCrop] >= 2 && Math.random() < 0.55) {
            const qty = Math.min(2, updatedInv[tradeCrop]);
            updatedInv[tradeCrop] -= qty;
            updatedCoins += qty * price;
            updatedTrades += 1;
            updatedRep += 12;
            customBubble = `刚在墟市出让 ${qty}${spec.unit}${spec.name}，落袋 ¥${qty * price}！`;
            newLog = {
              id: `log-${Date.now()}-tr`,
              day: nextDay,
              timeLabel: formatNowTime(),
              category: 'trade',
              actorName: actor.name,
              message: `${actor.name} 在云境墟市成交卖出 ${qty} ${spec.unit}${spec.name}提货券，获得 ¥${(qty * price).toLocaleString()} 岛币。`,
            };
          } else if (updatedCoins >= price * 2) {
            const qty = 1;
            updatedCoins -= qty * price;
            updatedInv[tradeCrop] += qty;
            updatedTrades += 1;
            updatedRep += 10;
            customBubble = `趁低价囤了 ${qty}${spec.unit}${spec.name}提货凭证~`;
            newLog = {
              id: `log-${Date.now()}-tb`,
              day: nextDay,
              timeLabel: formatNowTime(),
              category: 'trade',
              actorName: actor.name,
              message: `${actor.name} 在墟市逢低买入 ${qty} ${spec.unit}${spec.name}提货凭证（单价 ¥${price}），提前锁定丰收收益。`,
            };
          }

          // Keep listing book lively
          if (nextListings.length < 6 && updatedInv[tradeCrop] >= 3) {
            const askQty = Math.min(3, Math.floor(updatedInv[tradeCrop] / 2));
            if (askQty > 0) {
              nextListings = [
                {
                  id: `lst-${Date.now()}`,
                  sellerId: actor.id,
                  sellerName: actor.name,
                  sellerTier: actor.tier,
                  crop: tradeCrop,
                  amount: askQty,
                  pricePerUnit: Math.round(price * (0.98 + Math.random() * 0.06)),
                  createdAtDay: nextDay,
                },
                ...nextListings,
              ].slice(0, 8);
            }
          }
        }

        const nextResidents = prev.residents.map((r) => {
          const livePos = livePositionsRef.current[r.id] ?? r.position;
          if (r.id !== actor.id) {
            return { ...r, position: livePos };
          }
          return {
            ...r,
            position: livePos,
            targetPosition: targetPos,
            activity: nextActivity,
            statusText: snippet.status,
            speechBubble: customBubble,
            coins: updatedCoins,
            inventory: updatedInv,
            tradesCompleted: updatedTrades,
            reputation: updatedRep,
          };
        });

        return {
          ...prev,
          day: nextDay,
          residents: nextResidents,
          market: {
            prices: nextPrices,
            history: nextHistory,
            listings: nextListings,
          },
          logs: [newLog, ...prev.logs].slice(0, 45),
        };
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [simSpeed, controlMode]);

  const recruitResident = useCallback(
    (input: RecruitInput) => {
      const tierSpec = TIER_SPECS[input.tier];
      const newId = `res-${Date.now()}`;
      let spawned = false;

      setWorld((prev) => {
        const plot = prev.plots.find((p) => p.id === input.plotId && !p.residentId);
        if (!plot) return prev;
        spawned = true;

        const spawnPos: [number, number, number] = [
          plot.position[0],
          plot.position[1],
          plot.position[2] + (input.tier === '168888' ? 5.2 : 3.8),
        ];

        const newResident: Resident = {
          id: newId,
          name: input.name.trim(),
          shareholderAlias: `${input.city.trim()} · ${tierSpec.label} #${String(prev.residents.length + 1).padStart(3, '0')}`,
          city: input.city.trim(),
          tier: input.tier,
          plotId: plot.id,
          persona: input.persona.trim() || '新晋庄园生活家',
          personality: input.personality.trim() || '热爱海南慢生活与高价值生态农业配置',
          tunicColor: input.tunicColor,
          hatColor: input.tier === '168888' ? '#e6c05a' : '#d9c078',
          estateTitle: input.estateTitle.trim() || `${input.name.trim()}的${tierSpec.houseName}`,
          joinedDay: prev.day,
          coins: tierSpec.initialCoins,
          inventory: { ...tierSpec.initialInventory },
          crafted: { tea_giftbox: 0, durian_coldchain: 0, areca_heritage: 0, agarwood_bracelet: 0 },
          activity: 'resting_home',
          statusText: `刚刚入驻${plot.zone}，正在参观全新落成的${tierSpec.houseName}`,
          speechBubble: `大家好！我是来自${input.city.trim()}的新邻居 ${input.name.trim()}！`,
          position: spawnPos,
          targetPosition: [LANDMARKS.bazaar.position[0], 1.2, LANDMARKS.bazaar.position[2] + 4.5],
          isPlayerOwned: true,
          reputation: input.tier === '168888' ? 500 : input.tier === '9988' ? 220 : 100,
          tradesCompleted: 0,
        };

        livePositionsRef.current[newId] = [...spawnPos];

        const nextPlots = prev.plots.map((p) =>
          p.id === plot.id
            ? { ...p, residentId: newId, name: newResident.estateTitle }
            : p
        );

        const newLog: WorldEventLog = {
          id: `log-rec-${Date.now()}`,
          day: prev.day,
          timeLabel: formatNowTime(),
          category: 'recruit',
          actorName: newResident.name,
          message: `热烈欢迎来自${newResident.city}的「${tierSpec.badge}」新股东 ${newResident.name} 入驻 ${plot.zone}，3D ${tierSpec.houseName}与专属作物林已同步落成！`,
        };

        return {
          ...prev,
          plots: nextPlots,
          residents: [newResident, ...prev.residents],
          activeResidentId: newId,
          logs: [newLog, ...prev.logs].slice(0, 45),
        };
      });

      if (spawned) {
        setSelectedEntity({ type: 'resident', id: newId });
        showToast(`新居民「${input.name.trim()}」已入驻 ${tierSpec.zoneName}，3D 宅院与分身已生成！`);
      }
      return spawned;
    },
    [showToast]
  );

  const buyCropSpot = useCallback(
    (crop: CropId, amount: number) => {
      if (amount <= 0) return false;
      let ok = false;
      let errMsg = '';
      setWorld((prev) => {
        const res = prev.residents.find((r) => r.id === prev.activeResidentId);
        if (!res) return prev;
        const unitPrice = prev.market.prices[crop];
        const cost = unitPrice * amount;
        if (res.coins < cost) {
          errMsg = `虚拟岛币不足，需要 ¥${cost.toLocaleString()}，当前仅有 ¥${res.coins.toLocaleString()}`;
          return prev;
        }
        ok = true;
        const spec = CROP_SPECS[crop];
        const nextResidents = prev.residents.map((r) =>
          r.id === res.id
            ? {
                ...r,
                coins: r.coins - cost,
                inventory: { ...r.inventory, [crop]: r.inventory[crop] + amount },
                tradesCompleted: r.tradesCompleted + 1,
                reputation: r.reputation + 15,
                speechBubble: `刚买入 ${amount}${spec.unit}${spec.name}提货凭证！`,
              }
            : r
        );
        const log: WorldEventLog = {
          id: `log-buy-${Date.now()}`,
          day: prev.day,
          timeLabel: formatNowTime(),
          category: 'trade',
          actorName: res.name,
          message: `${res.name} 在云境墟市以 ¥${unitPrice}/${spec.unit} 买入 ${amount}${spec.unit}${spec.name}提货凭证（合计 ¥${cost.toLocaleString()}）。`,
        };
        return { ...prev, residents: nextResidents, logs: [log, ...prev.logs].slice(0, 45) };
      });
      if (ok) showToast(`已购入 ${amount}${CROP_SPECS[crop].unit}${CROP_SPECS[crop].name}提货凭证`);
      else if (errMsg) showToast(errMsg);
      return ok;
    },
    [showToast]
  );

  const sellCropSpot = useCallback(
    (crop: CropId, amount: number) => {
      if (amount <= 0) return false;
      let ok = false;
      let errMsg = '';
      setWorld((prev) => {
        const res = prev.residents.find((r) => r.id === prev.activeResidentId);
        if (!res) return prev;
        if (res.inventory[crop] < amount) {
          errMsg = `可转让的${CROP_SPECS[crop].name}凭证不足`;
          return prev;
        }
        ok = true;
        const unitPrice = prev.market.prices[crop];
        const revenue = unitPrice * amount;
        const spec = CROP_SPECS[crop];
        const nextResidents = prev.residents.map((r) =>
          r.id === res.id
            ? {
                ...r,
                coins: r.coins + revenue,
                inventory: { ...r.inventory, [crop]: r.inventory[crop] - amount },
                tradesCompleted: r.tradesCompleted + 1,
                reputation: r.reputation + 12,
                speechBubble: `转让 ${amount}${spec.unit}${spec.name}，到账 ¥${revenue.toLocaleString()}！`,
              }
            : r
        );
        const log: WorldEventLog = {
          id: `log-sell-${Date.now()}`,
          day: prev.day,
          timeLabel: formatNowTime(),
          category: 'trade',
          actorName: res.name,
          message: `${res.name} 在云境墟市转让 ${amount}${spec.unit}${spec.name}提货凭证，获利 ¥${revenue.toLocaleString()} 岛币。`,
        };
        return { ...prev, residents: nextResidents, logs: [log, ...prev.logs].slice(0, 45) };
      });
      if (ok) showToast(`已转让 ${amount}${CROP_SPECS[crop].unit}${CROP_SPECS[crop].name}提货凭证`);
      else if (errMsg) showToast(errMsg);
      return ok;
    },
    [showToast]
  );

  const buyListing = useCallback(
    (listingId: string) => {
      let ok = false;
      let msg = '';
      setWorld((prev) => {
        const listing = prev.market.listings.find((l) => l.id === listingId);
        const buyer = prev.residents.find((r) => r.id === prev.activeResidentId);
        if (!listing || !buyer) return prev;
        if (listing.sellerId === buyer.id) {
          msg = '不能拍下自己挂出的凭证';
          return prev;
        }
        const total = listing.amount * listing.pricePerUnit;
        if (buyer.coins < total) {
          msg = `岛币不足，需 ¥${total.toLocaleString()}`;
          return prev;
        }
        ok = true;
        const spec = CROP_SPECS[listing.crop];
        const nextResidents = prev.residents.map((r) => {
          if (r.id === buyer.id) {
            return {
              ...r,
              coins: r.coins - total,
              inventory: { ...r.inventory, [listing.crop]: r.inventory[listing.crop] + listing.amount },
              tradesCompleted: r.tradesCompleted + 1,
              reputation: r.reputation + 18,
              speechBubble: `向${listing.sellerName}收了 ${listing.amount}${spec.unit}${spec.name}！`,
            };
          }
          if (r.id === listing.sellerId) {
            return {
              ...r,
              coins: r.coins + total,
              tradesCompleted: r.tradesCompleted + 1,
              reputation: r.reputation + 15,
            };
          }
          return r;
        });
        const log: WorldEventLog = {
          id: `log-p2p-${Date.now()}`,
          day: prev.day,
          timeLabel: formatNowTime(),
          category: 'trade',
          actorName: buyer.name,
          message: `${buyer.name} 拍下了 ${listing.sellerName} 的墟市挂单：${listing.amount}${spec.unit}${spec.name}（总价 ¥${total.toLocaleString()}）。`,
        };
        return {
          ...prev,
          residents: nextResidents,
          market: {
            ...prev.market,
            listings: prev.market.listings.filter((l) => l.id !== listingId),
          },
          logs: [log, ...prev.logs].slice(0, 45),
        };
      });
      if (ok) showToast('点对点墟市挂单成交成功！');
      else if (msg) showToast(msg);
      return ok;
    },
    [showToast]
  );

  const barterSwap = useCallback(
    (fromCrop: CropId, fromAmount: number, toCrop: CropId) => {
      if (fromCrop === toCrop || fromAmount <= 0) return false;
      let ok = false;
      let msg = '';
      setWorld((prev) => {
        const res = prev.residents.find((r) => r.id === prev.activeResidentId);
        if (!res) return prev;
        if (res.inventory[fromCrop] < fromAmount) {
          msg = `${CROP_SPECS[fromCrop].name}凭证数量不足`;
          return prev;
        }
        const fromVal = prev.market.prices[fromCrop] * fromAmount;
        const toPrice = prev.market.prices[toCrop];
        const toAmount = Math.floor(fromVal / toPrice);
        if (toAmount <= 0) {
          msg = `当前置换估值 ¥${fromVal} 尚不足兑换 1 ${CROP_SPECS[toCrop].unit}${CROP_SPECS[toCrop].name}（需 ¥${toPrice}）`;
          return prev;
        }
        const remainderCoins = fromVal - toAmount * toPrice;
        ok = true;
        const nextResidents = prev.residents.map((r) =>
          r.id === res.id
            ? {
                ...r,
                coins: r.coins + remainderCoins,
                inventory: {
                  ...r.inventory,
                  [fromCrop]: r.inventory[fromCrop] - fromAmount,
                  [toCrop]: r.inventory[toCrop] + toAmount,
                },
                tradesCompleted: r.tradesCompleted + 1,
                reputation: r.reputation + 20,
                speechBubble: `以物易物成功！换到了 ${toAmount}${CROP_SPECS[toCrop].unit}${CROP_SPECS[toCrop].name}`,
              }
            : r
        );
        const log: WorldEventLog = {
          id: `log-barter-${Date.now()}`,
          day: prev.day,
          timeLabel: formatNowTime(),
          category: 'trade',
          actorName: res.name,
          message: `${res.name} 在墟市完成跨品类以物易物：${fromAmount}${CROP_SPECS[fromCrop].unit}${CROP_SPECS[fromCrop].name} → ${toAmount}${CROP_SPECS[toCrop].unit}${CROP_SPECS[toCrop].name}${remainderCoins > 0 ? `（找零 ¥${remainderCoins}）` : ''}。`,
        };
        msg = `置换成功：获得 ${toAmount}${CROP_SPECS[toCrop].unit}${CROP_SPECS[toCrop].name}${remainderCoins > 0 ? ` + 找零 ¥${remainderCoins}` : ''}`;
        return { ...prev, residents: nextResidents, logs: [log, ...prev.logs].slice(0, 45) };
      });
      if (msg) showToast(msg);
      return ok;
    },
    [showToast]
  );

  const craftProduct = useCallback(
    (recipeId: CraftProductId) => {
      const recipe = CRAFT_RECIPES.find((r) => r.id === recipeId);
      if (!recipe) return false;
      let ok = false;
      let msg = '';
      setWorld((prev) => {
        const res = prev.residents.find((r) => r.id === prev.activeResidentId);
        if (!res) return prev;
        const feeMultiplier = res.tier === '168888' ? 0 : res.tier === '9988' ? 0.85 : 1;
        const fee = Math.round(recipe.craftFee * feeMultiplier);
        if (res.inventory[recipe.sourceCrop] < recipe.sourceAmount) {
          msg = `原料不足：需要 ${recipe.sourceAmount}${CROP_SPECS[recipe.sourceCrop].unit}${CROP_SPECS[recipe.sourceCrop].name}`;
          return prev;
        }
        if (res.coins < fee) {
          msg = `加工费不足，需要 ¥${fee}`;
          return prev;
        }
        ok = true;
        const nextResidents = prev.residents.map((r) =>
          r.id === res.id
            ? {
                ...r,
                coins: r.coins - fee,
                inventory: {
                  ...r.inventory,
                  [recipe.sourceCrop]: r.inventory[recipe.sourceCrop] - recipe.sourceAmount,
                },
                crafted: { ...r.crafted, [recipe.id]: (r.crafted[recipe.id] ?? 0) + 1 },
                reputation: r.reputation + 25,
                speechBubble: `非遗工坊出品：${recipe.name} 打包完成！`,
              }
            : r
        );
        const log: WorldEventLog = {
          id: `log-craft-${Date.now()}`,
          day: prev.day,
          timeLabel: formatNowTime(),
          category: 'craft',
          actorName: res.name,
          message: `${res.name} 在琼崖非遗工坊将 ${recipe.sourceAmount}${CROP_SPECS[recipe.sourceCrop].unit}${CROP_SPECS[recipe.sourceCrop].name} 深加工为「${recipe.name}」（预估礼盒价值 ¥${recipe.estimatedValue.toLocaleString()}）。`,
        };
        msg = `已加工制成「${recipe.name}」${fee === 0 ? '（庄园岛主免加工费）' : ''}`;
        return { ...prev, residents: nextResidents, logs: [log, ...prev.logs].slice(0, 45) };
      });
      if (msg) showToast(msg);
      return ok;
    },
    [showToast]
  );

  const redeemPhysical = useCallback(
    (payload: {
      kind: 'crop' | 'crafted';
      itemId: CropId | CraftProductId;
      quantity: number;
      recipient: string;
      phone: string;
      address: string;
    }) => {
      let ok = false;
      let msg = '';
      setWorld((prev) => {
        const res = prev.residents.find((r) => r.id === prev.activeResidentId);
        if (!res) return prev;
        let itemName = '';
        let quantityLabel = '';
        let nextInv = { ...res.inventory };
        let nextCrafted = { ...res.crafted };

        if (payload.kind === 'crop') {
          const cid = payload.itemId as CropId;
          if (res.inventory[cid] < payload.quantity) {
            msg = '可核销提货凭证数量不足';
            return prev;
          }
          nextInv[cid] -= payload.quantity;
          itemName = CROP_SPECS[cid].name;
          quantityLabel = `${payload.quantity} ${CROP_SPECS[cid].unit}`;
        } else {
          const pid = payload.itemId as CraftProductId;
          const recipe = CRAFT_RECIPES.find((r) => r.id === pid);
          if (!recipe || (res.crafted[pid] ?? 0) < payload.quantity) {
            msg = '可核销的深加工礼盒数量不足';
            return prev;
          }
          nextCrafted[pid] -= payload.quantity;
          itemName = recipe.name;
          quantityLabel = `${payload.quantity} 件`;
        }

        ok = true;
        const orderNo = `QY${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(
          prev.redemptions.length + 1
        ).padStart(3, '0')}`;
        const trackingNo = `SF-HN${Math.floor(10000000 + Math.random() * 89999999)}`;

        const order: RedemptionOrder = {
          id: `ord-${Date.now()}`,
          orderNo,
          residentId: res.id,
          residentName: res.name,
          itemName,
          quantityLabel,
          recipient: payload.recipient.trim(),
          phone: payload.phone.trim(),
          address: payload.address.trim(),
          createdAt: `第 ${prev.day} 日`,
          status: '海岛冷链打包中',
          trackingNo,
        };

        const nextResidents = prev.residents.map((r) =>
          r.id === res.id
            ? {
                ...r,
                inventory: nextInv,
                crafted: nextCrafted,
                activity: 'visiting_harbor' as ResidentActivity,
                targetPosition: [30.5, 1.2, 15.2] as [number, number, number],
                statusText: `刚核销「${itemName}」，前往码头目送冷链帆船发运`,
                speechBubble: `实物提货单 ${orderNo} 已发运，海南直达家门口！`,
              }
            : r
        );

        const log: WorldEventLog = {
          id: `log-red-${Date.now()}`,
          day: prev.day,
          timeLabel: formatNowTime(),
          category: 'redeem',
          actorName: res.name,
          message: `${res.name} 在琼崖提货港核销实物「${itemName} × ${quantityLabel}」，已生成海南冷链直发单 ${orderNo}（运单号 ${trackingNo}）。`,
        };

        msg = `实物提货核销成功！单号 ${orderNo} 已交由琼崖冷链港发运`;
        return {
          ...prev,
          residents: nextResidents,
          redemptions: [order, ...prev.redemptions],
          logs: [log, ...prev.logs].slice(0, 45),
        };
      });
      if (msg) showToast(msg);
      return ok;
    },
    [showToast]
  );

  const distributeSeasonYield = useCallback(() => {
    setWorld((prev) => {
      const nextDay = prev.day + 10;
      const nextSeason = SEASONS[Math.floor((nextDay - 1) / 10) % SEASONS.length];
      const nextResidents = prev.residents.map((r) => {
        const y = TIER_SPECS[r.tier].seasonalYield;
        return {
          ...r,
          inventory: {
            areca: r.inventory.areca + y.areca,
            tea: r.inventory.tea + y.tea,
            durian: r.inventory.durian + y.durian,
            agarwood: r.inventory.agarwood + y.agarwood,
          },
          speechBubble: `${nextSeason}丰收分红到账，锁定收益又增厚啦！`,
        };
      });
      const log: WorldEventLog = {
        id: `log-harv-${Date.now()}`,
        day: nextDay,
        timeLabel: formatNowTime(),
        category: 'harvest',
        actorName: '琼崖庄园管委会',
        message: `步入「${nextSeason}」！全岛 ${prev.residents.length} 位虚拟股东均按认购等级（998 / 9,988 / 168,888）自动结算本季锁定农产品提货权益。`,
      };
      return {
        ...prev,
        day: nextDay,
        residents: nextResidents,
        logs: [log, ...prev.logs].slice(0, 45),
      };
    });
    showToast('已触发一季生态丰收结算，全体虚拟股东锁定农产品收益已入账！');
  }, [showToast]);

  const setActiveResidentId = useCallback((id: string) => {
    setWorld((prev) => ({ ...prev, activeResidentId: id }));
  }, []);

  const resetWorld = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    const fresh = createDefaultState();
    livePositionsRef.current = {};
    for (const r of fresh.residents) {
      livePositionsRef.current[r.id] = [...r.position];
    }
    setWorld(fresh);
    setControlMode('ai');
    setSelectedEntity(null);
    showToast('已重置琼崖·云境庄园演示世界数据');
  }, [showToast]);

  return {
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
    showToast,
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
  };
}
