// /clear-accounts.apk redirige a la última release de GitHub (ver _redirects y README).
var DOWNLOAD_URL = location.origin + "/clear-accounts.apk";
var PACKAGE = "app.clearaccounts";
var SCHEME = "clearaccounts";

var match = location.pathname.match(/\/j\/([A-Za-z0-9_-]{8,})\/?$/) ||
            (location.search.match(/[?&]t=([A-Za-z0-9_-]{8,})/));
var token = match && match[1];
var ua = navigator.userAgent || "";
var isAndroid = /Android/i.test(ua);
var isMobile = isAndroid || /iPhone|iPad|iPod/i.test(ua);

document.getElementById("download").href = DOWNLOAD_URL;

if (!token) {
  document.getElementById("mobile").classList.add("hidden");
  document.getElementById("invalid").classList.remove("hidden");
} else if (!isMobile) {
  document.getElementById("mobile").classList.add("hidden");
  document.getElementById("desktop").classList.remove("hidden");
} else {
  // En Android, un "intent" abre la app si está instalada y, si no, va a la descarga.
  var appUrl = isAndroid
    ? "intent://join/" + token + "#Intent;scheme=" + SCHEME + ";package=" + PACKAGE +
      ";S.browser_fallback_url=" + encodeURIComponent(DOWNLOAD_URL) + ";end"
    : SCHEME + "://join/" + token;
  var open = document.getElementById("open");
  open.href = appUrl;
  // Intento automático (algunos navegadores lo bloquean sin un toque; queda el botón).
  setTimeout(function () { location.href = appUrl; }, 300);
}
