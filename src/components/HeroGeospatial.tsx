"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { HeroMap, HeroMapNode } from "@/geospatial/shapes";
import { formatPercent, formatProgressPointDifference } from "@/projects/format";
import { statusPresentation } from "@/projects/presentation";
import type { MonitoringStatus } from "@/domain/types";

/**
 * Peta geospasial hero.
 *
 * Bentuk kepulauan, garis provinsi, dan negara tetangga datang dari server
 * sebagai jalur SVG jadi (`buildHeroMap`), sehingga browser tidak perlu
 * membawa data geografis mentah maupun pustaka proyeksi.
 *
 * Inti perilakunya: 18 proyek demo semuanya berada di Kota Semarang, dalam
 * rentang sekitar 3 km. Pada skala kepulauan, 18 titik itu jatuh di satu titik
 * yang sama. Jadi titik itu ditampilkan sebagai satu gugus berlabel jumlah, dan
 * ketika dibuka, penandanya mengembang keluar sambil tetap dihubungkan garis
 * ke koordinat aslinya. Posisi yang direnggangkan dinyatakan terbuka di
 * antarmuka — peta ini tidak boleh terlihat seperti memantau seluruh negeri.
 */

/*
 * Kipasan penanda.
 *
 * Rentang sudut dan radiusnya sengaja dibatasi supaya seluruh kipasan tetap
 * berada di sekitar Jawa Tengah. Kipasan yang melebar jauh ke seluruh
 * kepulauan terbaca sebagai "proyek tersebar di seluruh Indonesia" — persis
 * kesan yang tidak boleh muncul, karena semua proyek demo berada di Kota
 * Semarang. Dua radius berselang-seling menjaga jarak antarpenanda.
 */
const FAN_START_DEGREES = -168;
const FAN_END_DEGREES = -12;
const FAN_INNER_RADIUS = 96;
const FAN_OUTER_RADIUS = 134;
const NODE_RADIUS = 6;
const ANCHOR_RADIUS = 1.6;

type FannedNode = {
  node: HeroMapNode;
  x: number;
  y: number;
};

export function HeroGeospatial({ map }: { map: HeroMap }) {
  const [isExpanded, setExpanded] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const fannedNodes = useMemo<FannedNode[]>(() => {
    // Diurutkan dari barat ke timur, supaya kipasannya punya urutan yang bisa
    // dijelaskan (kiri ke kanan = barat ke timur), bukan urutan acak.
    const ordered = [...map.nodes].sort((a, b) => a.x - b.x);
    const lastIndex = Math.max(1, ordered.length - 1);
    return ordered.map((node, index) => {
      const fraction = index / lastIndex;
      const degrees = FAN_START_DEGREES + fraction * (FAN_END_DEGREES - FAN_START_DEGREES);
      const radians = (degrees * Math.PI) / 180;
      // Radius berselang-seling, sehingga penanda bertetangga tidak saling
      // menempel walau sudutnya hanya berbeda beberapa derajat.
      const radius = index % 2 === 0 ? FAN_OUTER_RADIUS : FAN_INNER_RADIUS;
      return {
        node,
        x: map.cluster.x + Math.cos(radians) * radius,
        y: map.cluster.y + Math.sin(radians) * radius,
      };
    });
  }, [map]);

  const openNode = fannedNodes.find((entry) => entry.node.id === openId) ?? null;

  const closeAll = useCallback(() => {
    setExpanded(false);
    setOpenId(null);
    setHoveredId(null);
  }, []);

  useEffect(() => {
    if (!isExpanded) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeAll();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isExpanded, closeAll]);

  /** Membuka proyek yang sama di bagian peta Leaflet, bukan di halaman lain yang belum ada. */
  function openInMap(projectId: string) {
    window.dispatchEvent(new CustomEvent("telusur:select-project", { detail: { projectId } }));
    closeAll();
  }

  return (
    <div
      ref={containerRef}
      className="hero-map"
      data-expanded={isExpanded ? "true" : "false"}
      style={
        {
          "--focus-x": `${map.focusPercent.x}%`,
          "--focus-y": `${map.focusPercent.y}%`,
        } as React.CSSProperties
      }
    >
      <svg
        className="hero-map-svg"
        viewBox={`0 0 ${map.viewWidth} ${map.viewHeight}`}
        preserveAspectRatio="xMidYMid slice"
        role="group"
        aria-label="Peta kepulauan Indonesia dengan penanda proyek yang dipantau di Kota Semarang"
      >
        <defs>
          {/*
            Tepi peta dilarutkan dengan masker radial, bukan dipotong kotak.
            Batas yang terlihat adalah satu-satunya hal yang membuat
            visualisasi terasa seperti gambar yang ditempel di halaman.
          */}
          <radialGradient id="edge-fade-gradient" cx="0.58" cy="0.5" r="0.66">
            <stop offset="42%" stopColor="#ffffff" />
            <stop offset="74%" stopColor="#ffffff" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
          <mask id="edge-fade">
            <rect width={map.viewWidth} height={map.viewHeight} fill="url(#edge-fade-gradient)" />
          </mask>
          <linearGradient id="land-fill" x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#e9f0fd" />
          </linearGradient>
          <linearGradient id="sea-depth" x1="0" y1="0" x2="0.7" y2="1">
            <stop offset="0%" stopColor="#dce7fb" stopOpacity="0.6" />
            <stop offset="60%" stopColor="#e8eefc" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#f2f5fd" stopOpacity="0.1" />
          </linearGradient>
        </defs>

        {/*
          Seluruh isi geografis berada di dalam satu grup bermasker, sehingga
          tidak ada satu pun tepi lurus yang terlihat di dalam hero.
        */}
        <g mask="url(#edge-fade)">
          {/* Laut: bidang biru pucat, lebih pekat di sekitar kepulauan. */}
          <rect width={map.viewWidth} height={map.viewHeight} fill="url(#sea-depth)" />

          {/* Negara tetangga lebih pucat daripada Indonesia: konteks, bukan subjek. */}
          <g className="hero-map-neighbours">
            {map.neighbourPaths.map((path, index) => (
              <path key={index} d={path} />
            ))}
          </g>

          <g className="hero-map-land">
            <path d={map.nationalPath} className="hero-map-land-mass" />
            {map.provincePaths.map((path, index) => (
              <path key={index} d={path} className="hero-map-province" />
            ))}
            <path d={map.nationalPath} className="hero-map-coastline" />
          </g>
        </g>

        {/*
          Titik koordinat asli. Ini yang tidak pernah bergerak: satu titik kecil
          per proyek, tepat di hasil proyeksi koordinatnya.
        */}
        <g className="hero-map-anchors">
          {map.nodes.map((node) => (
            <circle key={node.id} cx={node.x} cy={node.y} r={ANCHOR_RADIUS} />
          ))}
        </g>

        {/* Garis penghubung dari koordinat asli ke penanda yang direnggangkan. */}
        <g className="hero-map-leaders" aria-hidden="true">
          {fannedNodes.map((entry) => (
            <line
              key={entry.node.id}
              x1={map.cluster.x}
              y1={map.cluster.y}
              x2={entry.x}
              y2={entry.y}
            />
          ))}
        </g>

        {/*
          Gugus proyek. Satu tombol, bukan 18 tombol yang saling menindih di
          titik yang sama — penanda yang menumpuk tidak bisa dipilih siapa pun,
          termasuk pengguna keyboard.
        */}
        {!isExpanded && (
          <g
            className="hero-map-cluster"
            role="button"
            tabIndex={0}
            aria-expanded={false}
            aria-label={`Buka ${map.cluster.count} proyek yang dipantau di Kota Semarang`}
            onClick={() => setExpanded(true)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setExpanded(true);
              }
            }}
          >
            <circle cx={map.cluster.x} cy={map.cluster.y} r={26} className="cluster-ring-outer" />
            <circle cx={map.cluster.x} cy={map.cluster.y} r={15} className="cluster-ring-inner" />
            <circle cx={map.cluster.x} cy={map.cluster.y} r={9} className="cluster-core" />
            <text x={map.cluster.x} y={map.cluster.y + 4} className="cluster-count">
              {map.cluster.count}
            </text>
            <text x={map.cluster.x} y={map.cluster.y + 46} className="cluster-caption">
              proyek dipantau · Kota Semarang
            </text>
            <text x={map.cluster.x} y={map.cluster.y + 64} className="cluster-hint">
              klik untuk membuka
            </text>
          </g>
        )}

        {isExpanded && (
          <g className="hero-map-nodes">
            {fannedNodes.map((entry) => {
              const presentation = statusPresentation[entry.node.status];
              const isActive = hoveredId === entry.node.id || openId === entry.node.id;
              return (
                <g
                  key={entry.node.id}
                  className="hero-map-node"
                  data-active={isActive ? "true" : "false"}
                  role="button"
                  tabIndex={0}
                  aria-label={`${entry.node.name}, status ${presentation.label}, progress resmi ${entry.node.officialProgress} persen`}
                  onClick={() => setOpenId(entry.node.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setOpenId(entry.node.id);
                    }
                  }}
                  onMouseEnter={() => setHoveredId(entry.node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onFocus={() => setHoveredId(entry.node.id)}
                  onBlur={() => setHoveredId(null)}
                >
                  <circle cx={entry.x} cy={entry.y} r={NODE_RADIUS + 7} className="node-focus-ring" />
                  <circle
                    cx={entry.x}
                    cy={entry.y}
                    r={NODE_RADIUS}
                    className="node-dot"
                    fill={presentation.markerColor}
                  />
                  <circle cx={entry.x} cy={entry.y} r={NODE_RADIUS + 3.5} className="node-halo" />
                </g>
              );
            })}
          </g>
        )}
      </svg>

      {/* Awan partikel suasana digambar terpisah oleh HeroParticles. */}

      <div className="hero-map-overlay">
        <div className="hero-map-legend">
          {(
            [
              "WAJAR",
              "WASPADA",
              "ANOMALI",
              "MENUNGGU_VERIFIKASI",
            ] as MonitoringStatus[]
          ).map((status) => (
            <span key={status} className="legend-item">
              <span
                className="legend-dot"
                style={{ backgroundColor: statusPresentation[status].markerColor }}
              />
              {statusPresentation[status].label}
            </span>
          ))}
        </div>

        {/*
          Dua kalimat yang tidak boleh hilang: satu menyatakan bahwa posisi
          penanda direnggangkan, satu lagi menyatakan bahwa seluruh proyek
          demo berada di satu kota. Tanpa keduanya, peta ini menyiratkan
          cakupan nasional yang tidak ada.
        */}
        <p className="hero-map-caption">
          Posisi penanda direnggangkan agar bisa dibaca; titik kecil menandai koordinat aslinya.
          Seluruh proyek demo berada di Kota Semarang.
        </p>

        {isExpanded && (
          <button type="button" className="hero-map-close" onClick={closeAll}>
            Tutup penanda
          </button>
        )}
      </div>

      {/* Keterangan saat kursor menyentuh atau fokus berhenti di satu penanda. */}
      {isExpanded && (
        <div className="hero-map-hover" data-visible={hoveredId === null ? "false" : "true"}>
          {(() => {
            const active = fannedNodes.find((entry) => entry.node.id === hoveredId);
            if (!active) {
              return null;
            }
            return (
              <>
                <strong>{active.node.name}</strong>
                <span>{statusPresentation[active.node.status].label}</span>
              </>
            );
          })()}
        </div>
      )}

      {openNode && (
        <div
          className="hero-map-popover"
          role="dialog"
          aria-label={`Detail proyek ${openNode.node.name}`}
        >
          <button type="button" className="popover-close" onClick={() => setOpenId(null)} aria-label="Tutup detail proyek">
            ×
          </button>
          <p className="popover-kecamatan">
            {openNode.node.desa}, {openNode.node.kecamatan}
          </p>
          <h3 className="popover-title">{openNode.node.name}</h3>
          <p className="popover-status" style={{ color: statusPresentation[openNode.node.status].markerColor }}>
            {statusPresentation[openNode.node.status].label}
          </p>
          <dl className="popover-values">
            <div>
              <dt>Progress resmi</dt>
              <dd>{formatPercent(openNode.node.officialProgress)}</dd>
            </div>
            <div>
              <dt>Estimasi warga</dt>
              <dd>{formatPercent(openNode.node.communityProgress)}</dd>
            </div>
            <div>
              <dt>Selisih</dt>
              <dd>{formatProgressPointDifference(openNode.node.progressGap)}</dd>
            </div>
          </dl>
          <a
            className="popover-link"
            href="#peta"
            onClick={() => openInMap(openNode.node.id)}
          >
            Lihat di peta proyek
          </a>
        </div>
      )}
    </div>
  );
}
