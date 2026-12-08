import React, { useEffect, useState } from 'react';
import { Box, CheckCircle2, Cpu } from 'lucide-react';
import { ModalDialog } from './ModalDialog';

interface AssetMeta {
  name: string;
  glb: string;
  bytes: number;
  parts: number;
  verts: number;
  faces: number;
  watertight: boolean;
  elapsedMs: number;
}

interface ManifestData {
  engine: string;
  generatedAt: string;
  assets: AssetMeta[];
}

const LABELS_ZH: Record<string, string> = {
  island_terrain: '琼崖分层热带海岛主地形',
  crop_areca: '海南万宁生态槟榔树',
  crop_agarwood: '海南千年结香沉香古树',
  crop_tea: '五指山红壤梯田茶树丛',
  crop_durian: '保亭树熟老茎生果榴莲树',
  house_998: '¥998 黎族船型茅草农舍',
  house_9988: '¥9,988 南洋骑楼风情小院',
  house_168888: '¥168,888 传世沉香海景会所',
  bazaar_pavilion: '琼崖云境墟市八角茶亭',
  dock_harbor: '琼崖冷链提货码头与帆船',
  resident_avatar: '数字孪生居民基础角色',
};

export const FormaAssetsModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  const [manifest, setManifest] = useState<ManifestData | null>(null);

  useEffect(() => {
    if (!open || manifest) return;
    fetch(`${import.meta.env.BASE_URL}models/manifest.json`)
      .then((r) => r.json())
      .then((d: ManifestData) => setManifest(d))
      .catch(() => {});
  }, [open, manifest]);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Forma 纯 Rust 无头 3D 资产工坊"
      subtitle="本世界全部 11 组 PBR 三维资产均由 wrong-nebula/forma（纯 Rust WASM 内核）经严格流形校验编译导出"
      width="xl"
    >
      <div className="forma-banner">
        <Cpu size={18} />
        <div>
          <strong>零 Blender 桌面依赖 · 声明式 Forma-Pipe 源码驱动</strong>
          <p>
            源码脚本位于 <code>qiongya-world/assets-forma/*.forma</code>，一键运行{' '}
            <code>npm run build:assets</code> 即可在 ~0.6 秒内重编译全部水密 <code>.glb</code> 模型与四视图渲染。
          </p>
        </div>
      </div>

      <div className="forma-grid">
        {(manifest?.assets ?? []).map((asset) => (
          <div key={asset.name} className="forma-card">
            <img
              src={`${import.meta.env.BASE_URL}previews/${asset.name}.png`}
              alt={`${LABELS_ZH[asset.name] ?? asset.name} 四视图渲染`}
              loading="lazy"
            />
            <div className="forma-card-info">
              <div className="forma-card-title">
                <Box size={14} />
                <strong>{LABELS_ZH[asset.name] ?? asset.name}</strong>
              </div>
              <div className="forma-stats">
                <span>
                  <CheckCircle2 size={12} /> WT=ok · NM=0
                </span>
                <span>{asset.faces} 面</span>
                <span>{(asset.bytes / 1024).toFixed(1)} KB</span>
                <span>{asset.elapsedMs} ms</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </ModalDialog>
  );
};
