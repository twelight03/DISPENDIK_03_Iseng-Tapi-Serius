import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';

const SURABAYA_CENTER = [-7.258, 112.745];

const PRIORITY_COLORS = {
  Tinggi: '#B42318',
  Sedang: '#B45309',
  Rendah: '#0E6245',
};

function getSchoolLevel(schoolName) {
  const name = (schoolName || '').toUpperCase();
  if (name.startsWith('SMP')) return 'SMP';
  if (name.startsWith('SMA') || name.startsWith('SMK')) return 'SMA/SMK';
  return 'SD';
}

function createMiniLevelIcon(level, fillColor, size) {
  const half = size / 2;
  let shapeSvg = '';
  if (level === 'SMP') {
    const inset = 1.8;
    const w = size - inset * 2;
    shapeSvg = `<rect x="${inset}" y="${inset}" width="${w}" height="${w}" rx="2" fill="${fillColor}" stroke="#FFFFFF" stroke-width="1.4" />`;
  } else if (level === 'SMA/SMK') {
    shapeSvg = `<polygon points="${half},1.2 ${size - 1.2},${size - 1.8} 1.2,${size - 1.8}" fill="${fillColor}" stroke="#FFFFFF" stroke-width="1.4" stroke-linejoin="round" />`;
  } else {
    shapeSvg = `<circle cx="${half}" cy="${half}" r="${half - 1.8}" fill="${fillColor}" stroke="#FFFFFF" stroke-width="1.4" />`;
  }
  return L.divIcon({
    className: 'lentera-level-marker',
    html: `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display:block;overflow:visible;">${shapeSvg}</svg>`,
    iconSize: [size, size],
    iconAnchor: [half, half],
    popupAnchor: [0, -half],
  });
}

export function SurabayaMiniMap({ complaints, onSelectComplaint }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  const mappedSchools = useMemo(() => {
    const map = new Map();
    complaints.forEach((item) => {
      if (!item.npsn || typeof item.lat !== 'number' || typeof item.lng !== 'number') return;
      const existing = map.get(item.npsn);
      if (!existing) {
        map.set(item.npsn, {
          npsn: item.npsn,
          schoolName: item.schoolName,
          kecamatan: item.kecamatan,
          lat: item.lat,
          lng: item.lng,
          count: 1,
          highestPriority: item.priority,
          latestComplaint: item,
        });
      } else {
        existing.count += 1;
        if (item.priority === 'Tinggi') existing.highestPriority = 'Tinggi';
        else if (item.priority === 'Sedang' && existing.highestPriority === 'Rendah') {
          existing.highestPriority = 'Sedang';
        }
      }
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [complaints]);

  const unmappedCount = useMemo(
    () => complaints.filter((item) => !item.npsn || item.lat == null || item.lng == null).length,
    [complaints]
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: SURABAYA_CENTER,
      zoom: 12,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    // OpenStreetMap tile gratis tanpa API key, dibuat monokrom halus via CSS .lentera-map-tiles
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    mappedSchools.forEach((school) => {
      const color = PRIORITY_COLORS[school.highestPriority] || '#163A5F';
      const size = Math.min(16, 11 + (school.count - 1) * 1.2);
      const level = getSchoolLevel(school.schoolName);

      const marker = L.marker([school.lat, school.lng], {
        icon: createMiniLevelIcon(level, color, size),
      });

      const escapeHtml = (val) =>
        String(val ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      const popupEl = document.createElement('div');
      popupEl.className = 'min-w-[200px] text-[12px] text-[#111827]';
      popupEl.innerHTML = `
        <div style="font-weight:600;font-size:13px;color:#111827;">${escapeHtml(school.schoolName)}</div>
        <div style="margin-top:2px;font-family:'IBM Plex Mono',monospace;font-size:11px;color:#4B5563;">NPSN ${escapeHtml(school.npsn)}</div>
        <div style="margin-top:4px;color:#4B5563;">Kec. ${escapeHtml(school.kecamatan)} · <strong>${Number(school.count) || 0} aduan</strong>${school.count >= 2 ? ' (pola berulang)' : ''}</div>
      `;

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.textContent = 'Lihat kasus terbaru';
      actionBtn.style.cssText =
        'margin-top:8px;padding:5px 10px;border-radius:6px;background:#163A5F;color:#fff;font-size:12px;font-weight:500;border:0;cursor:pointer;';
      actionBtn.addEventListener('click', () => {
        onSelectComplaint(school.latestComplaint);
      });
      popupEl.appendChild(actionBtn);

      marker.bindPopup(popupEl);
      marker.addTo(group);
    });
  }, [mappedSchools, onSelectComplaint]);

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        className="lentera-map-tiles h-[290px] w-full overflow-hidden rounded-[6px] border border-[#D9E0E8]"
        aria-label="Peta ringkas sebaran aduan satuan pendidikan Kota Surabaya"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#4B5563]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#B42318]" aria-hidden="true" />
            Tinggi
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#B45309]" aria-hidden="true" />
            Sedang
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#0E6245]" aria-hidden="true" />
            Rendah
          </span>
          <span className="text-[#CBD5E1]" aria-hidden="true">|</span>
          <span className="inline-flex items-center gap-1">● SD</span>
          <span className="inline-flex items-center gap-1">■ SMP</span>
          <span className="inline-flex items-center gap-1">▲ SMA/SMK</span>
        </div>
        <span>
          <strong className="font-mono-code text-[#111827]">{mappedSchools.length}</strong> sekolah
          terpetakan ·{' '}
          <strong className="font-mono-code text-[#111827]">{unmappedCount}</strong> belum terpetakan
        </span>
      </div>
    </div>
  );
}
