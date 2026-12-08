import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';

const SURABAYA_CENTER = [-7.258, 112.745];

const PRIORITY_COLORS = {
  Tinggi: '#B42318',
  Sedang: '#92400E',
  Rendah: '#0E6245',
};

function normalizeDistrictName(name) {
  return (name || '').trim().toLowerCase();
}

export function SurabayaFullMap({
  schools,
  districtClusters,
  selectedKecamatan = 'Semua',
  mapMode = 'schools',
  showMarkers,
  showBoundaries = true,
  selectedNpsn,
  resetZoomTick,
  onSelectSchool,
  onSelectDistrict,
  onOpenComplaint,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const boundaryLayerRef = useRef(null);
  const markerLayerRef = useRef(null);
  const markersByNpsnRef = useRef(new Map());
  const [geoJsonData, setGeoJsonData] = useState(null);

  // Muat GeoJSON resmi batas wilayah Kota Surabaya (BPS/HDX 3578) secara lazy dari public/data
  useEffect(() => {
    let cancelled = false;
    fetch('/data/surabaya-kecamatan.geojson')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setGeoJsonData(data);
      })
      .catch(() => {
        // Tetap tampilkan peta dan titik meski GeoJSON gagal dimuat
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: SURABAYA_CENTER,
      zoom: 12,
      scrollWheelZoom: true,
      attributionControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors · Batas Wilayah BPS',
      maxZoom: 19,
    }).addTo(map);

    boundaryLayerRef.current = L.layerGroup().addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      boundaryLayerRef.current = null;
      markerLayerRef.current = null;
      markersByNpsnRef.current.clear();
    };
  }, []);

  useEffect(() => {
    if (!resetZoomTick || !mapRef.current) return;
    mapRef.current.setView(SURABAYA_CENTER, 12, { animate: true });
  }, [resetZoomTick]);

  // Render garis batas wilayah kecamatan (highlight + auto-zoom saat kecamatan dipilih)
  useEffect(() => {
    const boundaryGroup = boundaryLayerRef.current;
    const map = mapRef.current;
    if (!boundaryGroup || !map) return;

    boundaryGroup.clearLayers();
    if (!showBoundaries || !geoJsonData) return;

    const targetDistrict =
      selectedKecamatan !== 'Semua' ? normalizeDistrictName(selectedKecamatan) : null;
    const selectedBounds = L.latLngBounds([]);

    const geoLayer = L.geoJSON(geoJsonData, {
      style: (feature) => {
        const district = normalizeDistrictName(feature?.properties?.district);
        const isMatch = targetDistrict && district === targetDistrict;

        if (targetDistrict) {
          if (isMatch) {
            return {
              color: '#163A5F',
              weight: 2.2,
              opacity: 0.95,
              fillColor: '#163A5F',
              fillOpacity: 0.14,
            };
          }
          return {
            color: '#94A3B8',
            weight: 0.5,
            opacity: 0.25,
            fillColor: '#94A3B8',
            fillOpacity: 0.01,
          };
        }

        return {
          color: '#64748B',
          weight: 0.8,
          opacity: 0.45,
          fillColor: '#163A5F',
          fillOpacity: 0.03,
        };
      },
      onEachFeature: (feature, layer) => {
        const districtName = feature?.properties?.district || '';
        const villageName = feature?.properties?.village || '';
        const isMatch = targetDistrict && normalizeDistrictName(districtName) === targetDistrict;

        if (isMatch && layer.getBounds) {
          selectedBounds.extend(layer.getBounds());
        }

        layer.bindTooltip(
          villageName ? `Kec. ${districtName} · Kel. ${villageName}` : `Kec. ${districtName}`,
          { sticky: true, direction: 'top', opacity: 0.92 }
        );

        layer.on('click', () => {
          if (districtName) {
            onSelectDistrict(districtName);
          }
        });
      },
    });

    geoLayer.addTo(boundaryGroup);

    if (targetDistrict && selectedBounds.isValid()) {
      map.fitBounds(selectedBounds, { padding: [36, 36], maxZoom: 14, animate: true });
    }
  }, [geoJsonData, selectedKecamatan, showBoundaries, onSelectDistrict]);

  // Render titik sekolah atau lingkaran kepadatan kecamatan di atas layer batas wilayah
  useEffect(() => {
    const group = markerLayerRef.current;
    if (!group) return;
    group.clearLayers();
    markersByNpsnRef.current.clear();

    if (!showMarkers) return;

    if (mapMode === 'districts') {
      districtClusters.forEach((cluster) => {
        const radius = Math.min(34, 14 + cluster.count * 4);
        const color = cluster.highCount > 0 ? '#B42318' : '#163A5F';

        const circle = L.circleMarker([cluster.lat, cluster.lng], {
          radius,
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: 0.24,
        });

        const popupEl = document.createElement('div');
        popupEl.className = 'min-w-[190px] text-[12px] text-[#111827]';
        popupEl.innerHTML = `
          <div style="font-weight:600;font-size:13px;color:#111827;">Kec. ${cluster.district}</div>
          <div style="margin-top:4px;color:#4B5563;"><strong>${cluster.count} aduan</strong> · ${cluster.schoolCount} sekolah terdampak</div>
          <div style="margin-top:2px;font-size:11px;color:#596370;">Prioritas tinggi: ${cluster.highCount} kasus</div>
        `;

        const filterBtn = document.createElement('button');
        filterBtn.type = 'button';
        filterBtn.textContent = 'Filter kecamatan ini';
        filterBtn.style.cssText =
          'margin-top:8px;padding:5px 10px;border-radius:6px;background:#163A5F;color:#fff;font-size:12px;font-weight:500;border:0;cursor:pointer;';
        filterBtn.addEventListener('click', () => {
          onSelectDistrict(cluster.district);
        });
        popupEl.appendChild(filterBtn);

        circle.bindPopup(popupEl);
        circle.addTo(group);
      });
      return;
    }

    schools.forEach((school) => {
      const color = PRIORITY_COLORS[school.highestPriority] || '#163A5F';
      const isSelected = school.npsn === selectedNpsn;
      const baseRadius = Math.min(7.5, 4.5 + (school.count - 1) * 0.9);
      const radius = isSelected ? baseRadius + 2 : baseRadius;

      const marker = L.circleMarker([school.lat, school.lng], {
        radius,
        color: isSelected ? '#163A5F' : '#FFFFFF',
        weight: isSelected ? 2.5 : 1.5,
        fillColor: color,
        fillOpacity: 0.92,
      });

      const popupEl = document.createElement('div');
      popupEl.className = 'min-w-[220px] text-[12px] text-[#111827]';
      popupEl.innerHTML = `
        <div style="font-weight:600;font-size:13px;color:#111827;">${school.schoolName}</div>
        <div style="margin-top:2px;font-family:'IBM Plex Mono',monospace;font-size:11px;color:#4B5563;">NPSN ${school.npsn} · ${school.level || 'Sekolah'}</div>
        <div style="margin-top:4px;color:#4B5563;">Kec. ${school.kecamatan} · <strong>${school.count} aduan</strong>${school.count >= 2 ? ' (pola berulang)' : ''}</div>
        <div style="margin-top:2px;font-size:11px;color:#596370;">Koordinat: ${school.coordinateStatus}</div>
      `;

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.textContent = 'Lihat kasus terbaru';
      actionBtn.style.cssText =
        'margin-top:8px;padding:6px 10px;border-radius:6px;background:#163A5F;color:#fff;font-size:12px;font-weight:500;border:0;cursor:pointer;';
      actionBtn.addEventListener('click', () => {
        onOpenComplaint(school.latestComplaint);
      });
      popupEl.appendChild(actionBtn);

      marker.bindPopup(popupEl);
      marker.on('click', () => {
        onSelectSchool(school.npsn);
      });
      marker.addTo(group);
      markersByNpsnRef.current.set(school.npsn, marker);
    });
  }, [
    schools,
    districtClusters,
    mapMode,
    showMarkers,
    selectedNpsn,
    onSelectSchool,
    onSelectDistrict,
    onOpenComplaint,
  ]);

  useEffect(() => {
    if (!selectedNpsn || !mapRef.current || !showMarkers || mapMode !== 'schools') return;
    const targetSchool = schools.find((s) => s.npsn === selectedNpsn);
    const marker = markersByNpsnRef.current.get(selectedNpsn);
    if (targetSchool && marker) {
      mapRef.current.panTo([targetSchool.lat, targetSchool.lng], { animate: true });
      marker.openPopup();
    }
  }, [selectedNpsn, schools, showMarkers, mapMode]);

  return (
    <div
      ref={containerRef}
      className="lentera-map-tiles h-[440px] w-full overflow-hidden rounded-[8px] border border-[#D9E0E8] lg:h-[500px]"
      aria-label="Peta interaktif penuh sebaran aduan satuan pendidikan Kota Surabaya"
    />
  );
}
