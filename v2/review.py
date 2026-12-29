"""Loopback-only V2 review. Render shared fragments without changing V1 files."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from subprocess import check_output, SubprocessError
from threading import Lock
from io import BytesIO
from time import monotonic
from datetime import date
import json
import re

V2 = Path(__file__).resolve().parent
ROOT = V2.parent
lock = Lock()
last_read = 0
cached = None


def counter():
    global cached, last_read
    with lock:
        if not last_read or monotonic() - last_read >= 300:
            last_read = monotonic()
            try:
                raw = check_output(['/usr/bin/curl', '-q', '-fs', '--max-time', '4',
                                    'https://downloads.desktoppet.app/'], timeout=5)
                count = json.loads(raw)['count']
                if type(count) is int and count > 0:
                    cached = json.dumps({'count': count}).encode()
            except (SubprocessError, OSError, ValueError, KeyError, TypeError):
                pass
        return cached


def fragment(html, tag):
    return html.split('<' + tag, 1)[1].split('</' + tag.split()[0] + '>', 1)[0]


def history():
    # Keep release notes and links tied to the original archive. Exclude its speculative roadmap.
    archive = (ROOT / 'versions.html').read_text()
    archive = archive[archive.index('<section class="version-history">'):archive.index('<!-- Future Versions Placeholder -->')]
    archive = archive.replace('fab fa-apple', 'apple').replace('fab fa-windows', 'windows')
    archive = re.sub('<i class="fas [^"]+"></i>', '', archive)
    archive = re.sub(r'<strong>Note:</strong> This app is not digitally signed.*?first launch[.]',
                     'The initial release was unsigned.', archive, flags=re.S)
    return archive + '</div></div></section>'


AI_RETURNS = {
    'ai/success': ('Check your subscription', 'Returning from checkout doesn’t confirm that your subscription is active. Verification may take a moment.'),
    'ai/cancel': ('Checkout closed', 'Check your subscription status before starting checkout again.'),
    'ai/account': ('Back from billing', 'Review your subscription status in the app to confirm any billing changes.'),
}
CHECKOUT = ('checkout/cancel.html', 'checkout/success.html')
RETURN_PAGES = {*CHECKOUT, *AI_RETURNS, 'auth/success'}


def document(path):
    home = (V2 / 'index.html').read_text()
    header = '<nav' + fragment(home, 'nav') + '</nav>'
    header = header.replace('href="#', 'href="/v2/#').replace('src="paw.png"', 'src="/v2/paw.png"')
    footer = '<footer' + fragment(home, 'footer') + '</footer>'
    footer = footer.replace('id="current-year"></span>', f'id="current-year">{date.today().year}</span>')
    checkout = path in RETURN_PAGES
    if checkout:
        template = path if path in CHECKOUT else (
            'checkout/cancel.html' if path == 'ai/cancel' else 'checkout/success.html')
        original = (ROOT / template).read_text()
        head = original.split('<link rel="icon"')[0]
        header = re.sub('<button.*?</button>', '', header)
        body = '<main' + fragment(original, 'main') + '</main>'
        body = body.replace('class="hero"', '')
        if path == 'auth/success':
            # Informational only. The desktop app owns sign-in and its callback.
            head = re.sub('<title>.*?</title>', '<title>Return to Desktop Pet | Sign-in</title>', head)
            header = header.replace('/v2/paw.png', '/v2/paw-auth0.png')
            body = (V2 / 'pages/auth-return.html').read_text()
        elif path in AI_RETURNS:
            title, note = AI_RETURNS[path]
            head = re.sub('<title>.*?</title>', f'<title>{title} | Desktop Pet AI</title>', head)
            body = body.replace('<h1>Checkout</h1>', '<h1>Desktop Pet AI</h1>')
            body = re.sub('<p>.*?</p>', (
                f'<h2>{title}</h2><p>{note}</p>'
                '<p>Return to Desktop Pet and right-click Oliver to open the Phone. '
                'In <strong>Chat</strong>, select the robot icon for <strong>AI settings</strong>. '
                'Review Desktop Pet AI and choose <strong>Check subscription</strong> if shown.</p>'
            ), body)
    else:
        body = (V2 / 'pages' / path).read_text()
        title = body.split('<h1>')[1].split('</h1>')[0]
        head = home.split('<base')[0] + home[home.index('<meta charset'):home.index('<title>')]
        head += f'<title>{title} | Desktop Pet</title><script defer src="/v2/navigation.js"></script>'
        if path in ('versions.html','news.html','downloads.html'):
            head += '<script defer src="/v2/updates.js"></script>'
        if path == 'versions.html':
            body = body.replace('<!--history-->', history())
        if path == 'downloads.html':
            download = '<section id="download"' + fragment(home, 'section id="download"') + '</section>'
            body = body.replace('<!--downloads-->', download)
        body = '<main>' + body + '</main>'
    return (head + '<link rel="icon" href="/v2/paw.png"><link rel="stylesheet" href="/v2/style.css">'
            + '</head><body class="document' + (' checkout' if checkout else '') + '">'
            + header + body + footer + '</body></html>').encode()


class Review(SimpleHTTPRequestHandler):
    def log_request(self, *args):
        pass

    def send_head(self):
        route = urlsplit(self.path).path
        if route in ('/', '/index.html', '/v2'):
            route = '/v2/'
        path = route.removeprefix('/v2/').lstrip('/')
        if route == '/review-count':
            data = counter()
            if not data:
                return self.send_error(503)
            mime = 'application/json'
        elif path in RETURN_PAGES or (
                path != 'auth-return.html' and re.fullmatch('[a-z-]+[.]html',path) and (V2/'pages'/path).is_file()):
            data = document(path)
            mime = 'text/html; charset=utf-8'
        else:
            if route == '/v2/':
                route += 'index.html'
            if route.startswith(('/thumbnails/', '/previews/')):
                route = '/v2' + route
            if '..' in route or not (route.startswith(('/v2/', '/assets/cat/')) or
                    route in ('/downloads.json','/counter/announcements.json','/google3ae02428780f18a6.html')):
                return self.send_error(404)
            file = (ROOT / route.lstrip('/')).resolve()
            if not file.is_relative_to(ROOT) or not file.is_file() or file.suffix in ('.py','.cjs'):
                return self.send_error(404)
            data = file.read_bytes()
            mime = self.guess_type(str(file))
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        if path in RETURN_PAGES:
            policy = re.search(r'Content-Security-Policy" content="([^"]+)"', data.decode())[1]
            self.send_header('Referrer-Policy', 'no-referrer')
            self.send_header('X-Robots-Tag', 'noindex, nofollow')
        else:
            policy = "default-src 'self'; style-src 'self' 'unsafe-inline'; form-action 'none'"
        self.send_header('Content-Security-Policy', policy)
        self.end_headers()
        return BytesIO(data)


if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1',8742),Review).serve_forever()
