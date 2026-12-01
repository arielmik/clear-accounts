// Solo corre cuando ningún archivo de public/ coincide con la URL.
// /j/<token> y /join/<token> muestran join.html sin cambiar la URL: la página lee el token de ahí.
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (/^\/(j|join)\/[^/]+\/?$/.test(url.pathname)) {
      url.pathname = '/join';
      return env.ASSETS.fetch(new Request(url, request));
    }
    return env.ASSETS.fetch(request);
  },
};
