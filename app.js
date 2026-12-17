(function () {
  "use strict";

  const STORAGE_KEY = "hk_tunnel_traffic_settings_v1";
  const DEFAULT_SETTINGS = {
    apiKey: "AIzaSyBGUC01ae_nV_XQ2RTd8lF8xFTeMzYazDA",
    ehcWestPreset: "cwb",
    scheduleMode: "evening_window",
    intervalMinutes: 20,
    windowStart: "17:00",
    windowEnd: "21:00"
  };

  const state = {
    settings: loadSettings(),
    routeResults: {},
    selectedRouteId: null,
    activeFocus: "all",
    showPolylines: true,
    isLoading: false,
    lastUpdatedAt: null,
    nextAutoRefreshAt: null,
    mapsReady: false,
    map: null,
    trafficLayer: null,
    polylines: {},
    markers: []
  };

  // DOM 元素
  const el = {
    scheduleStatusText: document.getElementById("scheduleStatusText"),
    dataModePill: document.getElementById("dataModePill"),
    lastUpdatedText: document.getElementById("lastUpdatedText"),
    refreshBtn: document.getElementById("refreshBtn"),
    settingsBtn: document.getElementById("settingsBtn"),
    alertBanner: document.getElementById("alertBanner"),
    dashboardGrid: document.getElementById("dashboardGrid"),
    whcSummaryCard: document.getElementById("whcSummaryCard"),
    ehcSummaryCard: document.getElementById("ehcSummaryCard"),
    whcDiffBadge: document.getElementById("whcDiffBadge"),
    whcWinnerText: document.getElementById("whcWinnerText"),
    whcWinnerNote: document.getElementById("whcWinnerNote"),
    ehcDiffBadge: document.getElementById("ehcDiffBadge"),
    ehcWinnerText: document.getElementById("ehcWinnerText"),
    ehcWinnerNote: document.getElementById("ehcWinnerNote"),
    whcCardsContainer: document.getElementById("whcCardsContainer"),
    ehcCardsContainer: document.getElementById("ehcCardsContainer"),
    mapCanvas: document.getElementById("map"),
    mapPlaceholder: document.getElementById("mapPlaceholder"),
    openSettingsFromMapBtn: document.getElementById("openSettingsFromMapBtn"),
    toggleRoutesCheckbox: document.getElementById("toggleRoutesCheckbox"),
    settingsModal: document.getElementById("settingsModal"),
    settingsForm: document.getElementById("settingsForm"),
    apiKeyInput: document.getElementById("apiKeyInput"),
    toggleKeyVisibilityBtn: document.getElementById("toggleKeyVisibilityBtn"),
    copyBookmarkUrlBtn: document.getElementById("copyBookmarkUrlBtn"),
    copyBookmarkStatus: document.getElementById("copyBookmarkStatus"),
    ehcWestPresetSelect: document.getElementById("ehcWestPresetSelect"),
    scheduleModeSelect: document.getElementById("scheduleModeSelect"),
    intervalMinutesSelect: document.getElementById("intervalMinutesSelect"),
    windowStartInput: document.getElementById("windowStartInput"),
    windowEndInput: document.getElementById("windowEndInput"),
    windowHoursRow: document.getElementById("windowHoursRow"),
    clearKeyBtn: document.getElementById("clearKeyBtn"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    cancelSettingsBtn: document.getElementById("cancelSettingsBtn")
  };

  function loadSettings() {
    let saved = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch (_) {
      saved = {};
    }

    const merged = { ...DEFAULT_SETTINGS, ...saved };
    if (!merged.apiKey || !merged.apiKey.trim()) {
      merged.apiKey = DEFAULT_SETTINGS.apiKey;
    }

    // 支援透過 #key=xxx 或 ?key=xxx 快速帶入 API Key 並清除網址列參數
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const searchParams = new URLSearchParams(window.location.search);
    const urlKey = hashParams.get("key") || searchParams.get("key");
    if (urlKey && urlKey.trim()) {
      merged.apiKey = urlKey.trim();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      } catch (_) {}
      if (window.history?.replaceState) {
        window.history.replaceState(null, "", window.location.pathname);
      }
    }

    return merged;
  }

  function saveSettings(nextSettings) {
    state.settings = { ...DEFAULT_SETTINGS, ...nextSettings };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.settings));
    } catch (_) {}
  }

  function getRoutes() {
    return window.HKTunnelConfig.getEntranceRoutes(state.settings);
  }

  function formatMinutes(sec) {
    return Math.max(1, Math.round(sec / 60));
  }

  function formatKm(meters) {
    return (meters / 1000).toFixed(1) + " km";
  }

  function classifyTraffic(durationSec, staticSec) {
    const delayMin = Math.max(0, Math.round((durationSec - staticSec) / 60));
    const ratio = staticSec > 0 ? durationSec / staticSec : 1;

    if (delayMin <= 1 && ratio < 1.2) {
      return {
        label: "暢通",
        pillClass: "status-smooth",
        delayClass: "delay-good",
        delayText: delayMin === 0 ? "無明顯延誤" : `+${delayMin} 分鐘延誤`
      };
    }
    if (delayMin <= 5 && ratio < 1.55) {
      return {
        label: "稍慢",
        pillClass: "status-slow",
        delayClass: "delay-warn",
        delayText: `+${delayMin} 分鐘延誤`
      };
    }
    if (delayMin <= 10 && ratio < 2.0) {
      return {
        label: "擠塞",
        pillClass: "status-congested",
        delayClass: "delay-bad",
        delayText: `+${delayMin} 分鐘延誤`
      };
    }
    return {
      label: "嚴重擠塞",
      pillClass: "status-heavy",
      delayClass: "delay-bad",
      delayText: `+${delayMin} 分鐘延誤`
    };
  }

  function buildGoogleMapsNavUrl(route) {
    const origin = `${route.origin.lat},${route.origin.lng}`;
    const destination = `${route.destination.lat},${route.destination.lng}`;
    const waypoints = (route.intermediates || [])
      .map((item) => `${item.location.lat},${item.location.lng}`)
      .join("|");
    const params = new URLSearchParams({
      api: "1",
      origin,
      destination,
      travelmode: "driving"
    });
    if (waypoints) params.set("waypoints", waypoints);
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }

  function showBanner(message, isError = false, showSettingsCta = false) {
    el.alertBanner.innerHTML = "";
    el.alertBanner.classList.remove("hidden", "is-error");
    if (isError) el.alertBanner.classList.add("is-error");

    const textSpan = document.createElement("span");
    textSpan.textContent = message;
    el.alertBanner.appendChild(textSpan);

    if (showSettingsCta) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-secondary btn-sm";
      btn.textContent = "設定 API Key";
      btn.addEventListener("click", openSettingsModal);
      el.alertBanner.appendChild(btn);
    }
  }

  function hideBanner() {
    el.alertBanner.classList.add("hidden");
    el.alertBanner.innerHTML = "";
  }

  function setLoading(loading) {
    state.isLoading = loading;
    el.refreshBtn.disabled = loading;
    el.refreshBtn.classList.toggle("is-loading", loading);
  }

  function updateModeIndicator() {
    const hasKey = Boolean(state.settings.apiKey.trim());
    el.dataModePill.textContent = hasKey ? "Google Maps 實時" : "示範模式";
    el.dataModePill.classList.toggle("mode-live", hasKey);
    el.dataModePill.classList.toggle("mode-demo", !hasKey);
  }

  function populateDemoData() {
    const routes = getRoutes();
    const now = new Date();
    for (const r of routes) {
      state.routeResults[r.id] = {
        durationSec: r.demoDurationSec,
        staticDurationSec: r.demoStaticSec,
        distanceMeters: r.demoDistanceMeters,
        path: [
          r.origin,
          ...(r.intermediates || []).map((i) => i.location),
          r.destination
        ],
        source: "demo",
        error: null
      };
    }
    state.lastUpdatedAt = now;
    renderDashboard();
  }

  function renderTunnelSummary(tunnelKey, pairRoutes, winnerEl, diffBadgeEl, noteEl) {
    const valid = pairRoutes
      .map((r) => ({ route: r, res: state.routeResults[r.id] }))
      .filter((item) => item.res && !item.res.error && Number.isFinite(item.res.durationSec));

    if (valid.length < 2) {
      winnerEl.textContent = valid.length === 1 ? valid[0].route.title : "等待數據…";
      diffBadgeEl.textContent = "—";
      noteEl.textContent =
        tunnelKey === "whc"
          ? "比較堅尼地城 vs 中環干諾道中天橋入口"
          : "比較東廊西面（較塞段）vs 西灣河入口";
      return null;
    }

    valid.sort((a, b) => a.res.durationSec - b.res.durationSec);
    const faster = valid[0];
    const slower = valid[1];
    const diffMin = Math.round((slower.res.durationSec - faster.res.durationSec) / 60);

    if (diffMin <= 0) {
      winnerEl.textContent = "兩邊入口時間相若";
      diffBadgeEl.textContent = "相差 <1 分鐘";
    } else {
      winnerEl.textContent = `推薦：${faster.route.title}`;
      diffBadgeEl.textContent = `快 ${diffMin} 分鐘`;
    }

    noteEl.textContent = `${faster.route.title} ${formatMinutes(
      faster.res.durationSec
    )} 分鐘 vs ${slower.route.title} ${formatMinutes(slower.res.durationSec)} 分鐘`;

    return faster.route.id;
  }

  function createRouteCard(route, isRecommended) {
    const res = state.routeResults[route.id];
    const card = document.createElement("article");
    card.className = "route-card";
    if (isRecommended) card.classList.add("is-recommended");
    if (state.selectedRouteId === route.id) card.classList.add("is-selected");
    card.dataset.routeId = route.id;

    let statusInfo = {
      label: "查詢中",
      pillClass: "status-unknown",
      delayClass: "",
      delayText: "—"
    };
    let durationHtml = `--<span class="duration-unit">分鐘</span>`;
    let metaText = `${route.originLabel} → ${route.destinationLabel}`;

    if (res?.error) {
      statusInfo = {
        label: "讀取失敗",
        pillClass: "status-heavy",
        delayClass: "delay-bad",
        delayText: res.error
      };
    } else if (res && Number.isFinite(res.durationSec)) {
      statusInfo = classifyTraffic(res.durationSec, res.staticDurationSec);
      durationHtml = `${formatMinutes(res.durationSec)}<span class="duration-unit">分鐘</span>`;
      const baseMin = formatMinutes(res.staticDurationSec);
      metaText = `無塞車約 ${baseMin} 分鐘 · ${formatKm(res.distanceMeters)}`;
    }

    card.innerHTML = `
      <div class="card-top">
        <div class="card-title-wrap">
          <div class="card-color-bar">
            <span class="route-dot" style="background:${route.color}"></span>
            <span>${route.title}</span>
          </div>
          <div class="card-sub">${route.subtitle}</div>
        </div>
        <span class="status-pill ${statusInfo.pillClass}">${statusInfo.label}</span>
      </div>

      <div class="card-metrics">
        <div class="duration-big">${durationHtml}</div>
        <div class="delay-badge ${statusInfo.delayClass}">${statusInfo.delayText}</div>
      </div>

      <div class="card-meta-row">
        <span>${metaText}</span>
      </div>

      <div class="card-actions">
        <span class="recommend-tag">${isRecommended ? "★ 現時較快入口" : ""}</span>
        <a class="nav-link" href="${buildGoogleMapsNavUrl(
          route
        )}" target="_blank" rel="noopener noreferrer">Google Maps 導航 ↗</a>
      </div>
    `;

    card.addEventListener("click", (event) => {
      if (event.target.closest("a")) return;
      selectRouteOnMap(route.id);
    });

    return card;
  }

  function renderDashboard() {
    const routes = getRoutes();
    const whcRoutes = routes.filter((r) => r.tunnel === "whc");
    const ehcRoutes = routes.filter((r) => r.tunnel === "ehc");

    const whcWinnerId = renderTunnelSummary(
      "whc",
      whcRoutes,
      el.whcWinnerText,
      el.whcDiffBadge,
      el.whcWinnerNote
    );
    const ehcWinnerId = renderTunnelSummary(
      "ehc",
      ehcRoutes,
      el.ehcWinnerText,
      el.ehcDiffBadge,
      el.ehcWinnerNote
    );

    el.whcCardsContainer.innerHTML = "";
    for (const r of whcRoutes) {
      el.whcCardsContainer.appendChild(createRouteCard(r, r.id === whcWinnerId));
    }

    el.ehcCardsContainer.innerHTML = "";
    for (const r of ehcRoutes) {
      el.ehcCardsContainer.appendChild(createRouteCard(r, r.id === ehcWinnerId));
    }

    if (state.lastUpdatedAt) {
      const hkt = window.HKTunnelConfig.getHongKongNowParts(state.lastUpdatedAt);
      el.lastUpdatedText.textContent = `最後更新 ${hkt.hhmmss} (HKT)`;
    }

    updateModeIndicator();
    renderMapOverlays();
  }

  // Google Maps 動態載入
  function loadGoogleMapsScript(apiKey) {
    return new Promise((resolve, reject) => {
      if (window.google?.maps?.importLibrary) {
        resolve(window.google.maps);
        return;
      }

      const existing = document.querySelector("script[data-hk-gmaps='1']");
      if (existing) {
        existing.remove();
      }

      window.__hkTunnelMapsReady = () => resolve(window.google.maps);
      window.gm_authFailure = () => reject(new Error("GOOGLE_MAPS_AUTH_FAILED"));

      const script = document.createElement("script");
      script.dataset.hkGmaps = "1";
      script.src =
        "https://maps.googleapis.com/maps/api/js?key=" +
        encodeURIComponent(apiKey) +
        "&v=weekly&language=zh-HK&region=HK&loading=async&callback=__hkTunnelMapsReady";
      script.async = true;
      script.onerror = () => reject(new Error("GOOGLE_MAPS_SCRIPT_LOAD_FAILED"));
      document.head.appendChild(script);
    });
  }

  async function ensureMapInitialized() {
    const apiKey = state.settings.apiKey.trim();
    if (!apiKey) {
      el.mapPlaceholder.classList.remove("hidden");
      return false;
    }

    if (state.mapsReady && state.map) {
      el.mapPlaceholder.classList.add("hidden");
      return true;
    }

    await loadGoogleMapsScript(apiKey);
    const { Map, TrafficLayer } = await google.maps.importLibrary("maps");
    const focus = window.HKTunnelConfig.MAP_FOCUS_BOUNDS[state.activeFocus];

    state.map = new Map(el.mapCanvas, {
      center: focus.center,
      zoom: focus.zoom,
      styles: window.HKTunnelConfig.NIGHT_MAP_STYLES,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
      gestureHandling: "greedy"
    });

    state.trafficLayer = new TrafficLayer();
    state.trafficLayer.setMap(state.map);
    state.mapsReady = true;
    el.mapPlaceholder.classList.add("hidden");
    return true;
  }

  function clearMapOverlays() {
    for (const id of Object.keys(state.polylines)) {
      state.polylines[id].setMap(null);
    }
    state.polylines = {};
    for (const m of state.markers) {
      m.setMap(null);
    }
    state.markers = [];
  }

  function renderMapOverlays() {
    if (!state.mapsReady || !state.map || !window.google?.maps) return;
    clearMapOverlays();

    const routes = getRoutes();

    // 起點標記
    for (const r of routes) {
      const marker = new google.maps.Marker({
        position: r.origin,
        map: state.map,
        title: `${r.tunnel === "whc" ? "西隧" : "東隧"}：${r.title}`,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: state.selectedRouteId === r.id ? 8 : 6,
          fillColor: r.color,
          fillOpacity: 1,
          strokeColor: "#080c14",
          strokeWeight: 2
        }
      });
      marker.addListener("click", () => selectRouteOnMap(r.id));
      state.markers.push(marker);
    }

    if (!state.showPolylines) return;

    for (const r of routes) {
      const res = state.routeResults[r.id];
      if (!res || !Array.isArray(res.path) || res.path.length < 2) continue;
      const isSelected = state.selectedRouteId === r.id;

      const poly = new google.maps.Polyline({
        path: res.path,
        map: state.map,
        strokeColor: r.color,
        strokeOpacity: isSelected ? 0.92 : 0.48,
        strokeWeight: isSelected ? 7 : 4,
        zIndex: isSelected ? 20 : 10
      });
      poly.addListener("click", () => selectRouteOnMap(r.id));
      state.polylines[r.id] = poly;
    }
  }

  function focusMap(focusKey) {
    state.activeFocus = focusKey;
    state.selectedRouteId = null;
    document.querySelectorAll(".chip-btn[data-focus]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.focus === focusKey);
    });

    if (state.mapsReady && state.map) {
      const preset = window.HKTunnelConfig.MAP_FOCUS_BOUNDS[focusKey];
      if (preset) {
        state.map.panTo(preset.center);
        state.map.setZoom(preset.zoom);
      }
      renderMapOverlays();
    }
    renderDashboard();
  }

  function selectRouteOnMap(routeId) {
    state.selectedRouteId = state.selectedRouteId === routeId ? null : routeId;
    renderDashboard();

    if (!state.mapsReady || !state.map || !state.selectedRouteId) return;
    const res = state.routeResults[routeId];
    if (res && Array.isArray(res.path) && res.path.length >= 2) {
      const bounds = new google.maps.LatLngBounds();
      for (const pt of res.path) bounds.extend(pt);
      state.map.fitBounds(bounds, { top: 40, right: 40, bottom: 40, left: 40 });
    }
  }

  async function fetchViaRoutesLibrary(route) {
    const { Route } = await google.maps.importLibrary("routes");
    const request = {
      origin: route.origin,
      destination: route.destination,
      intermediates: route.intermediates,
      travelMode: "DRIVING",
      routingPreference: "TRAFFIC_AWARE_OPTIMAL",
      fields: ["durationMillis", "staticDurationMillis", "distanceMeters", "path"]
    };

    const response = await Route.computeRoutes(request);
    const first = response?.routes?.[0];
    if (!first) {
      throw new Error("NO_ROUTE_FOUND");
    }

    const durationSec = Math.round((first.durationMillis || 0) / 1000);
    const staticDurationSec = Math.round(
      (first.staticDurationMillis || first.durationMillis || 0) / 1000
    );

    return {
      durationSec,
      staticDurationSec,
      distanceMeters: first.distanceMeters || 0,
      path: Array.isArray(first.path) ? first.path : [],
      source: "routes_api",
      error: null
    };
  }

  async function fetchViaDirectionsFallback(route) {
    const directionsService = new google.maps.DirectionsService();
    const request = {
      origin: route.origin,
      destination: route.destination,
      waypoints: (route.intermediates || []).map((item) => ({
        location: item.location,
        stopover: false
      })),
      travelMode: google.maps.TravelMode.DRIVING,
      drivingOptions: {
        departureTime: new Date(Date.now() + 2000),
        trafficModel: google.maps.TrafficModel.BEST_GUESS
      }
    };

    const response = await directionsService.route(request);
    const firstRoute = response?.routes?.[0];
    const leg = firstRoute?.legs?.[0];
    if (!leg) {
      throw new Error("NO_DIRECTIONS_LEG");
    }

    const durationSec = leg.duration_in_traffic?.value ?? leg.duration?.value ?? 0;
    const staticDurationSec = leg.duration?.value ?? durationSec;

    return {
      durationSec,
      staticDurationSec,
      distanceMeters: leg.distance?.value ?? 0,
      path: Array.isArray(firstRoute.overview_path) ? firstRoute.overview_path : [],
      source: "directions_legacy",
      error: null
    };
  }

  async function fetchSingleRouteTraffic(route) {
    try {
      return await fetchViaRoutesLibrary(route);
    } catch (primaryErr) {
      try {
        return await fetchViaDirectionsFallback(route);
      } catch (fallbackErr) {
        const msg = String(primaryErr?.message || fallbackErr?.message || "查詢失敗");
        return {
          durationSec: null,
          staticDurationSec: null,
          distanceMeters: null,
          path: [],
          source: "error",
          error: msg.slice(0, 48)
        };
      }
    }
  }

  async function refreshTraffic(reason = "manual") {
    if (state.isLoading) return;
    const apiKey = state.settings.apiKey.trim();

    if (!apiKey) {
      populateDemoData();
      showBanner(
        "現為示範模式（Sample Data）。請設定你的 Google Maps API Key 以讀取實時港島 4 入口行車時間與路況地圖。",
        false,
        true
      );
      scheduleNextAutoRefresh();
      return;
    }

    setLoading(true);
    hideBanner();

    try {
      await ensureMapInitialized();

      // 重新掛載 TrafficLayer 以刷新 Google 實時交通圖塊
      if (state.trafficLayer && state.map) {
        state.trafficLayer.setMap(null);
        state.trafficLayer.setMap(state.map);
      }

      const routes = getRoutes();
      const entries = await Promise.all(
        routes.map(async (route) => [route.id, await fetchSingleRouteTraffic(route)])
      );

      for (const [id, result] of entries) {
        state.routeResults[id] = result;
      }

      const errorEntries = entries.filter(([, res]) => Boolean(res.error));
      if (errorEntries.length === entries.length) {
        showBanner(
          "未能讀取 Google 路線數據：請確認 Google Cloud Console 已啟用「Maps JavaScript API」及「Routes API」，並已開啟帳單／放寬網址限制。",
          true,
          true
        );
      } else if (errorEntries.length > 0) {
        showBanner(
          `部分路線讀取失敗（${errorEntries.length}/${entries.length}），請檢查 API 配額或網絡連線。`,
          true,
          false
        );
      }

      state.lastUpdatedAt = new Date();
      renderDashboard();
    } catch (err) {
      const code = String(err?.message || err);
      if (code === "GOOGLE_MAPS_AUTH_FAILED") {
        showBanner(
          "Google Maps API Key 驗證失敗，請檢查 Key 是否正確、有否啟用帳單或被 HTTP Referrer 限制阻擋。",
          true,
          true
        );
      } else {
        showBanner(`載入 Google Maps 時發生錯誤（${code}）。`, true, true);
      }
      renderDashboard();
    } finally {
      setLoading(false);
      if (reason !== "init_no_schedule") {
        scheduleNextAutoRefresh();
      }
    }
  }

  function scheduleNextAutoRefresh() {
    const intervalMs = Math.max(1, Number(state.settings.intervalMinutes) || 20) * 60 * 1000;
    state.nextAutoRefreshAt = Date.now() + intervalMs;
  }

  function updateScheduleTicker() {
    const hkt = window.HKTunnelConfig.getHongKongNowParts(new Date());
    const s = state.settings;
    const inWindow = window.HKTunnelConfig.isWithinScheduleWindow(s, hkt);

    if (s.scheduleMode === "manual_only") {
      el.scheduleStatusText.textContent = `香港時間 ${hkt.hhmmss} · 只限手動更新（按「立即更新」查詢）`;
      return;
    }

    if (!inWindow) {
      el.scheduleStatusText.textContent = `香港時間 ${hkt.hhmmss} · 夜間待機中（自動更新於 ${s.windowStart}–${s.windowEnd} 啟動，現可隨時手動更新）`;
      return;
    }

    if (!state.nextAutoRefreshAt) {
      scheduleNextAutoRefresh();
    }

    const remainingMs = state.nextAutoRefreshAt - Date.now();
    if (remainingMs <= 0) {
      scheduleNextAutoRefresh();
      if (s.apiKey.trim() && !state.isLoading) {
        refreshTraffic("auto_schedule");
      }
      return;
    }

    const totalSec = Math.ceil(remainingMs / 1000);
    const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const ss = String(totalSec % 60).padStart(2, "0");
    const windowDesc =
      s.scheduleMode === "always"
        ? `全天每 ${s.intervalMinutes} 分鐘自動更新`
        : `${s.windowStart}–${s.windowEnd} 每 ${s.intervalMinutes} 分鐘自動更新`;

    el.scheduleStatusText.textContent = `香港時間 ${hkt.hhmmss} · ${windowDesc} · 下次 ${mm}:${ss}`;
  }

  // 設定彈窗控制
  function syncWindowInputsVisibility() {
    const isWindowMode = el.scheduleModeSelect.value === "evening_window";
    el.windowHoursRow.classList.toggle("hidden", !isWindowMode);
  }

  function openSettingsModal() {
    const s = state.settings;
    el.apiKeyInput.value = s.apiKey;
    el.apiKeyInput.type = "password";
    el.toggleKeyVisibilityBtn.textContent = "顯示";
    el.ehcWestPresetSelect.value = s.ehcWestPreset;
    el.scheduleModeSelect.value = s.scheduleMode;
    el.intervalMinutesSelect.value = String(s.intervalMinutes);
    el.windowStartInput.value = s.windowStart;
    el.windowEndInput.value = s.windowEnd;
    syncWindowInputsVisibility();
    el.settingsModal.showModal();
  }

  function closeSettingsModal() {
    if (el.settingsModal.open) el.settingsModal.close();
  }

  function bindEvents() {
    el.refreshBtn.addEventListener("click", () => refreshTraffic("manual"));
    el.settingsBtn.addEventListener("click", openSettingsModal);
    el.openSettingsFromMapBtn.addEventListener("click", openSettingsModal);
    el.closeSettingsBtn.addEventListener("click", closeSettingsModal);
    el.cancelSettingsBtn.addEventListener("click", closeSettingsModal);

    el.toggleKeyVisibilityBtn.addEventListener("click", () => {
      const showing = el.apiKeyInput.type === "text";
      el.apiKeyInput.type = showing ? "password" : "text";
      el.toggleKeyVisibilityBtn.textContent = showing ? "顯示" : "隱藏";
    });

    el.copyBookmarkUrlBtn.addEventListener("click", async () => {
      const key = el.apiKeyInput.value.trim() || state.settings.apiKey.trim();
      if (!key) {
        el.copyBookmarkStatus.textContent = "請先貼上 API Key";
        return;
      }
      const url = `${window.location.origin}${window.location.pathname}#key=${encodeURIComponent(key)}`;
      try {
        await navigator.clipboard.writeText(url);
        el.copyBookmarkStatus.textContent = "已複製！可直接貼上並加入書籤";
      } catch (_) {
        window.prompt("請手動複製此專用網址並加入書籤：", url);
      }
    });

    el.scheduleModeSelect.addEventListener("change", syncWindowInputsVisibility);

    el.clearKeyBtn.addEventListener("click", () => {
      saveSettings({ ...state.settings, apiKey: "" });
      closeSettingsModal();
      window.location.reload();
    });

    el.settingsForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const prevKey = state.settings.apiKey.trim();
      const nextKey = el.apiKeyInput.value.trim();

      saveSettings({
        apiKey: nextKey,
        ehcWestPreset: el.ehcWestPresetSelect.value,
        scheduleMode: el.scheduleModeSelect.value,
        intervalMinutes: Number(el.intervalMinutesSelect.value) || 20,
        windowStart: el.windowStartInput.value || "17:00",
        windowEnd: el.windowEndInput.value || "21:00"
      });

      closeSettingsModal();

      // 若 API Key 有更換（或由舊 Key 切換），重新載入頁面以確保 Maps SDK 用新 Key 初始化
      if (prevKey && prevKey !== nextKey) {
        window.location.reload();
        return;
      }

      scheduleNextAutoRefresh();
      refreshTraffic("settings_saved");
    });

    // 手機分頁切換
    document.querySelectorAll(".mobile-tab[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const view = btn.dataset.view;
        el.dashboardGrid.dataset.mobileView = view;
        document.querySelectorAll(".mobile-tab[data-view]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        if (state.mapsReady && state.map && view !== "cards") {
          google.maps.event.trigger(state.map, "resize");
        }
      });
    });

    // 地圖聚焦按鈕
    document.querySelectorAll("[data-focus]").forEach((btn) => {
      btn.addEventListener("click", () => {
        focusMap(btn.dataset.focus);
      });
    });

    el.toggleRoutesCheckbox.addEventListener("change", () => {
      state.showPolylines = el.toggleRoutesCheckbox.checked;
      renderMapOverlays();
    });
  }

  function init() {
    bindEvents();
    updateModeIndicator();
    scheduleNextAutoRefresh();
    updateScheduleTicker();
    setInterval(updateScheduleTicker, 1000);
    refreshTraffic("init");
  }

  init();
})();
