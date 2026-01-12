import { io, Socket } from "socket.io-client";
import { getConfigParse } from "../helper/shared.js";

export const socketConnection = async () => {
    const config = await getConfigParse();
    if (!config || !config.server_url || !config.worker_key) {
        throw new Error("Konfiguratsiya topilmadi yoki noto'g'ri.");
    }

    const socket: Socket = io(config.server_url, {
        transports: ['websocket', 'polling'],
        auth: {
            worker_key: config.worker_key,
        },
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 5000,
        reconnectionDelayMax: 30000,
        randomizationFactor: 0.5,
        timeout: 20000,
        autoConnect: true,
        forceNew: false,
    });

    return socket;
}