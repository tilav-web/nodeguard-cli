import { socketConnection } from "./socket/socket.js";
import { connectEvent } from "./socket/events/connect.event.js";
import { appendLogs, closeLogs } from "./logs/logs.js";

const startAgent = async () => {
    appendLogs("Nodeguard Agent ishga tushmoqda...");

    const socket = await socketConnection();

    connectEvent(socket);

    // Serverdan buyruqlar
    socket.on('execute-command', (data, callback) => {
        appendLogs(`📩 Serverdan buyruq keldi: ${JSON.stringify(data)}`);  // 👈 To'g'ri
        // Buyruqni bajarish
        try {
            callback({ status: 'success', message: 'Bajarildi' });
        } catch (error) {
            callback({ status: 'error', message: JSON.stringify(error) });
        }
    });

    process.on('SIGINT', () => closeLogs(socket));
    process.on('SIGTERM', () => closeLogs(socket));
};

startAgent().catch((error) => {
    console.error("Agent ishga tushirishda xatolik:", error);
    process.exit(1);
});