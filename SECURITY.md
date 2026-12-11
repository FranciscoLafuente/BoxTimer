# Política de seguridad

## Versiones con soporte

Solo la última versión publicada (rama `main`). La app se actualiza sola al volver a abrirla.

## Cómo informar de una vulnerabilidad

**No abras una incidencia pública.** Usa el aviso privado de GitHub:
_Security → Report a vulnerability_ en la página del repositorio
(<https://docs.github.com/es/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability>).

Incluye, si puedes: pasos para reproducirlo, navegador/dispositivo y el impacto que crees que tiene.
Intentaremos responder en unos días; es un proyecto mantenido en tiempo libre.

## Alcance

La app no tiene servidor, cuentas ni datos personales. Son relevantes, por ejemplo:

- Ejecución de código o inyección de HTML/JS a través de un enlace compartido o de datos locales.
- Evasión de la CSP o de la validación de entradas.
- Dependencias vulnerables o cadena de suministro (workflows de CI).

Fuera de alcance: ataques que requieren control total del dispositivo del usuario, o la
imposibilidad de mantener sonido con la pantalla bloqueada (limitación de las PWA, ver ADR 0001).

## Modelo de seguridad

Consulta [docs/SEGURIDAD.md](docs/SEGURIDAD.md) (mapa OWASP ASVS, amenazas y pendientes conocidos).
