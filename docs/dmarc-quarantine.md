# DMARC: paso a `p=quarantine` (preparado, sin aplicar)

Fecha de referencia: **13/12/2026**. Estado: **pendiente de ejecutar el 27/12/2026**.

## Por qué

El informe DMARC agregado de Google del **12/12/2026** (día del Lote 3 de Brevo)
dio **177 mensajes, 177 autenticados, 0 fallos**:

- 173 desde IPs de Brevo (`77.32.148.111`), DKIM `brevo1` alineado y correcto.
- 2 reenvíos (Gmail y MesVilaweb) que pasan por DKIM del remitente original o por ARC.
- Los `spf=fail` del XML son **desalineación**, no SPF roto: Brevo usa su propio
  Return-Path (`kg.d.sender-sib.com`). DKIM alineado cubre DMARC de sobra.

Con `p=none` el dominio solo observa: cualquiera puede suplantar
`alliberamelcercle.digital` y los receptores no lo bloquean. Endurecer a
`p=quarantine` protege la marca sin riesgo, porque todo el correo legítimo
está firmado con DKIM.

## Qué se cambia

Un único registro en **Nominalia** (DNS del dominio: `dns1/dns2.nominalia.com`):

- Panel: *Dominios* → `alliberamelcercle.digital` → **DNS / Zona DNS**
- Registro: `TXT` con nombre `_dmarc` (nombre completo `_dmarc.alliberamelcercle.digital`)
- TTL: 3600
- **Antes** (actual):

```
v=DMARC1; p=none; rua=mailto:joancarlesdisseny@hotmail.com; adkim=r; aspf=r
```

- **Después**:

```
v=DMARC1; p=quarantine; sp=quarantine; pct=100; rua=mailto:joancarlesdisseny@hotmail.com; adkim=r; aspf=r
```

- **Vuelta atrás** (si algo se tuerce):

```
v=DMARC1; p=none; rua=mailto:joancarlesdisseny@hotmail.com; adkim=r; aspf=r
```

No tocar nada más: ni el SPF (`v=spf1 include:spf.webapps.net ~all`), ni los DKIM
(`brevo1`, `brevo2`), ni el MX (`mail.nominalia.com`), ni el `brevo-code`.

## Cuándo

**27/12/2026**, siempre que se cumplan las dos condiciones:

1. El **Lote 3b (Y–Z)** de Brevo ya se ha enviado y han llegado al menos **2 informes
   diarios limpios** a `joancarlesdisseny@hotmail.com` (0 fallos DMARC).
2. `npm run dmarc` sigue sin fallos (DKIM `brevo1`/`brevo2` presentes).

Si se aplaza el Lote 3b, se aplaza también el cambio: primero se envía con
`p=none` (para ver el informe de ese lote sin riesgo) y se endurece después.

## Cómo se verifica

```powershell
cd "C:\Users\joanc\Desktop\VI EL CERCLE\WEB EL CERCLE"
npm run dmarc                        # informe legible
npm run dmarc -- --expect=quarantine # sale con código 1 mientras siga en p=none
```

El script consulta DNS por DoH (1.1.1.1), sin claves ni buzón. Si `--expect=quarantine`
sale en 0, el registro nuevo ya está propagado.

Comprobación externa opcional: <https://toolbox.googleapps.com/apps/checkmx/>
(verás el DMARC publicado) o `nslookup -type=txt _dmarc.alliberamelcercle.digital 1.1.1.1`.

La propagación en Nominalia suele ser de minutos; el TTL de 3600 puede retrasar
la vista hasta 1 hora en resolvers con caché.

## Señales de alarma y vuelta atrás

Volver a `p=none` solo si aparece **correo legítimo bloqueado o en spam** y el
informe DMARC de ese día muestra `dkim=fail` desde un emisor real (no un reenvío).
Los reenvíos no cuentan: llegan con `arc=pass` y se aceptan.

Casos ya conocidos y normales en los informes:

- `spf=fail` con `dkim=pass` → Brevo. Correcto.
- `dkim=fail` + `arc=pass` desde una IP de Google → reenvío de un suscriptor. Correcto.

## Siguiente nivel (no ahora)

`p=reject` cuando haya varias semanas de informes limpios con `p=quarantine`.
Antes de ese paso, confirmar que nadie envía correo del dominio desde el webmail
de Nominalia sin DKIM.
