# Copyright 2026, University of Maryland, All Rights Reserved

"""
Reverse proxy handler for embedding external web applications in JupyterLab.

Proxies requests through the Jupyter server so that external sites can be
loaded in iframes without being blocked by their Content-Security-Policy
headers.  Each proxied application is registered under its own route prefix:

    /fornax-labextension/proxy/<app-name>/...

The handler forwards every sub-path (including query strings) to the
configured ``target_base`` URL and returns the response with the original
CSP headers stripped.
"""

import os
from urllib.parse import urljoin

from jupyter_server.base.handlers import JupyterHandler
from tornado.httpclient import HTTPError
from tornado.simple_httpclient import SimpleAsyncHTTPClient

# Headers from the upstream response that we intentionally drop so the
# proxied content can be rendered inside a JupyterLab iframe.
_STRIPPED_HEADERS = frozenset({
    "content-security-policy",
    "content-security-policy-report-only",
    "x-frame-options",
    "content-encoding",   # body is already decoded by tornado
    "transfer-encoding",  # not applicable to our response
    "content-length",     # recalculated by tornado
})


class ProxyHandler(JupyterHandler):
    """Reverse-proxy a single external web application."""

    # Disable XSRF check — this handler only serves GET requests
    # and the iframe may not have the XSRF cookie on first load.
    def check_xsrf_cookie(self):
        return

    def set_default_headers(self) -> None:
        """Override the base class to prevent restrictive CSP headers.

        ``JupyterHandler.set_default_headers`` injects
        ``Content-Security-Policy: frame-ancestors 'none'`` (and similar
        headers) which block the response from being rendered inside an
        iframe.  We skip the base implementation entirely so the proxy
        can serve content that JupyterLab embeds in a tab.
        """

    def initialize(
        self,
        target_base: str,
        rewrites: list[tuple[bytes, bytes | None]] | None = None,
    ) -> None:
        # Ensure the base URL ends with '/' so urljoin behaves correctly
        self.target_base = (target_base if target_base.endswith("/")
                            else target_base + "/")
        # Absolute path prefixes used by the upstream app. A replacement of
        # None resolves to this handler's local proxy prefix at request time.
        self.rewrites = rewrites or []

    async def get(self, proxied_path: str = "") -> None:
        await self._proxy(proxied_path)

    async def _proxy(self, proxied_path: str) -> None:
        target_url = urljoin(self.target_base, proxied_path)

        # Preserve the original query string
        if self.request.query:
            target_url += "?" + self.request.query

        client = self.settings["fornax_proxy_client"]
        try:
            resp = await client.fetch(
                target_url,
                request_timeout=float(
                    os.environ.get("FORNAX_PROXY_TIMEOUT", "300")
                ),
                follow_redirects=True,
                decompress_response=True,
                # Pass through Accept headers so the upstream can
                # content-negotiate
                headers={"Accept": self.request.headers.get("Accept", "*/*")},
            )
        except HTTPError as exc:
            status = exc.code if exc.response else 502
            self.log.error("Proxy error fetching %s: %s", target_url, exc)
            self.set_status(status)
            self.write(f"Proxy error: {exc}")
            return
        except Exception as exc:
            self.log.error("Proxy error fetching %s: %s", target_url, exc)
            self.set_status(502)
            self.write(f"Proxy error: {exc}")
            return

        # Forward status and selected headers.
        # Clear Tornado's default Content-Type so the upstream value is used
        # instead of being appended to "text/html; charset=UTF-8".
        self.set_status(resp.code)
        self.clear_header("Content-Type")
        self.clear_header("Server")
        self.clear_header("Date")
        for name, value in resp.headers.get_all():
            if name.lower() not in _STRIPPED_HEADERS:
                self.add_header(name, value)

        body = resp.body

        # Rewrite absolute asset paths in text responses so they resolve
        # through the proxy
        content_type = resp.headers.get("Content-Type", "")
        if self.rewrites and any(
            t in content_type for t in ("text/html", "text/css", "javascript")
        ):
            proxy_prefix = self._proxy_prefix().encode()
            for old_prefix, new_prefix in self.rewrites:
                body = body.replace(
                    old_prefix,
                    proxy_prefix if new_prefix is None else new_prefix,
                )

        # Ensure no restrictive framing headers survive — the base class,
        # Tornado settings, or z2jh middleware may (re-)inject them.
        for hdr in ("Content-Security-Policy",
                    "Content-Security-Policy-Report-Only",
                    "X-Frame-Options"):
            self.clear_header(hdr)

        self.write(body)
        self.finish()

    def _proxy_prefix(self) -> str:
        """Return the local proxy path prefix for this handler."""
        # Reconstruct from the matched request path and the proxied tail
        # e.g. request "/base/fornax-labextension/proxy/webspec/index.html"
        #      with proxied_path "index.html" ->
        #        "/base/fornax-labextension/proxy/webspec/"
        path = self.request.path
        proxied = self.path_args[0] if self.path_args else ""
        if proxied:
            return path[: path.rfind(proxied)]
        return path.rstrip("/") + "/"


def register_proxy_handlers(web_app, logger) -> None:
    """Register proxy routes for all configured applications.

    Applications are defined in the ``PROXY_APPS`` list below.
    Add new entries to proxy additional external sites.
    """

    base_url = web_app.settings["base_url"]
    ftp_proxy_prefix = f"{base_url}fornax-labextension/proxy/heasarc-ftp/"
    proxy_client = SimpleAsyncHTTPClient(
        force_instance=True,
        max_body_size=2000 * 1024 * 1024,
        max_buffer_size=2000 * 1024 * 1024,
    )
    web_app.settings["fornax_proxy_client"] = proxy_client

    # --- Add proxy targets here ----------------------------------------
    # Each application defines its route, target base URL, and path rewrites.
    # A replacement of None uses that application's local proxy prefix.
    # The route will be:  <base_url>/fornax-labextension/proxy/<name>/...
    PROXY_APPS = [
        {
            "name": "webspec",
            "target": "https://heasarc.gsfc.nasa.gov/Tools/webspec-js/",
            "rewrites": [
                ("/Tools/webspec-js/", None),
                ("/FTP/", ftp_proxy_prefix),
            ],
        },
        {
            "name": "heasarc-ftp",
            "target": "https://heasarc.gsfc.nasa.gov/FTP/",
            "rewrites": [],
        },
    ]
    # -------------------------------------------------------------------

    if not PROXY_APPS:
        return

    handlers = []
    for app in PROXY_APPS:
        route_name = app["name"]
        target_base = app["target"]
        pattern = (
            f"{base_url}fornax-labextension/proxy/{route_name}/(.*)"
        )
        rewrites = [
            (
                old_prefix.encode(),
                new_prefix.encode() if new_prefix is not None else None,
            )
            for old_prefix, new_prefix in app["rewrites"]
        ]
        handlers.append(
            (pattern, ProxyHandler, {
                "target_base": target_base,
                "rewrites": rewrites,
            })
        )
        logger.info(
            f"fornax_labextension: proxy /{route_name}/ -> {target_base}"
        )

    web_app.add_handlers(".*$", handlers)
