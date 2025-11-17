const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const { Server } = require('socket.io');
const express = require('express');
const http = require('http');
const qrcode = require('qrcode');
const pino = require('pino');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Serve the frontend
app.use(express.static(path.join(__dirname, 'public')));

// Health check endpoint to prevent sleeping
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'UP' });
});

let sock;
let qrCodeData;

async function connectToWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
    const { version, isLatest } = await fetchLatestBaileysVersion();
    console.log(`using WA v${version.join('.')}, isLatest: ${isLatest}`);

    sock = makeWASocket({
        version,
        printQRInTerminal: true,
        auth: state,
        logger: pino({ level: 'silent' })
    });

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
            console.log('QR code generated');
            qrcode.toDataURL(qr, (err, url) => {
                if (err) {
                    console.error('Error generating QR code', err);
                    return;
                }
                qrCodeData = url;
                io.emit('qr', url); // Send QR to all clients
            });
        }

        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect.error)?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('connection closed due to ', lastDisconnect.error, ', reconnecting ', shouldReconnect);
            io.emit('status', 'Disconnected. Reconnecting...');
            if (shouldReconnect) {
                connectToWhatsApp();
            } else {
                 io.emit('status', 'Disconnected permanently. Please restart.');
            }
        } else if (connection === 'open') {
            console.log('opened connection');
            qrCodeData = null; // Clear QR code data
            io.emit('status', 'Connected!');
            io.emit('qr', null); // Clear QR code on frontend
        }
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', m => {
        console.log(JSON.stringify(m, undefined, 2));
        // Here you can handle incoming messages
    });
}

io.on('connection', (socket) => {
    console.log('A user connected');

    // Send initial status
    if (sock && sock.user) {
        socket.emit('status', 'Connected!');
    } else if (qrCodeData) {
        socket.emit('qr', qrCodeData);
    } else {
        socket.emit('status', 'Initializing...');
    }

    socket.on('disconnect', () => {
        console.log('user disconnected');
    });

    // Example: allow frontend to send a message
    socket.on('sendMessage', async ({ number, message }) => {
        if (sock && sock.user) {
            try {
                // Format number to whatsapp format
                const id = number.endsWith('@s.whatsapp.net') ? number : `${number}@s.whatsapp.net`;
                await sock.sendMessage(id, { text: message });
                socket.emit('log', `Message sent to ${number}`);
            } catch (error) {
                console.error("Error sending message:", error);
                socket.emit('log', `Error sending message: ${error.message}`);
            }
        } else {
            socket.emit('log', 'WhatsApp not connected');
        }
    });
});

server.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
    connectToWhatsApp();
});
