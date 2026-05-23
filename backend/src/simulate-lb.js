import httpProxy from 'http-proxy';
import http from 'node:http';

const servers = [
    'http://localhost:4600',
    'http://localhost:4601'
];
let currentIndex = 0;

const proxy = httpProxy.createProxyServer({
    ws: true
});

// IMPORTANT:
// This load balancer intentionally does NOT use sticky sessions.
// Requests from the same client may hit different backend servers.
//
// This is done to simulate websocket routing instability
// and demonstrate why Socket.IO requires session affinity
// in multi-node deployments.
const server = http.createServer((req, res) => {
    const target = servers[currentIndex];
    // round-robin
    currentIndex = (currentIndex + 1) % servers.length;
    
    console.log(`[LB] HTTP ${req.method} ${req.url} -> ${target}`);
    proxy.web(req, res, { target }, (err) => {
        res.writeHead(502);
        res.end("Bad Gateway");
    });
});

// Socket.IO starts with HTTP polling before upgrading to WebSocket.
// If polling and upgrade requests hit different servers,
// the socket session becomes invalid.
server.on('upgrade', (req, socket, head) => {
    const target = servers[currentIndex];
    currentIndex = (currentIndex + 1) % servers.length;
    
    console.log(`[LB] WS Upgrade ${req.method} ${req.url} -> ${target}`);
    proxy.ws(req, socket, head, { target }, (err) => {
        socket.end();
    });
});

const PORT = 4000;
server.listen(PORT, () => {
    console.log(`Simulation Load Balancer listening on port ${PORT}`);
});
