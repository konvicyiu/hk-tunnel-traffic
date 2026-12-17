(function (global) {
  "use strict";

  const EHC_WEST_PRESETS = {
    cwb: {
      subtitle: "銅鑼灣維園／東廊東行 → 東隧 → 藍田交匯處",
      originLabel: "維園道／東區走廊西段",
      origin: { lat: 22.2832, lng: 114.1895 },
      demoDurationSec: 18 * 60,
      demoStaticSec: 9 * 60,
      demoDistanceMeters: 7400
    },
    np: {
      subtitle: "北角糖水道／東廊東行 → 東隧 → 藍田交匯處",
      originLabel: "北角糖水道／東區走廊",
      origin: { lat: 22.2926, lng: 114.1984 },
      demoDurationSec: 14 * 60,
      demoStaticSec: 7 * 60,
      demoDistanceMeters: 5900
    }
  };

  function getEntranceRoutes(settings) {
    const ehcPresetKey = settings?.ehcWestPreset === "np" ? "np" : "cwb";
    const ehcPreset = EHC_WEST_PRESETS[ehcPresetKey];

    return [
      {
        id: "whc-kennedy",
        tunnel: "whc",
        title: "堅尼地城方向入口",
        subtitle: "城西道／干諾道西 → 西隧 → 佐敦道出口",
        originLabel: "堅尼地城城西道（卑路乍灣公園）",
        destinationLabel: "西九龍佐敦道／柯士甸出口",
        color: "#38bdf8",
        origin: { lat: 22.2845, lng: 114.1303 },
        intermediates: [{ location: { lat: 22.301, lng: 114.157 }, via: true }],
        destination: { lat: 22.305, lng: 114.1665 },
        demoDurationSec: 9 * 60,
        demoStaticSec: 7 * 60,
        demoDistanceMeters: 5800
      },
      {
        id: "whc-central",
        tunnel: "whc",
        title: "中環干諾道中天橋入口",
        subtitle: "干諾道中／林士街天橋 → 西隧 → 佐敦道出口",
        originLabel: "中環干諾道中（交易廣場對開）",
        destinationLabel: "西九龍佐敦道／柯士甸出口",
        color: "#22d3ee",
        origin: { lat: 22.2839, lng: 114.158 },
        intermediates: [
          { location: { lat: 22.2877, lng: 114.1535 }, via: true },
          { location: { lat: 22.301, lng: 114.157 }, via: true }
        ],
        destination: { lat: 22.305, lng: 114.1665 },
        demoDurationSec: 13 * 60,
        demoStaticSec: 6 * 60,
        demoDistanceMeters: 4900
      },
      {
        id: "ehc-west",
        tunnel: "ehc",
        title: "東廊西面入口（較塞段）",
        subtitle: ehcPreset.subtitle,
        originLabel: ehcPreset.originLabel,
        destinationLabel: "東隧九龍出口（藍田交匯處）",
        color: "#c084fc",
        origin: ehcPreset.origin,
        intermediates: [{ location: { lat: 22.2995, lng: 114.2311 }, via: true }],
        destination: { lat: 22.3068, lng: 114.233 },
        demoDurationSec: ehcPreset.demoDurationSec,
        demoStaticSec: ehcPreset.demoStaticSec,
        demoDistanceMeters: ehcPreset.demoDistanceMeters
      },
      {
        id: "ehc-saiwanho",
        tunnel: "ehc",
        title: "東面西灣河入口",
        subtitle: "太康街／東廊西行 → 東隧 → 藍田交匯處",
        originLabel: "西灣河太康街／太安樓對開",
        destinationLabel: "東隧九龍出口（藍田交匯處）",
        color: "#f472b6",
        origin: { lat: 22.2836, lng: 114.2225 },
        intermediates: [{ location: { lat: 22.2995, lng: 114.2311 }, via: true }],
        destination: { lat: 22.3068, lng: 114.233 },
        demoDurationSec: 8 * 60,
        demoStaticSec: 6 * 60,
        demoDistanceMeters: 4200
      }
    ];
  }

  const MAP_FOCUS_BOUNDS = {
    all: {
      center: { lat: 22.294, lng: 114.182 },
      zoom: 13
    },
    whc: {
      center: { lat: 22.294, lng: 114.149 },
      zoom: 14
    },
    ehc: {
      center: { lat: 22.295, lng: 114.213 },
      zoom: 14
    }
  };

  // 深色夜間護眼地圖樣式，突出 Google 實時紅／黃／綠路況線
  const NIGHT_MAP_STYLES = [
    { elementType: "geometry", stylers: [{ color: "#121926" }] },
    { elementType: "labels.text.stroke", stylers: [{ color: "#0b101b" }] },
    { elementType: "labels.text.fill", stylers: [{ color: "#94a3b8" }] },
    {
      featureType: "administrative.locality",
      elementType: "labels.text.fill",
      stylers: [{ color: "#e2e8f0" }]
    },
    {
      featureType: "poi",
      elementType: "labels",
      stylers: [{ visibility: "off" }]
    },
    {
      featureType: "poi.park",
      elementType: "geometry",
      stylers: [{ color: "#13212a" }]
    },
    {
      featureType: "road",
      elementType: "geometry",
      stylers: [{ color: "#222e42" }]
    },
    {
      featureType: "road",
      elementType: "geometry.stroke",
      stylers: [{ color: "#151d2b" }]
    },
    {
      featureType: "road.highway",
      elementType: "geometry",
      stylers: [{ color: "#2d3d57" }]
    },
    {
      featureType: "road.highway",
      elementType: "labels.text.fill",
      stylers: [{ color: "#cbd5e1" }]
    },
    {
      featureType: "transit",
      stylers: [{ visibility: "off" }]
    },
    {
      featureType: "water",
      elementType: "geometry",
      stylers: [{ color: "#070c16" }]
    },
    {
      featureType: "water",
      elementType: "labels.text.fill",
      stylers: [{ color: "#475569" }]
    }
  ];

  function parseTimeToMinutes(hhmm, fallbackMinutes) {
    if (typeof hhmm !== "string" || !/^\d{2}:\d{2}$/.test(hhmm)) {
      return fallbackMinutes;
    }
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m;
  }

  function getHongKongNowParts(nowDate = new Date()) {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Hong_Kong",
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    const parts = {};
    for (const part of formatter.formatToParts(nowDate)) {
      if (part.type !== "literal") {
        parts[part.type] = Number(part.value);
      }
    }
    // 24:00 guard if browser returns 24 at midnight
    const hour = parts.hour === 24 ? 0 : parts.hour;
    const totalMinutes = hour * 60 + parts.minute;
    return {
      hour,
      minute: parts.minute,
      second: parts.second,
      totalMinutes,
      hhmmss: `${String(hour).padStart(2, "0")}:${String(parts.minute).padStart(
        2,
        "0"
      )}:${String(parts.second).padStart(2, "0")}`
    };
  }

  function isWithinScheduleWindow(settings, hktParts) {
    if (settings.scheduleMode === "always") return true;
    if (settings.scheduleMode === "manual_only") return false;

    const startMin = parseTimeToMinutes(settings.windowStart, 17 * 60);
    const endMin = parseTimeToMinutes(settings.windowEnd, 21 * 60);
    const cur = hktParts.totalMinutes;

    if (startMin <= endMin) {
      return cur >= startMin && cur < endMin;
    }
    // 跨午夜時段支援（例如 22:00 - 02:00）
    return cur >= startMin || cur < endMin;
  }

  global.HKTunnelConfig = {
    EHC_WEST_PRESETS,
    MAP_FOCUS_BOUNDS,
    NIGHT_MAP_STYLES,
    getEntranceRoutes,
    parseTimeToMinutes,
    getHongKongNowParts,
    isWithinScheduleWindow
  };
})(window);
