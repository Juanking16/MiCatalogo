(() => {
  "use strict";

  const ua = navigator.userAgent || "";
  const screenWidth = Math.max(window.screen?.width || 0, window.innerWidth || 0);
  const screenHeight = Math.max(window.screen?.height || 0, window.innerHeight || 0);
  const maxDimension = Math.max(screenWidth, screenHeight);
  const isAndroid = /Android/i.test(ua);
  const isTV = /Android TV|GoogleTV|Google TV|SMART-TV|SmartTV|HbbTV|BRAVIA|AFT[A-Z0-9]*/i.test(ua);
  const isMobile = !isTV && (/Mobile|iPhone|iPod/i.test(ua) || (isAndroid && maxDimension < 900) || maxDimension < 720);
  const isTablet = !isTV && !isMobile && (/iPad|Tablet/i.test(ua) || (isAndroid && !/Mobile/i.test(ua)));

  function getDeviceMode() {
    if (isTV) return "tv";
    if (isMobile) return "mobile";
    if (isTablet) return "tablet";
    return "desktop";
  }

  function getPerformanceTier() {
    const memory = Number(navigator.deviceMemory || 0);
    const cores = Number(navigator.hardwareConcurrency || 0);
    if ((memory > 0 && memory <= 2) || (cores > 0 && cores <= 4)) return "low";
    if (memory >= 8 && cores >= 8) return "high";
    return "balanced";
  }

  function getNetworkProfile() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return {
      effectiveType: connection?.effectiveType || "unknown",
      saveData: Boolean(connection?.saveData),
      downlinkMbps: Number(connection?.downlink || 0)
    };
  }

  function getSnapshot() {
    const mode = getDeviceMode();
    return {
      mode,
      performance: getPerformanceTier(),
      network: getNetworkProfile(),
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        pixelRatio: window.devicePixelRatio || 1
      },
      display: {
        width: window.screen?.width || window.innerWidth,
        height: window.screen?.height || window.innerHeight
      },
      capabilities: {
        touch: navigator.maxTouchPoints > 0,
        online: navigator.onLine,
        android: isAndroid,
        native: Boolean(window.Capacitor?.isNativePlatform?.())
      },
      qualityMode: "auto"
    };
  }

  function apply() {
    const snapshot = getSnapshot();
    document.documentElement.dataset.deviceMode = snapshot.mode;
    document.documentElement.dataset.performanceTier = snapshot.performance;

    const label = document.getElementById("device-mode");
    if (label) {
      const names = {
        mobile: "MÓVIL",
        tablet: "TABLET",
        tv: "TV",
        desktop: "ESCRITORIO"
      };
      label.textContent = names[snapshot.mode];
      label.setAttribute("aria-label", `Dispositivo detectado: ${names[snapshot.mode]}`);
    }

    window.dispatchEvent(new CustomEvent("micatalogo:devicechange", {
      detail: snapshot
    }));
  }

  window.MiCatalogoAdaptive = Object.freeze({
    getSnapshot,
    refresh: apply
  });

  apply();
  window.addEventListener("resize", apply, { passive: true });
  window.addEventListener("orientationchange", apply, { passive: true });

  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  connection?.addEventListener?.("change", apply);
})();
