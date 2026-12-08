from types import SimpleNamespace
from unittest.mock import Mock

from jupyter_server.auth.identity import IdentityProvider
from tornado.httpserver import HTTPServer
from tornado.simple_httpclient import SimpleAsyncHTTPClient
from tornado.netutil import bind_sockets
from tornado.testing import AsyncHTTPTestCase
from tornado.web import Application, RequestHandler

from fornax_labextension.proxy import ProxyHandler, register_proxy_handlers


class FakeUpstreamHandler(RequestHandler):
    def get(self, path=""):
        if path == "query":
            self.write(self.request.query)
        elif path == "headers":
            self.set_header("Content-Security-Policy", "default-src 'none'")
            self.set_header("Content-Security-Policy-Report-Only", "report")
            self.set_header("X-Frame-Options", "DENY")
            self.set_header("X-Custom-Header", "preserved")
            self.write("headers")
        elif path == "html":
            self.set_header("Content-Type", "text/html")
            self.write('<link rel="stylesheet" href="/Tools/webspec-js/style.css">')
        elif path == "binary":
            self.set_header("Content-Type", "image/png")
            self.write(b"\x89PNG/Tools/webspec-js/image.png")
        elif path == "missing":
            self.set_status(404)
            self.write("not found")
        else:
            self.write("Hello World")


class ProxyHandlerTest(AsyncHTTPTestCase):
    def setUp(self):
        self.upstream_server = None
        super().setUp()

    def get_app(self):
        upstream_app = Application([(r"/(.*)", FakeUpstreamHandler)])
        sockets = bind_sockets(0, address="127.0.0.1")
        self.upstream_server = HTTPServer(upstream_app)
        self.upstream_server.add_sockets(sockets)
        upstream_port = sockets[0].getsockname()[1]
        upstream_base = f"http://127.0.0.1:{upstream_port}/"

        return Application(
            [
                (
                    r"/proxy/(.*)",
                    ProxyHandler,
                    {
                        "target_base": upstream_base,
                        "rewrites": [(b"/Tools/webspec-js/", None)],
                    },
                ),
                (
                    r"/bad/(.*)",
                    ProxyHandler,
                    {"target_base": "http://127.0.0.1:1/"},
                ),
            ],
            fornax_proxy_client=SimpleAsyncHTTPClient(),
            cookie_secret="test-secret",
            identity_provider=IdentityProvider(),
            allow_unauthenticated_access=True,
        )

    def tearDown(self):
        if self.upstream_server is not None:
            self.upstream_server.stop()
            self.io_loop.run_sync(self.upstream_server.close_all_connections)
        super().tearDown()

    def test_proxy_forwards_request(self):
        response = self.fetch("/proxy/")

        self.assertEqual(response.code, 200)
        self.assertEqual(response.body, b"Hello World")

    def test_proxy_preserves_query_string(self):
        response = self.fetch("/proxy/query?foo=bar&baz=1")

        self.assertEqual(response.code, 200)
        self.assertEqual(response.body, b"foo=bar&baz=1")

    def test_proxy_strips_csp_headers(self):
        response = self.fetch("/proxy/headers")

        self.assertEqual(response.code, 200)
        # The upstream CSP value must not survive; JupyterHandler may add its
        # own default CSP, so we check value rather than key presence.
        csp_values = [
            v for k, v in response.headers.get_all() if k == "Content-Security-Policy"
        ]
        for v in csp_values:
            self.assertNotIn("default-src", v)
        self.assertNotIn("X-Frame-Options", response.headers)
        self.assertEqual(response.headers["X-Custom-Header"], "preserved")

    def test_proxy_rewrites_paths_in_html(self):
        response = self.fetch("/proxy/html")

        self.assertEqual(response.code, 200)
        self.assertIn(b"/proxy/style.css", response.body)
        self.assertNotIn(b"/Tools/webspec-js/style.css", response.body)

    def test_proxy_does_not_rewrite_binary_content(self):
        response = self.fetch("/proxy/binary")

        self.assertEqual(response.code, 200)
        self.assertEqual(response.body, b"\x89PNG/Tools/webspec-js/image.png")

    def test_proxy_handles_upstream_error(self):
        response = self.fetch("/proxy/missing")

        self.assertEqual(response.code, 404)
        self.assertIn(b"Proxy error:", response.body)

    def test_proxy_handles_connection_error(self):
        response = self.fetch("/bad/")

        self.assertEqual(response.code, 502)


def test_register_proxy_handlers():
    web_app = SimpleNamespace(
        settings={"base_url": "/base/"},
        add_handlers=Mock(),
    )
    logger = Mock()

    register_proxy_handlers(web_app, logger)

    web_app.add_handlers.assert_called_once()
    host_pattern, handlers = web_app.add_handlers.call_args.args
    assert host_pattern == ".*$"
    assert [handler[0] for handler in handlers] == [
        r"/base/fornax-labextension/proxy/webspec/(.*)",
        r"/base/fornax-labextension/proxy/heasarc-ftp/(.*)",
    ]
    assert all(handler[1] is ProxyHandler for handler in handlers)
    assert web_app.settings["fornax_proxy_client"] is not None
    assert handlers[0][2]["rewrites"] == [
        (b"/Tools/webspec-js/", None),
        (b"/FTP/", b"/base/fornax-labextension/proxy/heasarc-ftp/"),
    ]
    web_app.settings["fornax_proxy_client"].close()


def test_initialize_adds_trailing_slash():
    handler = object.__new__(ProxyHandler)

    handler.initialize("https://example.com/app")

    assert handler.target_base == "https://example.com/app/"
