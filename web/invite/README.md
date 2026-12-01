# Página de invitaciones

Sitio estático en Cloudflare Workers: **https://clear-accounts-invite.arimik.workers.dev**
(Worker `clear-accounts-invite`, solo archivos estáticos: no hay código ni compilación).

- `/j/<token>` → `join.html`: en Android abre la app con un *intent*
  (`clearaccounts://join/<token>`); si no está instalada, lleva a la descarga del APK.
- No guarda datos. `noindex` y `no-referrer` para que el token no se indexe ni se filtre.
- Todo lo publicable está en `public/`; la configuración, en `wrangler.jsonc`.

## Publicar

```bash
cd web/invite
npx wrangler deploy
```

## APK

Cloudflare acepta archivos de 25 MiB como máximo y el APK pesa unos 100 MB, así que no se
sirve desde el sitio. **`/clear-accounts.apk` redirige a la última release de GitHub**:

    https://github.com/arielmik/clear-accounts/releases/latest/download/clear-accounts.apk

El link es fijo y no vence (los de EAS vencen a los 14 días). Al compilar un APK nuevo, creá
una release en GitHub (tag `vX.Y.Z`, marcada como *latest*) y adjuntá el archivo con el nombre
exacto `clear-accounts.apk`. No hace falta volver a publicar el sitio.

La URL base de la app está en `apps/mobile/src/lib/invite.ts`.
