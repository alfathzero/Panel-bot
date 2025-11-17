document.addEventListener('DOMContentLoaded', () => {
    const socket = io();

    const statusEl = document.getElementById('status');
    const qrContainer = document.getElementById('qr-container');
    const qrImageEl = document.getElementById('qr-image');
    const sendForm = document.getElementById('send-form');
    const numberInput = document.getElementById('number');
    const messageInput = document.getElementById('message');
    const logsEl = document.getElementById('logs');

    function addLog(message) {
        const timestamp = new Date().toLocaleTimeString();
        logsEl.innerHTML = `[${timestamp}] ${message}\n` + logsEl.innerHTML;
    }

    socket.on('connect', () => {
        statusEl.textContent = 'Connected to server. Initializing WhatsApp...';
        addLog('Connected to server.');
    });

    socket.on('disconnect', () => {
        statusEl.textContent = 'Disconnected from server.';
        addLog('Disconnected from server.');
    });

    socket.on('status', (message) => {
        statusEl.textContent = message;
        addLog(`Status: ${message}`);
    });

    socket.on('qr', (url) => {
        if (url) {
            qrContainer.style.display = 'block';
            qrImageEl.src = url;
            addLog('QR code received. Please scan.');
        } else {
            qrContainer.style.display = 'none';
        }
    });

    socket.on('log', (message) => {
        addLog(message);
    });

    sendForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const number = numberInput.value;
        const message = messageInput.value;

        if (!number || !message) {
            return addLog('Error: Number and message are required.');
        }

        socket.emit('sendMessage', { number, message });
        addLog(`Attempting to send message to ${number}...`);
        // Do not clear the form, so user can re-send if needed
    });
});
