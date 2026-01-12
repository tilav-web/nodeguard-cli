import { execSync, exec as execCallback } from "child_process";
import fs from "fs";
import path, { dirname } from "path";
import os from "os";
import axios from "axios";
import { fileURLToPath } from "url";
import { promisify } from "util";

const exec = promisify(execCallback);  // ✅ To'g'ri

// --- `__dirname` ni ES Modullari uchun to'g'ri aniqlash ---
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 🔥 Firewall funksiyalari
async function detectFirewall(): Promise<"ufw" | "firewalld" | "iptables" | null> {
    try {
        await exec("which ufw");
        return "ufw";
    } catch {
        try {
            await exec("which firewall-cmd");
            return "firewalld";
        } catch {
            try {
                await exec("which iptables");
                return "iptables";
            } catch {
                return null;
            }
        }
    }
}

async function setupFirewall(serverUrl: string) {
    console.log("\n🔥 Firewall sozlanmoqda...");

    const firewallType = await detectFirewall();

    if (!firewallType) {
        console.log("⚠️  Firewall topilmadi. Firewall sozlamasdan davom etilmoqda.");
        console.log("   Agar kerak bo'lsa, qo'lda sozlang:");
        console.log(`   - Server URL: ${serverUrl}`);
        return;
    }

    console.log(`✅ Aniqlangan firewall: ${firewallType}`);

    try {
        // Server URL dan port olish
        const url = new URL(serverUrl);
        const port = url.port || (url.protocol === "https:" ? "443" : "80");
        const host = url.hostname;

        console.log(`   Port: ${port}, Host: ${host}`);

        switch (firewallType) {
            case "ufw":
                await setupUFW(port, host);
                break;
            case "firewalld":
                await setupFirewalld(port, host);
                break;
            case "iptables":
                await setupIptables(port, host);
                break;
        }

        console.log("✅ Firewall muvaffaqiyatli sozlandi!");
    } catch (error: any) {
        console.error("❌ Firewall sozlashda xatolik:", error.message);
        console.log("⚠️  Firewall sozlamasdan davom etilmoqda.");
    }
}

async function setupUFW(port: string, host: string) {
    console.log("   UFW orqali ruxsat berilmoqda...");

    // UFW faolmi?
    try {
        const { stdout } = await exec("ufw status");
        if (stdout.includes("inactive")) {
            console.log("   UFW faol emas. Yoqilmoqda...");
            execSync("ufw --force enable");
        }
    } catch (error) {
        console.log("   UFW faollashtirilib bo'lmadi");
    }

    // Outgoing trafikni ruxsat berish
    if (host === "localhost" || host === "127.0.0.1") {
        console.log("   Localhost - firewall sozlash shart emas");
    } else {
        try {
            execSync(`ufw allow out ${port}/tcp comment 'Nodeguard Agent'`);
            console.log(`   ✅ Chiquvchi trafik ruxsat berildi: port ${port}`);
        } catch (error) {
            console.log(`   ⚠️  UFW qoidasini qo'shib bo'lmadi`);
        }
    }
}

async function setupFirewalld(port: string, host: string) {
    console.log("   firewalld orqali ruxsat berilmoqda...");

    if (host === "localhost" || host === "127.0.0.1") {
        console.log("   Localhost - firewall sozlash shart emas");
        return;
    }

    try {
        // Rich rule qo'shish (outgoing)
        execSync(
            `firewall-cmd --permanent --add-rich-rule='rule family="ipv4" port protocol="tcp" port="${port}" accept'`
        );
        execSync("firewall-cmd --reload");
        console.log(`   ✅ Firewalld qoidasi qo'shildi: port ${port}`);
    } catch (error) {
        console.log(`   ⚠️  Firewalld qoidasini qo'shib bo'lmadi`);
    }
}

async function setupIptables(port: string, host: string) {
    console.log("   iptables orqali ruxsat berilmoqda...");

    if (host === "localhost" || host === "127.0.0.1") {
        console.log("   Localhost - firewall sozlash shart emas");
        return;
    }

    try {
        // Outgoing trafikni ruxsat berish
        execSync(`iptables -A OUTPUT -p tcp --dport ${port} -j ACCEPT -m comment --comment "Nodeguard Agent"`);

        // Qoidalarni saqlash (distributivga bog'liq)
        try {
            execSync("iptables-save > /etc/iptables/rules.v4");
        } catch {
            try {
                execSync("service iptables save");
            } catch {
                console.log("   ⚠️  iptables qoidalarini saqlab bo'lmadi. Qayta yuklashda yo'qolishi mumkin.");
            }
        }

        console.log(`   ✅ iptables qoidasi qo'shildi: port ${port}`);
    } catch (error) {
        console.log(`   ⚠️  iptables qoidasini qo'shib bo'lmadi`);
    }
}

// Worker yaratish
const getWorkerKeyFromServer = async (serverUrl: string): Promise<string> => {
    try {
        console.log("Serverga OS ma'lumotlari yuborilib, worker yaratilmoqda...");
        const response = await axios.post(`${serverUrl}/workers/create`, {
            os_type: os.type(),
            os_name: os.platform(),
            os_version: os.release(),
            arch: os.arch(),
        });

        const worker_key = response.data;
        if (typeof worker_key !== "string" || !worker_key) {
            throw new Error("Serverdan noto'g'ri yoki bo'sh worker_key keldi.");
        }
        console.log("✅ Worker muvaffaqiyatli yaratildi.");
        return worker_key;
    } catch (error: any) {
        if (axios.isAxiosError(error)) {
            console.error("Server bilan bog'lanishda xatolik:", error.response?.data || error.message);
            if (error.config?.url) console.error("So'rov manzili:", error.config.url);
        } else {
            console.error("Worker yaratishda noaniq xatolik:", error);
        }
        throw new Error("Failed to initialize worker.");
    }
};

export const initAction = async () => {
    console.log("Nodeguard agentini servis sifatida o'rnatish boshlandi...");

    // 1. Root tekshiruvi
    if (typeof process.getuid !== "function" || process.getuid() !== 0) {
        console.error("Xatolik: Bu buyruqni 'sudo nodeguard init' ko'rinishida ishlating.");
        return;
    }

    // 2. Sudo foydalanuvchini aniqlash
    const sudoUser = process.env.SUDO_USER;
    if (!sudoUser) {
        console.error("Xatolik: Asl foydalanuvchini aniqlab bo'lmadi.");
        return;
    }

    let sudoUid: number, sudoGid: number, userHomeDir: string;
    try {
        sudoUid = parseInt(execSync(`id -u ${sudoUser}`).toString().trim(), 10);
        sudoGid = parseInt(execSync(`id -g ${sudoUser}`).toString().trim(), 10);
        userHomeDir = execSync(`eval echo ~${sudoUser}`).toString().trim();
    } catch (error) {
        console.error(`Xatolik: '${sudoUser}' foydalanuvchisi haqida ma'lumot olib bo'lmadi.`);
        return;
    }
    console.log(`Asl foydalanuvchi aniqlandi: ${sudoUser}`);

    // 3. Konfiguratsiya yaratish/o'qish
    let SERVER_URL: string;
    let worker_key: string;

    try {
        console.log("Konfiguratsiya yo'li aniqlanmoqda...");
        const configDir = path.join(userHomeDir, ".nodeguard");
        const configFile = path.join(configDir, "config.json");
        let initialConfig: { server_url?: string } = {};

        console.log(`Konfiguratsiya fayli: ${configFile}`);

        if (fs.existsSync(configFile)) {
            console.log("Mavjud konfiguratsiya o'qilmoqda...");
            initialConfig = JSON.parse(fs.readFileSync(configFile, "utf-8"));
        } else {
            console.log("Konfiguratsiya fayli topilmadi, standart sozlamalar ishlatiladi.");
            if (!fs.existsSync(configDir)) {
                fs.mkdirSync(configDir, { recursive: true });
                fs.chownSync(configDir, sudoUid, sudoGid);
            }
            initialConfig = { server_url: "http://localhost:3000" };
            fs.writeFileSync(configFile, JSON.stringify(initialConfig, null, 2));
            fs.chownSync(configFile, sudoUid, sudoGid);
        }

        if (!initialConfig || !initialConfig.server_url) {
            throw new Error(`Konfiguratsiya faylida "server_url" topilmadi.`);
        }

        SERVER_URL = initialConfig.server_url;
        console.log(`Server URL aniqlandi: ${SERVER_URL}`);

        // 4. 🔥 Firewall sozlash (worker yaratishdan OLDIN)
        await setupFirewall(SERVER_URL);

        // 5. Worker yaratish
        worker_key = await getWorkerKeyFromServer(SERVER_URL);

        // 6. Konfiguratsiyani yangilash
        const newConfig = {
            server_url: SERVER_URL,
            worker_key: worker_key,
        };
        fs.writeFileSync(configFile, JSON.stringify(newConfig, null, 2));
        fs.chownSync(configDir, sudoUid, sudoGid);
        fs.chownSync(configFile, sudoUid, sudoGid);

        console.log(`Konfiguratsiya muvaffaqiyatli yangilandi: ${configFile}`);
    } catch (error: any) {
        console.error("O'rnatish to'xtatildi:", error);
        return;
    }

    // 7. Systemd servis yaratish
    const nodePath = process.execPath;
    const agentScriptPath = path.resolve(__dirname, "..", "..", "agent.js");

    if (!fs.existsSync(agentScriptPath)) {
        console.error(`Xatolik: Agent skripti topilmadi: ${agentScriptPath}.`);
        return;
    }

    const serviceName = "nodeguard-agent.service";
    const servicePath = `/etc/systemd/system/${serviceName}`;
    const logDir = path.join(userHomeDir, ".nodeguard", "logs");

    if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
        fs.chownSync(logDir, sudoUid, sudoGid);
    }

    const serviceContent = `
[Unit]
Description=Nodeguard Client Agent
After=network.target

[Service]
Type=simple
User=${sudoUser}
ExecStart=${nodePath} ${agentScriptPath}
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
`;

    try {
        fs.writeFileSync(servicePath, serviceContent.trim());
        console.log(`Systemd servis fayli yaratildi: ${servicePath}`);
    } catch (e) {
        console.error("Servis faylini yaratishda xatolik:", e);
        return;
    }

    // 8. Servisni ishga tushirish
    try {
        console.log("Tizim servislarini yangilash...");
        execSync("systemctl daemon-reload");
        execSync(`systemctl enable ${serviceName}`);
        execSync(`systemctl restart ${serviceName}`);
    } catch (e) {
        console.error(`Systemctl buyruqlarini bajarishda xatolik: ${e}`);
        return;
    }

    console.log("\n🎉 Nodeguard agenti servis sifatida muvaffaqiyatli o'rnatildi va ishga tushirildi!");
    console.log(`   Holatni tekshirish uchun: sudo systemctl status ${serviceName}`);
    console.log(`   Agent jurnallarini (log) ko'rish uchun: sudo journalctl -u ${serviceName} -f`);
};