"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import L from "leaflet";

import { categoryLabel, statusPresentation } from "@/projects/presentation";
import { formatBudgetShort, formatPercent } from "@/projects/format";
import { useTheme } from "@/theme/ThemeProvider";
import type { MonitoringStatus, ProjectCategory } from "@/domain/types";

import "leaflet/dist/leaflet.css";

export type MapProject = {
  id: string;
  /** Dipakai tautan detail: /proyek/<slug>. */
  slug: string;
  name: string;
  category: ProjectCategory;
  kecamatan: string;
  latitude: number;
  longitude: number;
  status: MonitoringStatus;
  officialProgress: number;
  communityProgress: number | null;
  budgetAllocation: number;
};

type ProjectMapProps = {
  projects: MapProject[];
  selectedProjectId: string | null;
  onSelectProject: (projectId: string) => void;
  /**
   * Dipanggil saat popup ditutup pengguna. Identitas proyeknya ikut dikirim
   * supaya pemanggil bisa mengabaikannya kalau proyek itu sudah bukan pilihan
   * yang berlaku lagi — popup lama yang menutup tidak boleh menghapus pilihan
   * yang lebih baru.
   */
  onDismissProject: (projectId: string) => void;
};

/**
 * Pusat awal peta sebelum bingkai dihitung dari data: Denpasar, Bali. Hanya
 * titik mula — bingkai sebenarnya selalu dihitung fitBounds dari proyeknya.
 */
const DEMO_CENTER: L.LatLngExpression = [-8.656, 115.216];
const ALL_PROJECTS_PADDING: [number, number] = [48, 48];
/** Jari-jari penanda. Satu nilai untuk semua keadaan: penanda tidak pernah
 *  membesar. Keadaan terpilih ditandai cincin di luarnya, bukan ukurannya. */
const MARKER_RADIUS = 6.5;
/** Cincin pilihan: radius lebih besar, tanpa isi, hanya garis. */
const SELECTION_RING_GAP = 5;
/** Garis penanda: tipis, hanya sebagai pemisah dari ubin di belakangnya. */
const MARKER_OUTLINE_WIDTH = 1.5;
/** Tinggi cadangan popup, hanya dipakai kalau pengukuran gagal. Ukuran yang
 *  sebenarnya selalu diukur dari popupnya sendiri sebelum kamera digerakkan. */
const POPUP_HEIGHT_FALLBACK = 196;
const POPUP_WIDTH_ESTIMATE = 280;
/** Jarak aman dari tepi peta saat menggeser kamera. */
const CAMERA_MARGIN = 56;
/** Jarak minimum antara popup yang terbuka dan tepi peta. */
const POPUP_GAP = 8;
/**
 * Bantalan pengaman untuk kamera.
 *
 * Diukur di peramban: titik kontainer yang dihitung Leaflet (latLngToContainerPoint)
 * berselisih tetap sekitar 20px dari posisi penanda yang benar-benar dilukis pada
 * tata letak ini. Selisihnya tidak berubah saat peta digeser, jadi ia diimbangi
 * dengan bantalan tetap — bukan dengan menambah jarak sesuka hati, dan bukan
 * dengan menebak arah pergeseran.
 */
const SAFETY_MARGIN = 28;
/** Lama kamera bergeser. Cukup untuk terasa halus, cukup pendek untuk tidak
 *  menghambat pilihan berikutnya. */
const CAMERA_DURATION = 0.25;

type MarkerEntry = {
  marker: L.CircleMarker;
  ring: L.CircleMarker;
  project: MapProject;
};

export function ProjectMap({
  projects,
  selectedProjectId,
  onSelectProject,
  onDismissProject,
}: ProjectMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersRef = useRef<Map<string, MarkerEntry>>(new Map());
  const popupRef = useRef<L.Popup | null>(null);
  /** Proyek yang popupnya sedang terbuka. Ini yang membedakan "diganti" dari
   *  "ditutup pengguna" saat peristiwa popupclose datang. */
  const openPopupProjectRef = useRef<string | null>(null);
  /** Bingkai awal hanya sekali. Setelah itu kamera milik pengguna. */
  const hasFramedRef = useRef(false);
  const [isNavigationHintVisible, setIsNavigationHintVisible] = useState(false);

  /*
   * Callback pilihan disimpan di ref, bukan dipasang langsung ke penanda.
   * Kalau identitas fungsi ini berubah (dan itu wajar terjadi di React), efek
   * yang menggambar penanda tidak ikut berjalan — penanda tidak perlu dibongkar
   * hanya karena fungsi induknya dibuat ulang.
   */
  const selectRef = useRef(onSelectProject);
  const dismissRef = useRef(onDismissProject);
  useEffect(() => {
    selectRef.current = onSelectProject;
    dismissRef.current = onDismissProject;
  }, [onSelectProject, onDismissProject]);

  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  /*
   * Ubin peta diminta ke rute milik kita sendiri (/api/map-tiles), bukan ke
   * CARTO langsung. Rute itu yang menyisipkan kunci API di sisi server, jadi
   * kunci tersebut tidak pernah sampai ke browser. Dua gaya yang ASLI, bukan
   * ubin terang yang dibalik saringan CSS.
   */
  const tileStyle = isDark ? "dark_all" : "light_all";
  const tileAttribution =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, &copy; <a href="https://carto.com/attributions">CARTO</a>';

  /** Warna garis penanda dan cincin pilihan: berbeda per tema supaya kontras
   *  terhadap ubinnya. Cincinnya memakai aksen, bukan warna status — warna
   *  status tetap milik penandanya. */
  const outlineColor = isDark ? "#0b0f10" : "#ffffff";
  const ringColor = isDark ? "#c6ff00" : "#4a6600";

  // Efek pertama: buat peta sekali saja, sekaligus pasang cara berinteraksinya.
  useEffect(() => {
    const container = containerRef.current;
    if (container === null || mapRef.current !== null) {
      return;
    }

    // Rujukan lapisan penanda disalin ke variabel lokal: `markersRef.current`
    // bisa berubah saat fungsi pembersihan dijalankan, dan aturan react-hooks
    // menuntut nilai yang stabil di titik itu.
    const penandaSaatIni = markersRef.current;

    const map = L.map(container, {
      center: DEMO_CENTER,
      zoom: 12,
      zoomControl: false,
      minZoom: 10,
      maxZoom: 17,
      scrollWheelZoom: false,
      doubleClickZoom: true,
    });

    const layer = L.tileLayer(`/api/map-tiles/{z}/{x}/{y}?style=${tileStyle}`, {
      attribution: tileAttribution,
      maxZoom: 19,
      minZoom: 10,
    }).addTo(map);

    tileLayerRef.current = layer;
    mapRef.current = map;

    /*
     * Peredup popup dimatikan. Peredup adalah sistem kamera kedua: kalau ia
     * aktif saat kita sedang menggeser peta, keduanya berebut dan hasilnya
     * peta yang bergerak dua kali. Kamera di peta ini hanya digerakkan oleh
     * satu tempat — fungsi moveIntoView di bawah.
     */
    /*
     * Tidak ada lagi penanganan klik untuk aksi di dalam popup. Aksi "Lihat
     * detail proyek" kini tautan biasa ke /proyek/<slug>: tautan asli bisa
     * dibuka di tab baru, bisa dibagikan, dan tombol Back peramban berperilaku
     * wajar — tiga hal yang tidak didapat dari tombol ber-JavaScript.
     */

    /*
     * Pengguna menutup popup sendiri. Yang penting di sini: identitas proyeknya
     * dibandingkan nanti di pemanggil, jadi popup lama yang kebetulan menutup
     * belakangan tidak menghapus pilihan yang lebih baru.
     */
    map.on("popupclose", () => {
      const projectId = openPopupProjectRef.current;
      openPopupProjectRef.current = null;
      if (projectId !== null) {
        dismissRef.current(projectId);
      }
    });

    function handleControlWheel(event: WheelEvent) {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }
      // preventDefault wajib di sini: tanpa itu, Ctrl + gulir akan meng-zoom
      // seluruh halaman, bukan petanya.
      event.preventDefault();
      map.setZoom(map.getZoom() + (event.deltaY < 0 ? 1 : -1));
    }

    const showNavigationHint = () => setIsNavigationHintVisible(true);
    const hideNavigationHint = () => setIsNavigationHintVisible(false);

    container.addEventListener("wheel", handleControlWheel, { passive: false });
    container.addEventListener("mouseenter", showNavigationHint);
    container.addEventListener("mouseleave", hideNavigationHint);
    container.addEventListener("focusin", showNavigationHint);
    container.addEventListener("focusout", hideNavigationHint);

    // Leaflet menghitung ukuran wadah saat peta dibuat. Kalau wadahnya baru
    // selesai ditata setelah itu, ubinnya perlu dihitung ulang.
    const resizeObserver = new ResizeObserver(() => map.invalidateSize());
    resizeObserver.observe(container);

    return () => {
      container.removeEventListener("wheel", handleControlWheel);
      container.removeEventListener("mouseenter", showNavigationHint);
      container.removeEventListener("mouseleave", hideNavigationHint);
      container.removeEventListener("focusin", showNavigationHint);
      container.removeEventListener("focusout", hideNavigationHint);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      popupRef.current = null;
      openPopupProjectRef.current = null;
      penandaSaatIni.clear();
    };
    // Peta dibuat sekali saja. Gaya ubinnya diganti oleh efek di bawah, bukan
    // dengan membongkar dan memasang ulang peta — itu akan menghapus posisi,
    // zoom, dan penanda yang sedang aktif.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /*
   * Gaya ubin diganti saat tema berubah, memakai `setUrl` pada lapisan yang
   * sudah ada. Yang TIDAK dilakukan di sini: memasang ulang peta.
   */
  useEffect(() => {
    tileLayerRef.current?.setUrl(`/api/map-tiles/{z}/{x}/{y}?style=${tileStyle}`);
  }, [tileStyle]);

  /*
   * Warna garis penanda dan cincin diganti lewat setStyle, bukan dengan
   * membongkar penandanya. Membongkar dan memasang ulang seluruh penanda hanya
   * untuk mengganti warna akan menghapus popup yang sedang terbuka.
   */
  useEffect(() => {
    for (const entry of markersRef.current.values()) {
      entry.marker.setStyle({ color: outlineColor });
      entry.ring.setStyle({ color: ringColor });
    }
  }, [outlineColor, ringColor]);

  /*
   * Penanda diselaraskan dengan daftar proyek yang berlaku, bukan digambar ulang
   * seluruhnya. Yang dipertahankan: penanda yang proyeknya masih ada — identitas
   * React-nya adalah id proyek, dan identitas objek Leaflet-nya adalah penanda
   * yang sama dari waktu ke waktu. Yang berubah hanya penanda yang memang datang
   * atau pergi (misalnya karena filter).
   *
   * Inilah perbaikan intinya: sebelumnya efek ini ikut berjalan setiap kali
   * proyek yang dipilih berubah, sehingga satu klik membongkar dan membuat ulang
   * SELURUH penanda. Penanda baru muncul di posisi yang dihitung saat peta masih
   * bergerak — itulah kedipan, penanda yang terlihat berpindah, dan penanda yang
   * sesaat tampak membesar (yang terpilih dibuat dengan radius lebih besar).
   */
  useEffect(() => {
    const map = mapRef.current;
    if (map === null) {
      return;
    }

    const ids = new Set(projects.map((project) => project.id));

    for (const [id, entry] of [...markersRef.current]) {
      if (!ids.has(id)) {
        entry.marker.remove();
        entry.ring.remove();
        markersRef.current.delete(id);
      }
    }

    for (const project of projects) {
      const existing = markersRef.current.get(project.id);
      if (existing !== undefined) {
        // Koordinat proyek tidak pernah berubah; ini hanya menjaga data yang
        // dipakai popup tetap yang terbaru.
        existing.project = project;
        continue;
      }

      const presentation = statusPresentation[project.status];
      const latlng: L.LatLngExpression = [project.latitude, project.longitude];

      /*
       * Cincin pilihan dulu, baru penandanya: keduanya berada di pane yang sama,
       * jadi urutan penambahan menentukan siapa dilukis di atas.
       */
      const ring = L.circleMarker(latlng, {
        radius: MARKER_RADIUS + SELECTION_RING_GAP,
        color: ringColor,
        weight: 1.5,
        opacity: 0,
        fill: false,
        // Tidak boleh menangkap klik: cincin ada di luar penanda, dan klik di
        // situ tetap harus mengenai penandanya.
        interactive: false,
      });
      const marker = L.circleMarker(latlng, {
        radius: MARKER_RADIUS,
        color: outlineColor,
        weight: MARKER_OUTLINE_WIDTH,
        fillColor: presentation.markerColor,
        fillOpacity: 1,
      });

      marker.bindTooltip(project.name, { direction: "top", offset: [0, -10], opacity: 0.95 });
      // Handler dipasang sekali, memanggil lewat ref: tidak pernah dipasang
      // ulang saat fungsi induknya berganti.
      marker.on("click", () => selectRef.current(project.id));

      ring.addTo(map);
      marker.addTo(map);
      markersRef.current.set(project.id, { marker, ring, project });
    }

    // Bingkai awal: hanya sekali, saat proyek pertama kali tergambar.
    if (!hasFramedRef.current && projects.length > 0) {
      hasFramedRef.current = true;
      map.fitBounds(boundsOf(projects), { padding: ALL_PROJECTS_PADDING, maxZoom: 14 });
    }
  }, [projects, outlineColor, ringColor]);

  /*
   * Satu sumber kebenaran untuk pilihan: peta mengikuti selectedProjectId,
   * bukan menyimpan pilihannya sendiri. Efek ini hanya menyentuh penanda dan
   * kamera — tidak ada penanda yang dibongkar, tidak ada zoom yang diubah.
   */
  useEffect(() => {
    const map = mapRef.current;
    if (map === null) {
      return;
    }

    for (const [id, entry] of markersRef.current) {
      const isSelected = id === selectedProjectId;
      // Cincinnya yang menyala, ukuran penanda tidak berubah.
      entry.ring.setStyle({ opacity: isSelected ? 1 : 0 });
    }

    if (selectedProjectId === null) {
      if (openPopupProjectRef.current !== null) {
        openPopupProjectRef.current = null;
        map.closePopup();
      }
      return;
    }

    const entry = markersRef.current.get(selectedProjectId);
    if (entry === undefined) {
      return;
    }

    entry.marker.bringToFront();
    entry.ring.bringToFront();

    /*
     * Satu popup yang dipakai ulang untuk semua proyek. Dengan satu instance,
     * popup lama diganti di tempatnya: tidak ada popup bayangan yang memudar
     * sambil popup baru muncul, dan tidak ada animasi keluar-masuk yang
     * bertumpuk. `autoPan` dimatikan karena kamera diurus di bawah.
     */
    const popup = popupRef.current ?? L.popup({ closeButton: true, maxWidth: 280, autoPan: false });
    popupRef.current = popup;
    /*
     * Lebarnya mengikuti lebar peta, bukan angka tetap. Di layar sempit, popup
     * selebar 280px tidak muat di peta yang tinggal ~350px — dan popup yang
     * keluar tepi lebih buruk daripada popup yang teksnya membungkus sedikit
     * lebih rapat. Di layar lebar angkanya tetap 280.
     */
    const ukuranPeta = map.getSize();
    /*
     * Lebarnya dibatasi supaya kamera masih punya ruang untuk bekerja. Popup
     * selebar 280px di peta selebar 348px (ponsel) tidak menyisakan ruang sama
     * sekali: penanda di tepi mana pun membuat popupnya menonjol keluar, dan
     * tidak ada posisi peta yang bisa memperbaikinya. Di peta lebar angkanya
     * tetap 280.
     */
    popup.options.maxWidth = Math.max(200, Math.min(280, ukuranPeta.x - 120));
    /*
     * Tingginya juga dibatasi oleh peta. Di layar sempit peta bisa hanya ~320px
     * tinggi sementara popupnya ~290px — popup setinggi itu tidak akan pernah
     * muat, dan menggeser peta ke mana pun tidak menolong. Dengan batas tinggi,
     * isinya yang menggulir: tidak ada informasi yang hilang, dan popupnya tetap
     * berada di dalam peta.
     */
    popup.options.maxHeight = Math.min(420, Math.max(150, ukuranPeta.y - 2 * CAMERA_MARGIN - 8));
    /*
     * Lebar pembungkus popup = lebar isi + bantalan kiri-kanan + garis tepi
     * (12+14+1) sesuai aturan .leaflet-popup-content-wrapper. Dipakai nanti untuk
     * menghitung ruang aman, jadi angkanya harus pasti.
     */
    popup.setLatLng([entry.project.latitude, entry.project.longitude]).setContent(buildPopupHtml(entry.project));

    // Sudah terbuka untuk proyek yang sama: jangan restart apa pun. Memilih
    // proyek yang sama berulang kali harus diam, bukan mengulang animasi.
    const alreadyOpen = openPopupProjectRef.current === selectedProjectId && map.hasLayer(popup);
    if (!alreadyOpen) {
      openPopupProjectRef.current = selectedProjectId;
      map.openPopup(popup);
    }

    /*
     * Kamera: hanya digeser seperlunya, dan zoom tidak pernah diubah. Kalau
     * penanda sudah berada di dalam area yang terlihat (dengan ruang untuk
     * popupnya), tidak ada yang bergerak sama sekali.
     */
    /*
     * Kamera memakai ukuran popup yang SUNGGUHAN, bukan perkiraan.
     *
     * Versi pertama menerka tingginya 196px. Setelah popup punya tombol aksi,
     * popupnya jadi lebih tinggi dari itu — dan pada beberapa penanda, bagian
     * atas popup keluar dari tepi peta. Karena popup-nya sudah dirender saat
     * openPopup() selesai, ukurannya bisa dibaca langsung, jadi tidak ada lagi
     * yang perlu diterka.
     */
    /*
     * Lebarnya diambil dari batas atas yang pasti (maxWidth + bantalan dan garis
     * pembungkus), bukan dari pengukuran sesaat setelah popup dibuka: pada saat
     * itu lebarnya belum final, dan margin yang dihitung dari angka yang terlalu
     * kecil membuat popup tetap menonjol keluar. Tingginya sudah pasti karena
     * dibatasi maxHeight.
     */
    const popupElement = popup.getElement();
    const lebarPopup = (popup.options.maxWidth ?? POPUP_WIDTH_ESTIMATE) + 34;
    const popupSize =
      popupElement === null || popupElement === undefined
        ? { width: lebarPopup, height: POPUP_HEIGHT_FALLBACK }
        : { width: lebarPopup, height: Math.min(popupElement.offsetHeight, (popup.options.maxHeight ?? POPUP_HEIGHT_FALLBACK) + 26) };

    moveIntoView(map, entry.project.latitude, entry.project.longitude, alreadyOpen, popupSize);
  }, [selectedProjectId, projects, outlineColor]);

  const zoomByOneStep = useCallback((direction: 1 | -1) => {
    const map = mapRef.current;
    if (map === null) {
      return;
    }
    map.setZoom(map.getZoom() + direction);
  }, []);

  /** Bingkai ulang seluruh proyek. Ini tindakan yang disengaja pengguna, jadi
   *  fitBounds memang tempatnya di sini — bukan di setiap pemilihan proyek. */
  function showEveryProject() {
    const map = mapRef.current;
    if (map === null || projects.length === 0) {
      return;
    }
    map.stop();
    map.fitBounds(boundsOf(projects), { padding: ALL_PROJECTS_PADDING, maxZoom: 14 });
  }

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="map-canvas"
        role="application"
        aria-label="Peta proyek infrastruktur yang dipantau"
      />

      <div className="map-controls">
        <button
          type="button"
          onClick={showEveryProject}
          title="Tampilkan seluruh proyek"
          className="map-control map-control-wide"
        >
          <ShowAllIcon />
          <span>Semua proyek</span>
        </button>
      </div>

      <div className="map-controls map-controls-right">
        <MapControlButton label="Perbesar" onClick={() => zoomByOneStep(1)}>
          <PlusIcon />
        </MapControlButton>
        <MapControlButton label="Perkecil" onClick={() => zoomByOneStep(-1)}>
          <MinusIcon />
        </MapControlButton>
      </div>

      {isNavigationHintVisible && (
        <p className="map-hint">Ctrl + gulir untuk zoom &middot; geser untuk menggeser peta</p>
      )}
    </div>
  );
}

function boundsOf(projects: MapProject[]): L.LatLngBounds {
  return L.latLngBounds(projects.map((project) => [project.latitude, project.longitude]));
}

/**
 * Menggeser kamera sesedikit mungkin supaya titik dan popupnya terlihat utuh.
 *
 * Zoom tidak pernah disentuh di sini. Kalau titik sudah berada di dalam area
 * yang aman, fungsi ini tidak melakukan apa-apa — jadi memilih proyek yang
 * sudah terlihat benar-benar diam.
 */
function moveIntoView(
  map: L.Map,
  latitude: number,
  longitude: number,
  alreadyOpen: boolean,
  popup: { width: number; height: number },
) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const size0 = map.getSize();

  /*
   * Area aman: peta dikurangi jarak aman tepi, dengan ruang setinggi popupnya
   * di atas penanda (popup selalu terbuka di atas penanda) dan selebar setengah
   * popup di kiri-kanan. Angkanya dari pengukuran popup yang sebenarnya.
   *
   * Marginnya yang MEMANG BISA dicapai, bukan yang ideal.
   * Kalau popupnya selebar 300px di peta selebar 348px, menyisakan 300px di
   * kiri-kanan mustahil — dan area aman yang mustahil membuat peta digeser ke
   * tempat yang salah. Karena itu sisinya dijepit ke sisa ruang yang nyata.
   */
  /*
   * Marginnya diturunkan dari aturan yang sebenarnya: popup berada di TENGAH
   * penanda. Kalau penanda boleh berada di jarak x dari tepi, popupnya menonjol
   * keluar sebesar (lebar popup / 2) - x. Jadi supaya popupnya masuk, penanda
   * harus berjarak minimal setengah lebar popup dari tepi kiri dan kanan, dan
   * setinggi popupnya dari tepi atas.
   *
   * Percobaan sebelumnya memakai separuh SISA ruang sebagai margin. Angka itu
   * terlalu kecil: penanda di tepi tetap membuat popup menonjol keluar, dan di
   * peta selebar 348px tonjolannya sampai 67px.
   */
  const samping = popup.width / 2 + POPUP_GAP + SAFETY_MARGIN;
  const atas = popup.height + POPUP_GAP + SAFETY_MARGIN;
  const paddingTopLeft: [number, number] = [samping, atas];
  const paddingBottomRight: [number, number] = [samping, POPUP_GAP];

  const size = size0;
  const point = map.latLngToContainerPoint([latitude, longitude]);

  /*
   * Perpindahan dihitung sendiri, bukan diserahkan ke panInside.
   *
   * Percobaan pertama memakai panInside dengan area aman dari pengukuran, dan
   * hasilnya tidak bisa diandalkan di peta kecil: penanda justru terdorong ke
   * tepi. Menghitung sendiri berarti yang terjadi persis yang dihitung — berapa
   * piksel, arah mana — dan itu bisa diperiksa langsung di peramban.
   *
   * panBy menggeser PANDANGAN sebesar offset, jadi isi peta bergerak ke arah
   * sebaliknya. Karena itu offsetnya dibalik di sini: penanda yang terlalu ke
   * kiri harus bergerak ke kanan.
   */
  const batasKiri = paddingTopLeft[0];
  const batasKanan = size.x - paddingBottomRight[0];
  const batasAtas = paddingTopLeft[1];
  const batasBawah = size.y - paddingBottomRight[1];

  /*
   * Kotak yang terbalik tidak punya arti (batas atas di bawah batas bawah) dan
   * menyerahkannya ke perhitungan hanya menghasilkan peta yang bergerak ke tempat
   * yang tidak berhubungan. Lebih baik diam.
   */
  if (batasAtas >= batasBawah || batasKiri >= batasKanan) {
    return;
  }

  /** Titik di dalam area aman tidak digeser; yang di luar ditarik ke batas terdekat. */
  function tarikKeBatas(nilai: number, bawah: number, atas: number): number {
    if (nilai < bawah) {
      return bawah;
    }
    if (nilai > atas) {
      return atas;
    }
    return nilai;
  }

  const tujuanX = tarikKeBatas(point.x, batasKiri, batasKanan);
  const tujuanY = tarikKeBatas(point.y, batasAtas, batasBawah);

  // Sudah berada di dalam area aman: kamera tidak disentuh sama sekali. Inilah
  // yang membuat memilih proyek yang sudah terlihat, atau memilih proyek yang
  // sama berulang kali, benar-benar diam.
  if (tujuanX === point.x && tujuanY === point.y) {
    return;
  }

  /*
   * Pusat peta yang baru dihitung di ruang piksel absolut, bukan lewat panBy.
   *
   * Hubungannya pasti: titik pada layar = (piksel penanda) - (piksel pusat) +
   * (setengah ukuran peta). Jadi untuk menaruh penanda di `tujuan`, pusatnya
   * harus di `piksel penanda + setengah ukuran - tujuan`. Tidak ada arah yang
   * perlu ditebak — dan itu penting, karena dua percobaan sebelumnya memakai
   * panBy dengan tebakan arah yang salah sehingga penanda justru menjauh.
   */
  const pikselPenanda = map.project([latitude, longitude]);
  const pikselPusatBaru = L.point(
    pikselPenanda.x + size.x / 2 - tujuanX,
    pikselPenanda.y + size.y / 2 - tujuanY,
  );

  // Gerakan yang sedang berjalan dibatalkan dulu, bukan ditumpuk: dua gerakan
  // kamera bersamaan membuat peta mendarat di tempat yang salah.
  map.stop();
  map.panTo(map.unproject(pikselPusatBaru), {
    animate: !reducedMotion,
    duration: CAMERA_DURATION,
  });
}

function MapControlButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className="map-control">
      {children}
    </button>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <line x1="10" y1="4" x2="10" y2="16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <line x1="4" y1="10" x2="16" y2="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function MinusIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <line x1="4" y1="10" x2="16" y2="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ShowAllIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M4 7.5V4h3.5M16 7.5V4h-3.5M4 12.5V16h3.5M16 12.5V16h-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="10" cy="10" r="2.25" fill="currentColor" />
    </svg>
  );
}

/**
 * Isi popup.
 *
 * Warnanya dari kelas, bukan dari atribut style bertuliskan kode warna: versi
 * sebelumnya menulis warna gelap langsung di dalam HTML, dan di tema gelap teks
 * gelap di atas permukaan gelap nyaris tidak terbaca.
 */
function buildPopupHtml(project: MapProject): string {
  const presentation = statusPresentation[project.status];

  return `
    <div class="map-popup">
      <p class="map-popup-status" style="color:${presentation.markerColor}">
        ${escapeHtml(presentation.label)}
      </p>
      <p class="map-popup-title">${escapeHtml(project.name)}</p>
      <p class="map-popup-meta">
        ${escapeHtml(categoryLabel[project.category])} &middot; ${escapeHtml(project.kecamatan)}
      </p>
      <dl class="map-popup-figures">
        <div><dt>Progress resmi</dt><dd>${project.officialProgress}%</dd></div>
        <div><dt>Estimasi warga</dt><dd>${escapeHtml(formatPercent(project.communityProgress))}</dd></div>
      </dl>
      <p class="map-popup-budget">Pagu ${escapeHtml(formatBudgetShort(project.budgetAllocation))}</p>
      <a class="map-popup-action" href="/proyek/${escapeHtml(project.slug)}">
        Lihat detail proyek &rarr;
      </a>
      <a class="map-popup-report" href="/lapor?proyek=${escapeHtml(project.slug)}">
        Laporkan kondisi proyek ini
      </a>
    </div>
  `;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
