// One file in a ZIP (PKWARE APPNOTE), deflated off the main thread so a
// 26 MB ribosome does not hold up other visitors. Same layout as
// client/src/zip.js, which zips text in the browser.
import { crc32, deflateRaw } from "node:zlib";
import { promisify } from "node:util";

const deflate = promisify(deflateRaw);

export async function zip_one(name, bytes, when = new Date()) {
    const file_name = Buffer.from(name, "utf8");
    const packed = await deflate(bytes);
    const method = packed.length < bytes.length ? 8 : 0;
    const data = method ? packed : bytes;
    const crc = crc32(bytes);
    const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
    const date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034B50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(file_name.length, 26);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014B50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(method, 10);
    entry.writeUInt16LE(time, 12);
    entry.writeUInt16LE(date, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(bytes.length, 24);
    entry.writeUInt16LE(file_name.length, 28);

    const central_at = 30 + file_name.length + data.length;
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054B50, 0);
    end.writeUInt16LE(1, 8);
    end.writeUInt16LE(1, 10);
    end.writeUInt32LE(46 + file_name.length, 12);
    end.writeUInt32LE(central_at, 16);

    return Buffer.concat([local, file_name, data, entry, file_name, end]);
}
