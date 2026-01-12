import os from 'os';
import path from 'path';
import fs from 'fs';
import { promises as fsPromises } from 'fs';

export const CONFIG_PATH = path.join(os.homedir(), '.nodeguard');
export const CONFIG_FILE = path.join(CONFIG_PATH, 'config.json');

// Konfiguratsiyani o'qish uchun asenkron funksiya (o'zgarishsiz qoladi)
export const getConfigParse = async () => {
    try {
        await fsPromises.mkdir(CONFIG_PATH, { recursive: true });
    } catch (err) {
        console.error('Papka yaratishda xatolik:', err);
        throw err;
    }

    try {
        await fsPromises.access(CONFIG_FILE);
    } catch {
        await fsPromises.writeFile(
            CONFIG_FILE,
            JSON.stringify({ server_url: 'http://localhost:3000' }, null, 2),
            'utf-8'
        );
    }

    const configFile = await fsPromises.readFile(CONFIG_FILE, 'utf-8');
    return JSON.parse(configFile);
};

// Konfiguratsiyani saqlash uchun yangi SINXRON funksiya
// Bu `init` skripti uchun maxsus kerak
export const setConfigSync = (config: object) => {
    // Papka mavjudligiga ishonch hosil qilish
    if (!fs.existsSync(CONFIG_PATH)) {
        fs.mkdirSync(CONFIG_PATH, { recursive: true });
    }
    // Faylni sinxron yozish
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
};