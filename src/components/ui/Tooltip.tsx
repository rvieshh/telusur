import { useId } from "react";
import type { CSSProperties, ReactNode } from "react";

/**
 * Keterangan kecil untuk sebuah elemen.
 *
 * Muncul saat penunjuk mengarah ke elemennya atau saat elemennya mendapat
 * fokus — termasuk saat keterangan ini diletakkan DI DALAM tombolnya. Itu
 * penting: fokus menggelembung ke ATAS, bukan ke anaknya, jadi keterangan yang
 * berada di dalam tombol tidak akan pernah tahu tombolnya sedang difokus kalau
 * kemunculannya diatur JavaScript di dalamnya.
 *
 * Karena itu kemunculannya diatur CSS murni (`:hover` dan `:focus-within` pada
 * pemicunya), bukan state React. Dua keuntungannya: perilaku hover dan fokus
 * dijamin sama di setiap pemakaian, dan tidak ada state yang bisa tertinggal
 * terbuka. Keterangannya selalu ada di DOM dan dihubungkan lewat
 * `aria-describedby`, jadi pembaca layar tetap membacanya walau secara visual
 * sedang tersembunyi.
 *
 * Mengapa bukan atribut `title`: `title` tidak bisa ditata, tidak muncul sama
 * sekali saat elemen dijangkau Tab, dan gaya serta waktunya ditentukan peramban
 * satu per satu.
 *
 * Permukaannya pekat, bukan kaca: ini keterangan statis di atas halaman, bukan
 * lapisan interaktif. Kaca hanya dipakai untuk popover dan menu.
 */
export function Tooltip({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  /**
   * Kelas tambahan untuk pembungkusnya.
   *
   * Keterangan ini menyisipkan satu elemen ke dalam tata letak pemakainya, jadi
   * bentuknya bisa disetel dari luar — misalnya supaya mengisi seluruh tombol
   * tempatnya diletakkan.
   */
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();

  return (
    <span className={className === undefined ? "tip" : `tip ${className}`}>
      <span className="tip-inner" aria-describedby={id}>
        {children}
      </span>
      <span role="tooltip" id={id} className="tip-bubble">
        {label}
      </span>
    </span>
  );
}
