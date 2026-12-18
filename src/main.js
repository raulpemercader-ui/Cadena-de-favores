import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './style.css';
import { createClient } from '@supabase/supabase-js';

const env = import.meta.env;
const supabaseUrl = env.VITE_SUPABASE_URL;
const supabaseKey = env.VITE_SUPABASE_ANON_KEY;
const configured = Boolean(supabaseUrl && supabaseKey);

const map = L.map('map', {
  center: [22, 8], zoom: 2, minZoom: 2, maxZoom: 9,
  zoomControl: false, worldCopyJump: true, preferCanvas: true,
  attributionControl: false
});
L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png', {
  subdomains: 'abcd', maxZoom: 19
}).addTo(map);
L.control.zoom({ position: 'bottomright' }).addTo(map);
L.control.attribution({ position: 'bottomleft', prefix: false }).addAttribution('© OpenStreetMap · © CARTO').addTo(map);

const markerLayer = L.layerGroup().addTo(map);
const $ = (id) => document.getElementById(id);
let supabase = null;
let zones = [];

function formatNumber(value) {
  return new Intl.NumberFormat('es-ES').format(Number(value) || 0);
}
function setConnection(connected, label) {
  $('connection-label').textContent = label;
  document.querySelector('.live-state').classList.toggle('is-offline', !connected);
}
function renderStats(stats) {
  $('favor-count').textContent = formatNumber(stats.total_favors);
  $('zone-count').textContent = formatNumber(stats.total_zones);
}
function popupMarkup(zone) {
  const count = formatNumber(zone.favor_count);
  return `<div class="popup-card"><div class="popup-kicker">ZONA DE SOLIDARIDAD</div><div class="popup-place">${escapeHtml(zone.area_label || 'Ubicación aproximada')}</div><div class="popup-count">${count} <span>${Number(zone.favor_count) === 1 ? 'favor registrado' : 'favores registrados'}</span></div><div class="popup-note">Un gesto que puede inspirar muchos más.</div></div>`;
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function renderZones(data) {
  zones = Array.isArray(data) ? data : [];
  markerLayer.clearLayers();
  for (const zone of zones) {
    if (!Number.isFinite(Number(zone.latitude)) || !Number.isFinite(Number(zone.longitude))) continue;
    const intensity = Math.min(1, Math.log10(Math.max(1, Number(zone.favor_count))) / 3);
    const marker = L.circleMarker([zone.latitude, zone.longitude], {
      radius: 4 + intensity * 4,
      color: '#b7e9ff', weight: 1,
      fillColor: Number(zone.favor_count) > 8 ? '#f5c66b' : '#48b9ff',
      fillOpacity: 0.92, opacity: 0.9
    });
    marker.bindPopup(popupMarkup(zone), { className: 'favor-popup', closeButton: false, offset: [0, -5] });
    marker.addTo(markerLayer);
  }
  $('empty-state').hidden = zones.length > 0;
}
async function refresh() {
  if (!supabase) return;
  const [{ data: zoneData, error: zoneError }, { data: statsData, error: statsError }] = await Promise.all([
    supabase.from('favor_zones').select('id, latitude, longitude, favor_count, area_label, updated_at'),
    supabase.rpc('get_public_stats')
  ]);
  if (zoneError || statsError) {
    console.error('No se pudieron cargar los datos públicos:', zoneError || statsError);
    setConnection(false, 'ERROR DE DATOS');
    return;
  }
  renderZones(zoneData || []);
  renderStats(statsData || { total_favors: 0, total_zones: 0 });
  setConnection(true, 'EN DIRECTO');
}

if (configured) {
  supabase = createClient(supabaseUrl, supabaseKey);
  setConnection(false, 'CONECTANDO');
  refresh();
  supabase.channel('public-favor-zones')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'favor_zones' }, refresh)
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') setConnection(true, 'EN DIRECTO');
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setConnection(false, 'SIN CONEXIÓN');
    });
} else {
  renderZones([]);
  renderStats({ total_favors: 0, total_zones: 0 });
  setConnection(false, 'PENDIENTE DE CONFIGURACIÓN');
  $('empty-state').hidden = false;
  $('empty-state').querySelector('.empty-copy').innerHTML = 'La base de datos todavía no está conectada.<br />Cuando se configure, aquí aparecerán datos reales.';
}
