const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 8080);
const ROOT = __dirname;

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.txt': 'text/plain; charset=utf-8',
    '.log': 'text/plain; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.ttf': 'font/ttf',
    '.appcache': 'text/cache-manifest; charset=utf-8'
};

http.createServer(async (req, res) => {
    try {
        const url = new URL(req.url, 'http://localhost');

        // Receber mensagens de log.
        if (req.method === 'POST' && url.pathname === '/log') {
            const chunks = [];
            let size = 0;

            for await (const chunk of req) {
                size += chunk.length;

                if (size > 1024 * 1024) {
                    res.writeHead(413);
                    res.end();
                    return;
                }

                chunks.push(chunk);
            }

            const entry = {
                time: new Date().toISOString(),
                message: Buffer.concat(chunks).toString('utf8')
            };

            await fs.promises.appendFile(
                path.join(ROOT, 'results.log'),
                JSON.stringify(entry) + '\n'
            );

            res.writeHead(204);
            res.end();
            return;
        }

        // Servir arquivos estáticos.
        if (!['GET', 'HEAD'].includes(req.method)) {
            res.writeHead(405);
            res.end();
            return;
        }

        const rel = decodeURIComponent(
            url.pathname === '/' ? '/index.html' : url.pathname
        );

        const file = await fs.promises.realpath(
            path.resolve(ROOT, '.' + rel)
        );

        // Proteção de arquivos privados.
        if (
            !file.startsWith(
                await fs.promises.realpath(ROOT) + path.sep
            ) ||
            /\.log$/i.test(file) ||
            file === __filename
        ) {
            res.writeHead(403);
            res.end();
            return;
        }

        const stat = await fs.promises.stat(file);

        if (!stat.isFile()) {
            res.writeHead(404);
            res.end();
            return;
        }

        res.writeHead(200, {
            'Content-Type':
                MIME[path.extname(file)] ||
                'application/octet-stream',
            'Content-Length': stat.size
        });

        if (req.method === 'HEAD') {
            return res.end();
        }

        const stream = fs.createReadStream(file);

        stream.on('error', () => res.destroy());
        res.on('close', () => stream.destroy());

        stream.pipe(res);

    } catch (e) {
        if (!res.headersSent) {
            res.writeHead(e.code === 'ENOENT' ? 404 : 500);
        }

        res.end();
    }

}).listen(PORT, '0.0.0.0', () => {
    console.log('HTTP server: port ' + PORT);
});