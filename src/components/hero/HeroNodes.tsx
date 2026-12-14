"use client";

import { statusPresentation } from "@/projects/presentation";
import type { HeroMap, HeroMapNode } from "@/geospatial/shapes";

/**
 * Lapisan simpul interaktif di atas kanvas.
 *
 * Simpul-simpulnya hidup di dalam satu wadah yang dipindah dan diperbesar
 * dengan CSS transform oleh HeroStage. Alasannya soal biaya: kalau posisi tiap
 * simpul diperbarui lewat state React di setiap bingkai animasi, satu gerakan
 * kamera berarti puluhan render per detik. Dengan transform, yang berubah tiap
 * bingkai hanya satu baris gaya pada wadahnya.
 *
 * Karena wadahnya ikut membesar, isi tiap simpul diberi skala kebalikan
 * (`--node-inverse`), sehingga penandanya tetap berukuran sama di layar pada
 * skala nasional maupun regional.
 */

export type HeroMode = "national" | "regional";

type HeroNodesProps = {
  map: HeroMap;
  mode: HeroMode;
  hoveredId: string | null;
  openId: string | null;
  onHover: (projectId: string | null) => void;
  onOpen: (projectId: string | null) => void;
  onToggleMode: (mode: HeroMode) => void;
};

export function HeroNodes({
  map,
  mode,
  hoveredId,
  openId,
  onHover,
  onOpen,
  onToggleMode,
}: HeroNodesProps) {
  const localPositionById = new Map(map.localNodes.map((entry) => [entry.id, entry]));
  const isRegional = mode === "regional";

  return (
    <div className="hero-nodes">
      {/*
        Gugus Semarang hanya tampil pada tampilan nasional. Pada tampilan
        regional posisinya sudah diambil alih oleh 18 simpul proyek.
      */}
      {!isRegional && (
        <button
          type="button"
          className="cluster"
          style={{ left: `${map.cluster.x}px`, top: `${map.cluster.y}px` }}
          aria-label={`Buka ${map.cluster.count} proyek yang dipantau di Kota Semarang`}
          onClick={() => onToggleMode("regional")}
        >
          <span className="cluster-ring">{map.cluster.count}</span>
          <span className="cluster-label">{map.cluster.count} proyek dipantau · Kota Semarang</span>
        </button>
      )}

      {isRegional &&
        map.nodes.map((node) => {
          const position = localPositionById.get(node.id);
          if (!position) {
            return null;
          }
          return (
            <ProjectNode
              key={node.id}
              node={node}
              x={position.x}
              y={position.y}
              isHovered={hoveredId === node.id}
              isOpen={openId === node.id}
              onHover={onHover}
              onOpen={onOpen}
            />
          );
        })}

      {/*
        Keterangan saat satu simpul disorot atau difokuskan keyboard. Dipasang
        di dalam wadah yang ikut membesar, jadi ikut bergerak bersama simpulnya
        dan tetap berukuran tetap di layar.
        
      */}
      {isRegional && hoveredId !== null && (() => {
        const position = localPositionById.get(hoveredId);
        const node = map.nodes.find((entry) => entry.id === hoveredId);
        if (!position || !node) {
          return null;
        }
        return (
          <div className="hero-tooltip" style={{ left: `${position.x}px`, top: `${position.y}px` }}>
            <strong>{node.name}</strong>
            <span>{statusPresentation[node.status].label}</span>
          </div>
        );
      })()}
    </div>
  );
}

type ProjectNodeProps = {
  node: HeroMapNode;
  x: number;
  y: number;
  isHovered: boolean;
  isOpen: boolean;
  onHover: (projectId: string | null) => void;
  onOpen: (projectId: string | null) => void;
};

function ProjectNode({ node, x, y, isHovered, isOpen, onHover, onOpen }: ProjectNodeProps) {
  const presentation = statusPresentation[node.status];

  return (
    <button
      type="button"
      className="hero-node"
      data-visible="true"
      data-active={isHovered || isOpen ? "true" : "false"}
      style={{ left: `${x}px`, top: `${y}px` }}
      /* Label aksesibilitas memuat hal yang sama dengan keterangan visual,
         supaya pengguna pembaca layar tidak kehilangan informasi apa pun. */
      aria-label={`${node.name}, ${node.kecamatan}. Status ${presentation.label}. Progress resmi ${node.officialProgress} persen.`}
      onMouseEnter={() => onHover(node.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(node.id)}
      onBlur={() => onHover(null)}
      onClick={() => onOpen(node.id)}
    >
      <span
        className="hero-node-core"
        style={{ backgroundColor: presentation.markerColor }}
        aria-hidden="true"
      />
    </button>
  );
}
