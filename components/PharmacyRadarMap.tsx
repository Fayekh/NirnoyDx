'use client';

import React, { useEffect, useRef, useState } from 'react';
import type * as LeafletNamespace from 'leaflet';
import {
  computeHaversineDistanceMeters,
  formatDistanceLabel,
  type PharmacyStockStatusType,
  type RadarPharmacyItem,
} from '@/lib/pharmacy-radar-engine';

export interface PharmacyRadarMapProps {
  patientLat: number;
  patientLng: number;
  radiusKm?: number;
  pharmacies: RadarPharmacyItem[];
  selectedPharmacyId: string | null;
  onSelectPharmacy: (pharmacyId: string) => void;
  language: 'bn' | 'en';
}

const LEAFLET_CSS_ID = 'nirnoydx-leaflet-css';

function ensureLeafletStylesheet(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(LEAFLET_CSS_ID)) return;
  const link = document.createElement('link');
  link.id = LEAFLET_CSS_ID;
  link.rel = 'stylesheet';
  link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
  link.crossOrigin = '';
  document.head.appendChild(link);
}

function getPinColors(status: PharmacyStockStatusType | null | undefined): {
  bg: string;
  border: string;
  text: string;
  labelEn: string;
  labelBn: string;
} {
  switch (status) {
    case 'ENOUGH':
      return {
        bg: '#157F4B',
        border: '#FFFFFF',
        text: '#FFFFFF',
        labelEn: 'In stock',
        labelBn: 'পর্যাপ্ত আছে',
      };
    case 'ALT_AVAILABLE':
      return {
        bg: '#0E7490',
        border: '#FFFFFF',
        text: '#FFFFFF',
        labelEn: 'Alt available',
        labelBn: 'বিকল্প আছে',
      };
    case 'LOW':
      return {
        bg: '#B46914',
        border: '#FFFFFF',
        text: '#FFFFFF',
        labelEn: 'Low stock',
        labelBn: 'অল্প আছে',
      };
    case 'OUT':
      return {
        bg: '#C53030',
        border: '#FFFFFF',
        text: '#FFFFFF',
        labelEn: 'Out of stock',
        labelBn: 'স্টক নেই',
      };
    case 'PENDING':
      return {
        bg: '#53645C',
        border: '#FFFFFF',
        text: '#FFFFFF',
        labelEn: 'Checking...',
        labelBn: 'যাচাই চলছে...',
      };
    default:
      return {
        bg: '#133829',
        border: '#EAF0EC',
        text: '#FFFFFF',
        labelEn: 'Ask stock',
        labelBn: 'স্টক জানুন',
      };
  }
}

export default function PharmacyRadarMap({
  patientLat,
  patientLng,
  radiusKm = 1.5,
  pharmacies,
  selectedPharmacyId,
  onSelectPharmacy,
  language,
}: PharmacyRadarMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof LeafletNamespace | null>(null);
  const mapRef = useRef<LeafletNamespace.Map | null>(null);
  const markersLayerRef = useRef<LeafletNamespace.LayerGroup | null>(null);
  const [mapReady, setMapReady] = useState(false);

  // Dynamically import & initialize Leaflet strictly inside client useEffect
  // with double-init protection and clean map.remove() teardown for React 19
  useEffect(() => {
    let cancelled = false;
    let resizeTimer: number | null = null;
    const el = containerRef.current;
    if (!el) return;

    ensureLeafletStylesheet();

    void import('leaflet')
      .then((mod) => {
        if (cancelled || !containerRef.current || mapRef.current) return;
        const L = (mod.default || mod) as typeof LeafletNamespace;
        leafletRef.current = L;

        const host = containerRef.current as HTMLDivElement & {
          _leaflet_id?: number;
        };
        // Guard against React 19 Strict Mode re-mount on an existing container
        if (host._leaflet_id) {
          delete host._leaflet_id;
          host.innerHTML = '';
        }

        const map = L.map(host, {
          center: [patientLat, patientLng],
          zoom: 14,
          zoomControl: true,
          attributionControl: false,
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
        }).addTo(map);

        const layerGroup = L.layerGroup().addTo(map);
        mapRef.current = map;
        markersLayerRef.current = layerGroup;
        setMapReady(true);

        resizeTimer = window.setTimeout(() => {
          if (!cancelled && mapRef.current) {
            mapRef.current.invalidateSize();
          }
        }, 240);
      })
      .catch(() => {
        // Ignore Leaflet load error in offline/restricted environments
      });

    return () => {
      cancelled = true;
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      markersLayerRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layerGroup = markersLayerRef.current;
    if (!mapReady || !L || !map || !layerGroup) return;

    layerGroup.clearLayers();

    // 0. Search Radius Circle (1.5km / 3km / 10km)
    const radiusCircle = L.circle([patientLat, patientLng], {
      radius: Math.max(0.5, radiusKm) * 1000,
      color: '#133829',
      weight: 1.5,
      opacity: 0.45,
      fillColor: '#133829',
      fillOpacity: 0.06,
      dashArray: '4 4',
    });
    radiusCircle.addTo(layerGroup);

    // 1. Patient location marker
    const patientIcon = L.divIcon({
      className: 'nirnoydx-patient-pin',
      html: `<div style="position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;">
        <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(19,56,41,0.22);"></span>
        <span style="position:relative;width:12px;height:12px;border-radius:9999px;background:#133829;border:2.5px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.25);"></span>
      </div>`,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });

    const patientMarker = L.marker([patientLat, patientLng], {
      icon: patientIcon,
      zIndexOffset: 500,
    });
    patientMarker.bindPopup(
      `<div style="font-family:sans-serif;font-size:12px;font-weight:600;color:#111815;">${
        language === 'bn' ? 'আপনার অবস্থান' : 'Your Location'
      }</div>`
    );
    patientMarker.addTo(layerGroup);

    // 2. Pharmacy markers
    const maxRadiusMeters = Math.max(0.5, radiusKm) * 1000;
    for (const pharm of pharmacies) {
      if (!Number.isFinite(pharm.lat) || !Number.isFinite(pharm.lng)) continue;

      const isSelected = pharm.id === selectedPharmacyId;
      const status = pharm.stock_status?.status ?? null;
      const colors = getPinColors(status);
      const rawDistMeters =
        typeof pharm.distance_meters === 'number' &&
        Number.isFinite(pharm.distance_meters)
          ? pharm.distance_meters
          : typeof pharm.distanceKm === 'number' &&
              Number.isFinite(pharm.distanceKm)
            ? pharm.distanceKm * 1000
            : null;
      const distText = pharm.isUniversalDemo
        ? 'Live Demo · Nationwide'
        : formatDistanceLabel(rawDistMeters, language);
      const statusLabel = language === 'bn' ? colors.labelBn : colors.labelEn;

      const sizePx = isSelected ? 34 : 28;
      const icon = L.divIcon({
        className: 'nirnoydx-pharmacy-pin',
        html: `<div style="
          width:${sizePx}px;
          height:${sizePx}px;
          border-radius:9999px;
          background:${colors.bg};
          color:${colors.text};
          border:${isSelected ? '3px' : '2px'} solid ${colors.border};
          box-shadow:0 4px 12px rgba(19,56,41,0.28);
          display:flex;
          align-items:center;
          justify-content:center;
          font-weight:700;
          font-size:13px;
          transition:transform 0.15s ease;
        ">+</div>`,
        iconSize: [sizePx, sizePx],
        iconAnchor: [sizePx / 2, sizePx / 2],
      });

      const marker = L.marker([pharm.lat, pharm.lng], {
        icon,
        zIndexOffset: isSelected ? 1000 : 200,
      });

      marker.on('click', () => {
        onSelectPharmacy(pharm.id);
      });

      const safeName = String(pharm.name || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const subtitleHtml = distText
        ? `${distText} · <strong style="color:${colors.bg};">${statusLabel}</strong>`
        : `<strong style="color:${colors.bg};">${statusLabel}</strong>`;
      marker.bindPopup(
        `<div style="font-family:sans-serif;min-width:160px;padding:2px 0;">
          <div style="font-size:13px;font-weight:700;color:#111815;margin-bottom:2px;">${safeName}</div>
          <div style="font-size:11px;color:#53645C;">${subtitleHtml}</div>
        </div>`
      );

      marker.addTo(layerGroup);

      if (isSelected) {
        const geoMeters = computeHaversineDistanceMeters(
          patientLat,
          patientLng,
          pharm.lat,
          pharm.lng
        );
        if (!pharm.isUniversalDemo || geoMeters <= maxRadiusMeters) {
          marker.openPopup();
        }
      }
    }

    if (selectedPharmacyId) {
      const target = pharmacies.find((p) => p.id === selectedPharmacyId);
      if (target && Number.isFinite(target.lat) && Number.isFinite(target.lng)) {
        const geoMeters = computeHaversineDistanceMeters(
          patientLat,
          patientLng,
          target.lat,
          target.lng
        );
        if (!target.isUniversalDemo || geoMeters <= maxRadiusMeters) {
          map.panTo([target.lat, target.lng], { animate: true });
          return;
        }
      }
    }

    // Fit map bounds around the patient's search radius and nearby local markers only;
    // explicitly exclude distant isUniversalDemo markers so the map never zooms out nationwide.
    const bounds = radiusCircle.getBounds();
    for (const pharm of pharmacies) {
      if (!Number.isFinite(pharm.lat) || !Number.isFinite(pharm.lng)) continue;
      const geoMeters = computeHaversineDistanceMeters(
        patientLat,
        patientLng,
        pharm.lat,
        pharm.lng
      );
      if (pharm.isUniversalDemo && geoMeters > maxRadiusMeters) {
        continue;
      }
      if (geoMeters <= maxRadiusMeters) {
        bounds.extend([pharm.lat, pharm.lng]);
      }
    }
    const maxZoomForRadius =
      radiusKm <= 1.5 ? 15 : radiusKm <= 3 ? 13 : 11;
    map.fitBounds(bounds, {
      padding: [20, 20],
      maxZoom: maxZoomForRadius,
      animate: true,
    });
  }, [
    mapReady,
    patientLat,
    patientLng,
    radiusKm,
    pharmacies,
    selectedPharmacyId,
    onSelectPharmacy,
    language,
  ]);

  return (
    <div className="relative w-full h-[210px] sm:h-[240px] rounded-2xl overflow-hidden border border-[#E4EAE6] bg-[#EAF0EC]">
      <div ref={containerRef} className="w-full h-full z-0" />
    </div>
  );
}
