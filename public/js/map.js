window.IK = window.IK || {};

IK.MEMORY_CATEGORIES = {
  first: { label: 'İlk', emoji: '💫', color: '#B98AE0' },
  date: { label: 'Buluşma', emoji: '🌅', color: '#F2895F' },
  trip: { label: 'Seyahat', emoji: '✈️', color: '#4C9BE6' },
  food: { label: 'Lezzet', emoji: '🍝', color: '#F5C04A' },
  special: { label: 'Özel Gün', emoji: '🎁', color: '#E8566C' },
};

IK.CITIES = [
  ['İstanbul', 41.0082, 28.9784], ['Ankara', 39.9334, 32.8597], ['İzmir', 38.4237, 27.1428],
  ['Bursa', 40.1885, 29.061], ['Antalya', 36.8969, 30.7133], ['Adana', 37.0, 35.3213],
  ['Konya', 37.8746, 32.4932], ['Gaziantep', 37.0662, 37.3833], ['Kayseri', 38.7312, 35.4787],
  ['Eskişehir', 39.7767, 30.5206], ['Trabzon', 41.0027, 39.7168], ['Samsun', 41.2867, 36.33],
  ['Diyarbakır', 37.9144, 40.2306], ['Mersin', 36.8121, 34.6415], ['Denizli', 37.7765, 29.0864],
  ['Muğla', 37.2153, 28.3636], ['Bodrum', 37.0344, 27.4305], ['Erzurum', 39.9043, 41.2679],
  ['Van', 38.4942, 43.38], ['Sakarya', 40.7569, 30.3781], ['Kocaeli', 40.8533, 29.8815],
  ['Tekirdağ', 40.978, 27.511], ['Çanakkale', 40.1553, 26.4142], ['Malatya', 38.3552, 38.3095],
  ['Hatay', 36.2021, 36.1606], ['Nevşehir', 38.6244, 34.7239], ['Edirne', 41.6771, 26.5557],
  ['Rize', 41.0201, 40.5234], ['Şanlıurfa', 37.1591, 38.7969], ['Aydın', 37.856, 27.8416],
  ['Berlin', 52.52, 13.405], ['Londra', 51.5072, -0.1276], ['Amsterdam', 52.3676, 4.9041],
  ['Paris', 48.8566, 2.3522], ['Viyana', 48.2082, 16.3738], ['New York', 40.7128, -74.006],
];

IK.findCity = function (name) {
  return IK.CITIES.find((c) => c[0] === name) || null;
};

IK.MemoryMap = class {
  constructor(App) {
    this.App = App;
    this.map = null;
    this.layer = null;
  }

  mount(el) {
    this.el = el;
    if (!window.L) {
      el.innerHTML = `<div class="map-fallback">${IK.icon('map', 36)}<p>Harita yüklenemedi (internet bağlantısı gerekiyor).<br>Anılarınız aşağıdaki zaman tünelinde duruyor.</p></div>`;
      return;
    }
    this.map = L.map(el, { zoomControl: false, attributionControl: true, worldCopyJump: true }).setView([39.0, 35.0], 5);
    L.control.zoom({ position: 'bottomright' }).addTo(this.map);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '© OpenStreetMap katkıcıları © CARTO',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(this.map);
    this.layer = L.layerGroup().addTo(this.map);

    this.map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      const div = document.createElement('div');
      div.className = 'map-pop-add';
      div.innerHTML = `<p>Bu noktaya bir anı eklemek ister misin?</p><button class="btn btn-sm btn-primary">${IK.icon('plus', 16)} Buraya anı ekle</button>`;
      div.querySelector('button').addEventListener('click', () => {
        this.map.closePopup();
        this.App.openMemoryForm({ lat, lng });
      });
      L.popup({ closeButton: false, className: 'ik-popup' }).setLatLng(e.latlng).setContent(div).openOn(this.map);
    });
    this.fitted = false;
  }

  render(memories, partners) {
    if (!this.map) return;
    this.layer.clearLayers();
    const bounds = [];
    const esc = this.App.esc;

    for (const m of memories || []) {
      const cat = IK.MEMORY_CATEGORIES[m.category] || IK.MEMORY_CATEGORIES.date;
      const icon = L.divIcon({
        className: 'mem-pin-wrap',
        html: `<div class="mem-pin" style="--pc:${cat.color}"><span>${cat.emoji}</span></div>`,
        iconSize: [40, 48],
        iconAnchor: [20, 46],
        popupAnchor: [0, -42],
      });
      const html = `
        <div class="mem-pop">
          ${m.photo ? `<img src="${m.photo}" alt="">` : ''}
          <div class="mp-body">
            <span class="chip" style="--cc:${cat.color}">${cat.emoji} ${cat.label}</span>
            <h4>${esc(m.title)}</h4>
            <p class="mp-meta">${this.App.formatDate(m.date)} · ${esc(m.location)}</p>
            ${m.note ? `<p class="mp-note">${esc(m.note)}</p>` : ''}
          </div>
        </div>`;
      L.marker([m.lat, m.lng], { icon }).bindPopup(html, { className: 'ik-popup', maxWidth: 260 }).addTo(this.layer);
      bounds.push([m.lat, m.lng]);
    }

    const pts = [];
    for (const r of ['a', 'b']) {
      const p = partners && partners[r];
      if (!p || !Number.isFinite(p.lat)) continue;
      const initial = esc((p.name || '?').charAt(0).toUpperCase());
      const icon = L.divIcon({
        className: 'mem-pin-wrap',
        html: `<div class="person-pin" style="--pc:${r === 'a' ? 'var(--pa)' : 'var(--pb)'}">${p.photo ? `<img src="${p.photo}" alt="">` : initial}</div>`,
        iconSize: [38, 38],
        iconAnchor: [19, 19],
      });
      L.marker([p.lat, p.lng], { icon, zIndexOffset: 500 })
        .bindPopup(`<div class="mem-pop"><div class="mp-body"><h4>${esc(p.name)}</h4><p class="mp-meta">${esc(p.city || '')}</p></div></div>`, { className: 'ik-popup' })
        .addTo(this.layer);
      pts.push([p.lat, p.lng]);
      bounds.push([p.lat, p.lng]);
    }
    if (pts.length === 2) {
      L.polyline(pts, { color: '#6E4A8E', weight: 2.5, dashArray: '6 8', opacity: 0.7 }).addTo(this.layer);
    }

    if (!this.fitted && bounds.length) {
      this.fitted = true;
      if (bounds.length === 1) this.map.setView(bounds[0], 9);
      else this.map.fitBounds(bounds, { padding: [40, 40], maxZoom: 10 });
    }
  }

  focus(lat, lng) {
    if (!this.map) return;
    this.map.flyTo([lat, lng], 12, { duration: 0.8 });
  }

  invalidate() {
    if (this.map) setTimeout(() => this.map.invalidateSize(), 60);
  }
};
