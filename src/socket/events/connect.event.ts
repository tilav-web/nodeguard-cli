import { Socket } from "socket.io-client";
import { appendLogs } from "../../logs/logs.js";

export const connectEvent = (socket: Socket) => {
    // --- Socket hodisalari ---
    socket.on("connect", () => {
        appendLogs(`✅ Serverga muvaffaqiyatli ulandi. Socket ID: ${socket.id}`);
    });

    socket.on("disconnect", (reason: Socket.DisconnectReason) => {
        appendLogs(`❌ Serverdan uzildi. Sabab: ${reason}`);  // 👈 To'g'ri
    });

    socket.on("connect_error", (error: Error) => {
        appendLogs(`🔌 Ulanishda xatolik: ${error.message}`);  // 👈 To'g'ri

        // 🔥 Qo'shimcha debug ma'lumoti
        if (error.message.includes('xhr poll error')) {
            appendLogs(`⚠️ Maslahat: Backend serverini tekshiring (localhost:3000)`);
        }
    });

    socket.on("reconnect_attempt", (attemptNumber: number) => {
        appendLogs(`🔄 Qayta ulanish urinishi: ${attemptNumber}`);
    });

    socket.on("reconnect", (attemptNumber: number) => {
        appendLogs(`✅ Qayta ulandi! Urinishlar soni: ${attemptNumber}`);
    });

    socket.on("reconnect_failed", () => {
        appendLogs(`❌ Qayta ulanish muvaffaqiyatsiz. Server ishlamayotgan bo'lishi mumkin.`);
    });
};