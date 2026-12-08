import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';

const SURABAYA_CENTER = [-7.258, 112.745];

const PRIORITY_COLORS = {
  Tinggi: '#B42318',
  Sedang: '#92400E',
  Rendah: '#0E6245',
};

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
      const radius = Math.min(7, 4.5 + (school.count - 1) * 0.8);

      const marker = L.circleMarker([school.lat, school.lng], {
        radius,
        color: '#FFFFFF',
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.92,
      });

      const popupEl = document.createElement('div');
      popupEl.className = 'min-w-[200px] text-[12px] text-[#111827]';
      popupEl.innerHTML = `
        <div style="font-weight:600;font-size:13px;color:#111827;">${school.schoolName}</div>
        <div style="margin-top:2px;font-family:'IBM Plex Mono',monospace;font-size:11px;color:#4B5563;">NPSN ${school.npsn}</div>
        <div style="margin-top:4px;color:#4B5563;">Kec. ${school.kecamatan} · <strong>${school.count} aduan</strong>${school.count >= 2 ? ' (pola berulang)' : ''}</div>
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
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#B42318]" aria-hidden="true" />
            Prioritas tinggi
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#92400E]" aria-hidden="true" />
            Sedang
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#0E6245]" aria-hidden="true" />
            Rendah
          </span>
        </div>
        <span>
          <strong className="font-mono-code text-[#111827]">{mappedSchools.length}</strong> sekolah
          terpetakan ·{' '}
          <strong className="font-mono-code text-[#111827]">{unmappedCount}</strong> belum terpetakan
        </span>
      </div>

      {/* Ringkasan sekolah ramah keyboard sebagai pendamping peta */}
      <div className="flex flex-wrap gap-2 pt-0.5">
        {mappedSchools.slice(0, 4).map((school) => (
          <button
            key={school.npsn}
            type="button"
            onClick={() => onSelectComplaint(school.latestComplaint)}
            className="inline-flex min-h-[34px] items-center gap-2 rounded-[6px] border border-[#D9E0E8] bg-[#FAFBFC] px-2.5 py-1 text-left text-[12px] text-[#111827] hover:border-[#758394] hover:bg-white"
          >
            <span className="font-medium">{school.schoolName}</span>
            <span className="font-mono-code text-[11px] text-[#596370]">{school.count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
