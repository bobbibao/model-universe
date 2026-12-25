#!/usr/bin/env bash
# infra/look/mine.sh <repository> <port>   the storefront of a worktree (next dev, hot reload) at <port>, with the shared api
W=$1; P=$2; D=${TMPDIR:-/tmp}/look-$P; mkdir -p $D
[ -f $D/pids ] && kill $(cat $D/pids) 2>/dev/null; sleep 0.5
cd $W/apps/storefront; SHOP_PUBLIC_URL=http://localhost:$P SHOP_API_URL=http://localhost:6181 nohup node_modules/.bin/next dev -p $((P+1)) >$D/next.log 2>&1 & echo $! >$D/pids
cat >$D/front.mjs <<J
import { createServer, request } from 'node:http';
import { connect } from 'node:net';
const NEXT = $((P+1));
const pass = (req, res, port) => { const headers = { ...req.headers }; if (port === 6181) { if (headers.origin) headers.origin = 'http://localhost:6180'; headers.host = 'localhost:6180'; }
  const up = request({ host: '127.0.0.1', port, method: req.method, path: req.url, headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  up.on('error', () => { res.writeHead(502); res.end(); }); req.pipe(up); };
createServer((req, res) => pass(req, res, req.url.startsWith('/api/') ? 6181 : NEXT)).on('upgrade', (req, socket, head) => { const up = connect(NEXT, '127.0.0.1', () => { up.write(req.method + ' ' + req.url + ' HTTP/1.1\r\n' + Object.entries(req.headers).map(([k, v]) => k + ': ' + v).join('\r\n') + '\r\n\r\n'); up.write(head); up.pipe(socket); socket.pipe(up); }); up.on('error', () => socket.destroy()); socket.on('error', () => up.destroy()); }).listen($P);
J
nohup node $D/front.mjs >$D/front.log 2>&1 & echo $! >>$D/pids
for i in $(seq 90); do curl -sf -o /dev/null http://localhost:$P/vi && break; sleep 1; done; curl -s -o /dev/null -w "http://localhost:$P %{http_code}\n" http://localhost:$P/vi
